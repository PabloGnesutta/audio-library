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
        mutations: { setTotalDuration: () => {}, setFlooredCurrentTime: () => {} },
      },
    },
  });
}

function mountPlayer() {
  return mount(AudioPlayer, {
    props: { audioUrl: '', fileName: 'lecture.mp3', fileType: 'audio/mpeg', startAt: 0, bookmarks: [] },
    global: { plugins: [makeStore()] },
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

  test('plays, and does not throw while the audio url is still being fetched', async () => {
    const wrapper = await mountAt(214);
    await wrapper.find('.resume').trigger('click');
    wrapper.vm.AP = { play: vi.fn(), pause: vi.fn() };
    await wrapper.find('.resume').trigger('click');
    await wrapper.vm.$nextTick();
    expect(wrapper.vm.AP.play).toHaveBeenCalledTimes(1);
  });
});

describe('AudioPlayer progress bar', () => {
  // Regression: the drag only ended on mouseup, so after dragging with a
  // finger the next tap anywhere else moved the position again.
  test('a drag with a finger ends when the finger is lifted', () => {
    const wrapper = mountPlayer();
    document.body.appendChild(wrapper.element);
    wrapper.vm.AP = { currentTime: 0, duration: 100, pause: vi.fn() };
    wrapper.vm.progressBarWidth = 100;
    const move = (clientX) =>
      document.dispatchEvent(new MouseEvent('mousemove', { clientX }));

    wrapper.vm.onProgressBarMousedown({});
    move(80);
    expect(wrapper.vm.AP.currentTime).toBe(80);

    document.dispatchEvent(new Event('touchend'));
    move(50);
    expect(wrapper.vm.AP.currentTime).toBe(80);
    wrapper.element.remove();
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
      global: { plugins: [makeStore()] },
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

  test('up/down change the volume, clamped to 0..1, and show it while lowered', async () => {
    const AP = mountLoaded();
    press('ArrowUp');
    expect(AP.volume).toBe(1);
    expect(wrapper.find('.volume-level').exists()).toBe(false);

    for (let i = 0; i < 3; i++) press('ArrowDown');
    await wrapper.vm.$nextTick();
    expect(AP.volume).toBe(0.7);
    expect(wrapper.find('.volume-level').text()).toBe('Vol 70%');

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
    wrapper.vm.AP = { currentTime: 0, duration: 600 };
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
