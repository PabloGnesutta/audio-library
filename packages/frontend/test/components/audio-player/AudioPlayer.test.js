import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import { mount } from '@vue/test-utils';
import { createStore } from 'vuex';
import AudioPlayer from '../../../src/components/audio-player/AudioPlayer.vue';

function makeStore() {
  return createStore({
    state: { pageFirstInteraction: false, avoidKeyListeners: false },
    getters: {
      pageFirstInteraction: (state) => state.pageFirstInteraction,
      avoidKeyListeners: (state) => state.avoidKeyListeners,
    },
    modules: {
      audioPlayer: {
        namespaced: true,
        mutations: { setTotalDuration: () => {}, setFlooredCurrentTime: () => {}, setPlayerState: () => {} },
      },
    },
  });
}

function mountPlayer() {
  return mount(AudioPlayer, {
    props: { audioUrl: '', fileName: 'lecture.mp3', fileType: 'audio/mpeg', startAt: 0, bookmarks: [] },
    global: { plugins: [makeStore()], stubs: { Spinner: true } },
  });
}

beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('AudioPlayer playback rate memory', () => {
  test('init() restores the last-used rate from localStorage', () => {
    localStorage.setItem('playbackRate', '1.5');
    const wrapper = mountPlayer();

    wrapper.vm.init();

    expect(wrapper.vm.playbackRate).toBe(1.5);
  });

  test('init() defaults to 1x when nothing is stored', () => {
    const wrapper = mountPlayer();

    wrapper.vm.init();

    expect(wrapper.vm.playbackRate).toBe(1);
  });

  test('speedUp/speedDown/resetPlaybackRate persist the new rate', () => {
    const wrapper = mountPlayer();
    wrapper.vm.AP = { playbackRate: 1 };

    wrapper.vm.speedUp();
    expect(localStorage.getItem('playbackRate')).toBe('1.25');

    wrapper.vm.speedDown();
    wrapper.vm.speedDown();
    expect(localStorage.getItem('playbackRate')).toBe('0.75');

    wrapper.vm.resetPlaybackRate();
    expect(localStorage.getItem('playbackRate')).toBe('1');
  });
});

describe('AudioPlayer resume', () => {
  const mountAt = async (startAt) => {
    const wrapper = mountPlayer();
    wrapper.vm.$store.state.pageFirstInteraction = true;
    await wrapper.setProps({ startAt });
    return wrapper;
  };

  test('offers to resume only when there is a saved position', async () => {
    expect((await mountAt(0)).find('.resume').exists()).toBe(false);
    expect((await mountAt(214)).find('.resume').text()).toBe('Resume at 03:34');
  });

  test('play pressed while the url is still being fetched plays once it arrives', async () => {
    const wrapper = await mountAt(214);
    await wrapper.find('.resume').trigger('click');
    expect(wrapper.find('.play-pause').attributes('aria-label')).toBe('Pause');

    const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
    wrapper.vm.init();
    expect(play).toHaveBeenCalled();
    play.mockRestore();
  });
});

// An <audio> that only does what it's told
function fakeAudio(overrides = {}) {
  return {
    currentTime: 0,
    duration: 10800,
    paused: true,
    seeking: false,
    readyState: 4,
    networkState: 2,
    play: vi.fn(),
    pause: vi.fn(),
    ...overrides,
  };
}

// They listen to keys of the whole document
let loadedPlayers = [];
afterEach(() => {
  loadedPlayers.forEach((wrapper) => wrapper.unmount());
  loadedPlayers = [];
});

function mountLoadedWith(audio, props = {}) {
  const wrapper = mountPlayer();
  loadedPlayers.push(wrapper);
  wrapper.vm.AP = audio;
  wrapper.vm.loadedData = true;
  wrapper.vm.totalDuration = audio.duration;
  wrapper.vm.setPosition(audio.currentTime);
  return wrapper.setProps(props).then(() => wrapper);
}

describe('AudioPlayer seeking', () => {
  const time = (wrapper) => wrapper.find('.time').text();

  test('a skip is displayed right away, before the audio gets there', async () => {
    const wrapper = await mountLoadedWith(fakeAudio({ currentTime: 600 }));
    wrapper.vm.forward();
    await wrapper.vm.$nextTick();
    expect(time(wrapper)).toBe('10:20');
  });

  test('dragging shows the time, and only moves the audio on release', async () => {
    const wrapper = await mountLoadedWith(fakeAudio());
    wrapper.vm.$refs.progressBar.getBoundingClientRect = () => ({ left: 0, width: 360 });
    const fire = (type, clientX, target = document) =>
      target.dispatchEvent(new MouseEvent(type, { clientX }));

    fire('pointerdown', 90, wrapper.vm.$refs.progressBar);
    fire('pointermove', 181);
    await wrapper.vm.$nextTick();
    // Not rounded to 1% steps, which are 108 seconds here
    expect(wrapper.find('.seek-preview').text()).toBe('1:30:30');
    expect(time(wrapper)).toBe('1:30:30');
    expect(wrapper.vm.AP.currentTime).toBe(0);

    fire('pointerup', 181);
    expect(wrapper.vm.AP.currentTime).toBe(5430);
    // Regression: the next tap anywhere kept moving the position
    fire('pointermove', 50);
    expect(wrapper.vm.AP.currentTime).toBe(5430);
  });

  test('a drag past the end stops short of finishing the file', async () => {
    const wrapper = await mountLoadedWith(fakeAudio());
    wrapper.vm.$refs.progressBar.getBoundingClientRect = () => ({ left: 0, width: 100 });
    wrapper.vm.onDragStart({ clientX: 50 });
    wrapper.vm.onDrag({ clientX: 500 });
    wrapper.vm.onDragEnd({});
    expect(wrapper.vm.AP.currentTime).toBe(10799);
  });

  test('scrolling the page from the bar does not seek', async () => {
    const wrapper = await mountLoadedWith(fakeAudio({ currentTime: 5 }));
    wrapper.vm.onDragStart({ clientX: 50 });
    document.dispatchEvent(new MouseEvent('pointercancel'));
    expect(wrapper.vm.dragTime).toBeNull();
    expect(wrapper.vm.AP.currentTime).toBe(5);
  });

  test('a big jump can be undone, back to where the first one started', async () => {
    const wrapper = await mountLoadedWith(fakeAudio({ currentTime: 600 }));
    wrapper.vm.setCurrentTimeOnEvent(5000);
    wrapper.vm.setCurrentTimeOnEvent(9000);
    await wrapper.vm.$nextTick();
    expect(wrapper.find('.undo-seek').text()).toBe('Back to 10:00');

    await wrapper.find('.undo-seek').trigger('click');
    expect(wrapper.vm.AP.currentTime).toBe(600);
    expect(wrapper.find('.undo-seek').exists()).toBe(false);
  });

  test('seeking while paused is saved, once for several skips in a row', async () => {
    const wrapper = await mountLoadedWith(fakeAudio({ currentTime: 100 }));
    wrapper.vm.forward();
    wrapper.vm.forward();
    vi.advanceTimersByTime(1000);
    expect(wrapper.emitted('updateCurrentTime')).toEqual([[{ currentTime: 140, silent: true }]]);
  });
});

describe('AudioPlayer buffering', () => {
  test('shows it after a moment, keeps the pause button, and ends by itself', async () => {
    const audio = fakeAudio({ paused: false });
    const wrapper = await mountLoadedWith(audio);
    wrapper.vm.onPlay();
    wrapper.vm.AP.seeking = true;
    wrapper.vm.updateBuffering();
    expect(wrapper.vm.waiting).toBe(false);

    vi.advanceTimersByTime(300);
    await wrapper.vm.$nextTick();
    expect(wrapper.find('.player-state').text()).toBe('Buffering...');
    expect(wrapper.find('.play-pause').attributes('aria-label')).toBe('Pause');

    wrapper.vm.AP.seeking = false;
    wrapper.vm.updateBuffering();
    await wrapper.vm.$nextTick();
    expect(wrapper.find('.player-state').exists()).toBe(false);
  });
});

describe('AudioPlayer lost connection', () => {
  async function mountBroken(refreshUrl) {
    const wrapper = await mountLoadedWith(
      fakeAudio({ currentTime: 700, paused: false, error: { code: 2 } }),
      { refreshUrl }
    );
    wrapper.vm.onPlay();
    return wrapper;
  }

  test('gets a new url and goes on playing from the same position', async () => {
    const wrapper = await mountBroken(vi.fn().mockResolvedValue('new-url'));
    wrapper.vm.onError();
    await wrapper.vm.$nextTick();
    expect(wrapper.find('.player-state').text()).toBe('Reconnecting...');

    await vi.advanceTimersByTimeAsync(0);
    expect(wrapper.vm.AP.src).toBe('new-url');
    wrapper.vm.AP.currentTime = 0;
    wrapper.vm.onLoadedmetadata();
    expect(wrapper.vm.AP.currentTime).toBe(700);
    expect(wrapper.vm.AP.play).toHaveBeenCalled();
    expect(wrapper.vm.waiting).toBe(false);
  });

  test('gives up after some attempts, and can be retried by hand', async () => {
    const refreshUrl = vi.fn().mockRejectedValue(new Error('offline'));
    const wrapper = await mountBroken(refreshUrl);
    wrapper.vm.onError();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(refreshUrl).toHaveBeenCalledTimes(5);
    expect(wrapper.find('.play-pause').attributes('aria-label')).toBe('Play');

    refreshUrl.mockResolvedValue('new-url');
    await wrapper.find('.retry').trigger('click');
    await vi.advanceTimersByTimeAsync(0);
    expect(wrapper.vm.AP.src).toBe('new-url');
  });

  test('receiving nothing for a while counts as lost', async () => {
    const refreshUrl = vi.fn(() => new Promise(() => {}));
    const wrapper = await mountBroken(refreshUrl);
    wrapper.vm.AP.readyState = 2;
    wrapper.vm.updateBuffering();
    await vi.advanceTimersByTimeAsync(14_000);
    expect(refreshUrl).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(2000);
    expect(refreshUrl).toHaveBeenCalledTimes(1);
  });

  test('an answer for the previous file is ignored', async () => {
    let resolve;
    const wrapper = await mountBroken(() => new Promise((r) => (resolve = r)));
    wrapper.vm.onError();
    await vi.advanceTimersByTimeAsync(0);
    wrapper.vm.AP.removeAttribute = wrapper.vm.AP.load = vi.fn();
    wrapper.vm.prepare();
    resolve('old-url');
    await vi.advanceTimersByTimeAsync(0);
    expect(wrapper.vm.AP.src).toBeUndefined();
  });
});

describe('AudioPlayer next and previous', () => {
  test('tell whether to go on playing', async () => {
    const wrapper = await mountLoadedWith(fakeAudio(), { hasNext: true, hasPrevious: true });
    await wrapper.find('[aria-label="Next file"]').trigger('click');
    wrapper.vm.onPlay();
    await wrapper.find('[aria-label="Next file"]').trigger('click');
    wrapper.vm.selectPrevious();
    expect(wrapper.emitted('verSiguiente')).toEqual([[false], [true]]);
    expect(wrapper.emitted('verAnterior')).toEqual([[true]]);
  });

  test('next does nothing on the last file, it does not pause', async () => {
    const wrapper = await mountLoadedWith(fakeAudio());
    await wrapper.find('[aria-label="Next file"]').trigger('click');
    expect(wrapper.emitted('verSiguiente')).toBeUndefined();
    expect(wrapper.vm.AP.pause).not.toHaveBeenCalled();
  });

  test('previous goes back to the start first, without playing if it was paused', async () => {
    const wrapper = await mountLoadedWith(fakeAudio({ currentTime: 50 }), { hasPrevious: true });
    wrapper.vm.selectPrevious();
    expect(wrapper.vm.AP.currentTime).toBe(0);
    expect(wrapper.vm.AP.play).not.toHaveBeenCalled();
    expect(wrapper.emitted('verAnterior')).toBeUndefined();
  });

  test('after the end, the next file waits for a bookmark being written', async () => {
    const wrapper = await mountLoadedWith(fakeAudio(), { hasNext: true });
    const { state } = wrapper.vm.$store;
    state.avoidKeyListeners = true;
    await wrapper.vm.$nextTick();
    wrapper.vm.onEnded({ target: { currentTime: 10800 } });
    vi.advanceTimersByTime(5000);
    expect(wrapper.emitted('verSiguiente')).toBeUndefined();

    state.avoidKeyListeners = false;
    await wrapper.vm.$nextTick();
    expect(wrapper.emitted('verSiguiente')).toEqual([[true]]);
  });

  test('a completed file starts over instead of playing its last seconds', async () => {
    const wrapper = await mountLoadedWith(fakeAudio(), { completed: true });
    wrapper.vm.resumeFrom = 10780;
    wrapper.vm.onLoadedmetadata();
    expect(wrapper.vm.position).toBe(0);
  });
});

describe('AudioPlayer sleep timer', () => {
  test('clicking cycles through the preset durations and back to off', async () => {
    const wrapper = mountPlayer();
    const toggle = wrapper.find('.sleep-timer');

    await toggle.trigger('click');
    expect(wrapper.vm.sleepTimerMinutes).toBe(15);
    await toggle.trigger('click');
    expect(wrapper.vm.sleepTimerMinutes).toBe(30);
    await toggle.trigger('click');
    expect(wrapper.vm.sleepTimerMinutes).toBe(45);
    await toggle.trigger('click');
    expect(wrapper.vm.sleepTimerMinutes).toBe(60);
    await toggle.trigger('click');
    expect(wrapper.vm.sleepTimerMinutes).toBeNull();
  });

  test('shows the remaining time while active and hides it when off', async () => {
    const wrapper = mountPlayer();
    expect(wrapper.find('.sleep-timer').text()).not.toMatch(/\d/);

    wrapper.vm.startSleepTimer(15);
    await wrapper.vm.$nextTick();
    expect(wrapper.find('.sleep-timer').text()).toContain('15:00');

    vi.advanceTimersByTime(60_000);
    await wrapper.vm.$nextTick();
    expect(wrapper.find('.sleep-timer').text()).toContain('14:00');
  });

  test('pauses playback and turns itself off once the countdown reaches zero', async () => {
    const wrapper = mountPlayer();
    wrapper.vm.AP = { pause: vi.fn() };

    wrapper.vm.startSleepTimer(15);
    vi.advanceTimersByTime(15 * 60 * 1000);

    expect(wrapper.vm.AP.pause).toHaveBeenCalledTimes(1);
    expect(wrapper.vm.sleepTimerMinutes).toBeNull();
    expect(wrapper.vm.sleepTimerRemainingSeconds).toBe(0);
  });

  test('cancelling clears the interval so it never fires late', async () => {
    const wrapper = mountPlayer();
    wrapper.vm.AP = { pause: vi.fn() };

    wrapper.vm.startSleepTimer(15);
    wrapper.vm.cancelSleepTimer();
    vi.advanceTimersByTime(15 * 60 * 1000);

    expect(wrapper.vm.AP.pause).not.toHaveBeenCalled();
  });

  test('unmounting the player clears the interval', () => {
    const wrapper = mountPlayer();
    wrapper.vm.AP = { pause: vi.fn() };
    wrapper.vm.startSleepTimer(15);

    wrapper.unmount();
    wrapper.vm.AP.pause.mockClear();
    vi.advanceTimersByTime(15 * 60 * 1000);

    expect(wrapper.vm.AP.pause).not.toHaveBeenCalled();
  });
});

describe('AudioPlayer keyboard shortcuts', () => {
  let wrapper;
  let extra;

  function mountLoaded() {
    wrapper = mount(AudioPlayer, {
      attachTo: document.body,
      props: { audioUrl: '', fileName: 'lecture.mp3', fileType: 'audio/mpeg', startAt: 0, bookmarks: [] },
      global: { plugins: [makeStore()], stubs: { Spinner: true } },
    });
    wrapper.vm.AP = { play: vi.fn(), pause: vi.fn(), currentTime: 100, duration: 1000, volume: 1 };
    wrapper.vm.loadedData = true;
    return wrapper.vm.AP;
  }

  function press(code, { target = document.body, ...options } = {}) {
    const event = new KeyboardEvent('keydown', { code, bubbles: true, cancelable: true, ...options });
    target.dispatchEvent(event);
    return event;
  }

  function addElement(html) {
    extra = document.createElement('div');
    extra.innerHTML = html;
    document.body.appendChild(extra);
    return extra.firstElementChild;
  }

  afterEach(() => {
    wrapper.unmount();
    extra?.remove();
    extra = null;
  });

  test('space toggles play/pause and prevents the page scroll', () => {
    const AP = mountLoaded();

    expect(press('Space').defaultPrevented).toBe(true);
    expect(AP.play).toHaveBeenCalledTimes(1);

    wrapper.vm.status = 'PLAYING';
    press('Space');
    expect(AP.pause).toHaveBeenCalledTimes(1);
  });

  test('holding space toggles only once, still without scrolling', () => {
    const AP = mountLoaded();
    press('Space');
    expect(press('Space', { repeat: true }).defaultPrevented).toBe(true);
    expect(AP.play).toHaveBeenCalledTimes(1);
    expect(AP.pause).not.toHaveBeenCalled();
  });

  test('left/right seek by the same amount as the buttons', () => {
    const AP = mountLoaded();
    press('ArrowRight');
    expect(AP.currentTime).toBe(120);
    press('ArrowLeft');
    press('ArrowLeft');
    expect(AP.currentTime).toBe(80);
  });

  test('up/down change the volume, clamped to 0..1, and the slider follows', async () => {
    const AP = mountLoaded();
    press('ArrowUp');
    expect(AP.volume).toBe(1);

    for (let i = 0; i < 3; i++) press('ArrowDown');
    await wrapper.vm.$nextTick();
    expect(AP.volume).toBe(0.7);
    expect(wrapper.find('input[aria-label="Volume"]').element.value).toBe('0.7');

    for (let i = 0; i < 20; i++) press('ArrowDown');
    expect(AP.volume).toBe(0);
  });

  test('the volume carries over to the next file', () => {
    mountLoaded();
    press('ArrowDown');
    wrapper.vm.init();
    expect(wrapper.vm.AP.volume).toBe(0.9);
  });

  test('space on a focused player control clicks that control', () => {
    const AP = mountLoaded();
    const forwardButton = wrapper.findAll('.control-icon')[3].element;
    press('Space', { target: forwardButton });
    expect(AP.currentTime).toBe(120);
    expect(AP.play).not.toHaveBeenCalled();
  });

  test.each([
    ['<input type="text" />', 'Space'],
    ['<input type="range" />', 'ArrowLeft'],
    ['<textarea></textarea>', 'ArrowUp'],
    ['<select></select>', 'ArrowDown'],
    ['<div contenteditable="true"></div>', 'Space'],
    ['<button></button>', 'Space'],
    ['<a href="#"></a>', 'Space'],
  ])('focus on %s keeps %s for itself', (html, code) => {
    const AP = mountLoaded();
    expect(press(code, { target: addElement(html) }).defaultPrevented).toBe(false);
    expect(AP).toMatchObject({ currentTime: 100, volume: 1 });
    expect(AP.play).not.toHaveBeenCalled();
  });

  test('arrows still work while a button is focused', () => {
    const AP = mountLoaded();
    press('ArrowRight', { target: addElement('<button></button>') });
    expect(AP.currentTime).toBe(120);
  });

  test.each([
    ['a modal is open', () => addElement('<div class="backdrop"></div>'), {}],
    ['a modifier key is held', () => {}, { ctrlKey: true }],
    ['something else listens to keys', () => { wrapper.vm.$store.state.avoidKeyListeners = true; }, {}],
    ['no file is loaded', () => { wrapper.vm.loadedData = false; }, {}],
  ])('ignored when %s', (_name, setup, options) => {
    const AP = mountLoaded();
    setup();
    expect(press('Space', options).defaultPrevented).toBe(false);
    expect(press('ArrowRight', options).defaultPrevented).toBe(false);
    expect(AP.play).not.toHaveBeenCalled();
    expect(AP.currentTime).toBe(100);
  });

  test('ignored when the event was already handled', () => {
    const AP = mountLoaded();
    const input = addElement('<div></div>');
    input.addEventListener('keydown', (e) => e.preventDefault());
    press('Space', { target: input });
    expect(AP.play).not.toHaveBeenCalled();
  });

  test('other keys are left alone', () => {
    mountLoaded();
    expect(press('KeyA').defaultPrevented).toBe(false);
  });

  test('the listener is removed on unmount', () => {
    const AP = mountLoaded();
    wrapper.unmount();
    press('Space');
    expect(AP.play).not.toHaveBeenCalled();
  });
});

describe('AudioPlayer position saving', () => {
  function playing(wrapper) {
    // same object the component sees, so that e.target === this.AP
    wrapper.vm.AP = { currentTime: 0, duration: 600, pause() {} };
    wrapper.vm.loadedData = true;
    wrapper.vm.onPlay();
    return wrapper.vm.AP;
  }
  // timeupdate fires about 4 times per second
  function play(wrapper, audio, seconds) {
    for (let i = 0; i < seconds * 4; i++) {
      vi.advanceTimersByTime(250);
      audio.currentTime += 0.25;
      wrapper.vm.onTimeupdate({ target: audio });
    }
  }

  test('saves every 10 seconds while playing', () => {
    const wrapper = mountPlayer();
    play(wrapper, playing(wrapper), 35);
    expect(wrapper.emitted('updateCurrentTime')).toEqual(
      [10, 20, 30].map((currentTime) => [{ currentTime, silent: true }])
    );
  });

  test('ignores late events from the previous audio', () => {
    const wrapper = mountPlayer();
    playing(wrapper);
    play(wrapper, { currentTime: 300 }, 15);
    expect(wrapper.emitted('updateCurrentTime')).toBeUndefined();
  });

  test('saves a bit before the end when the file ends', () => {
    const wrapper = mountPlayer();
    wrapper.vm.onEnded({ target: { currentTime: 600 } });
    expect(wrapper.emitted('updateCurrentTime')).toEqual([[{ currentTime: 580 }]]);
  });
});
