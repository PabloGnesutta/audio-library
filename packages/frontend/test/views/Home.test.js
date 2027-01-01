import { describe, test, expect, vi, beforeEach } from 'vitest';
import { flushPromises, shallowMount } from '@vue/test-utils';
import store from '../../src/store';
import Home from '../../src/views/Home.vue';
import eventBus from '../../src/plugins/event-bus';
import FileController from '../../src/controller/file-controller';

vi.mock('../../src/controller/file-controller', () => ({
  default: { getUrl: vi.fn(), updateMetadata: vi.fn() },
}));
vi.mock('../../src/controller/bookmark-controller', () => ({
  default: { getForFile: vi.fn(() => Promise.resolve({ data: { bookmarks: [] } })) },
}));

const player = {
  init: vi.fn(),
  prepare: vi.fn(),
  retry: vi.fn(),
  setCurrentTimeOnEvent: vi.fn(),
  onLoadFailed() {
    this.loadFailed = true;
  },
};
const closeSidebar = vi.fn();

const makeFile = (_id, name, duration) => ({
  _id,
  name,
  duration,
  folderId: 0,
  metaData: { currentTime: 0 },
});

// Default order: a, b, c. Shortest first: c, a, b.
function mountHome() {
  store.commit('tree/setSortOrder', 'default');
  store.commit('tree/refreshTree', {
    folders: [{ id: 0, name: 'Desktop' }],
    files: [makeFile('a', 'a', 20), makeFile('b', 'b', 30), makeFile('c', 'c', 10)],
  });
  store.commit('auth/setUser', {});
  return shallowMount(Home, {
    global: {
      plugins: [store],
      directives: { 'drop-files': {} },
      stubs: {
        SidebarAndMain: {
          template: '<div><slot name="sidebar" /><slot name="main" /></div>',
          methods: { openSidebar() {}, closeSidebar },
        },
        TreeNavigation: {
          template: '<div />',
          emits: ['fileSelected'],
          methods: {
            openFileWithIndexes(treeIndex, fileIndex, options) {
              this.$emit('fileSelected', { treeIndex, fileIndex, ...options });
            },
          },
        },
        AudioPlayer: {
          template: '<div />',
          data: () => ({ loadFailed: false }),
          methods: player,
        },
      },
    },
  });
}

beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
  FileController.getUrl.mockResolvedValue({ data: { url: 'blob:audio' } });
  vi.spyOn(console, 'log').mockImplementation(() => {});
});

describe('Home previous/next', () => {
  test('follow the displayed order after sorting while a file is playing', () => {
    const { vm } = mountHome();
    vm.onFileSelected({ treeIndex: 0, fileIndex: 0 });
    expect(vm.currentFile._id).toBe('a');

    store.commit('tree/setSortOrder', 'duration-asc');

    vm.selectNext(true);
    expect(vm.currentFile._id).toBe('b');
    vm.selectNext(true); // last one, stays
    expect(vm.currentFile._id).toBe('b');

    vm.selectPrevious();
    vm.selectPrevious();
    expect(vm.currentFile._id).toBe('c');
  });

  test('progress is saved on the playing file, not on whichever took its place', async () => {
    const { vm } = mountHome();
    vm.onFileSelected({ treeIndex: 0, fileIndex: 0 });
    await flushPromises();
    store.commit('tree/setSortOrder', 'duration-asc');
    FileController.updateMetadata.mockResolvedValue({});

    await vm.updateCurrentTime({ currentTime: 15 });

    const times = store.state.tree.arbol[0].files.map((f) => [f._id, f.metaData.currentTime]);
    expect(times).toEqual([['c', 0], ['a', 15], ['b', 0]]);
  });

  describe.each([
    ['next', (vm) => vm.selectNext()],
    ['auto-advance', (vm) => vm.selectNext(true)],
    ['previous', (vm) => vm.selectPrevious()],
  ])('%s on a file shared by someone else', (_name, select) => {
    test('does nothing', () => {
      const { vm } = mountHome();
      vm.onSharedFileSelected(makeFile('s', 's', 20));

      expect(() => select(vm)).not.toThrow();
      expect(vm.currentFile._id).toBe('s');
    });

    test('ignores indexes left over from an own file', () => {
      const { vm } = mountHome();
      vm.onFileSelected({ treeIndex: 0, fileIndex: 1 });
      vm.onSharedFileSelected(makeFile('s', 's', 20));
      // Opening a shared file clears these; put them back.
      vm.currentTreeIndex = 0;
      vm.currentFileIndex = 1;

      select(vm);
      expect(vm.currentFile._id).toBe('s');
    });
  });
});

describe('Home opening files', () => {
  const open = async (vm, event) => {
    vm.onFileSelected({ treeIndex: 0, ...event });
    await flushPromises();
  };

  test('a chosen file plays and shows the player, unless turned off', async () => {
    const { vm } = mountHome();
    await open(vm, { fileIndex: 0 });
    expect(player.prepare).toHaveBeenLastCalledWith(true);
    expect(closeSidebar).toHaveBeenCalledTimes(1);

    localStorage.setItem('playOnSelectEnabled', 'false');
    await open(vm, { fileIndex: 1 });
    expect(player.prepare).toHaveBeenLastCalledWith(false);
    expect(closeSidebar).toHaveBeenCalledTimes(1);
  });

  test('the last file seen never plays by itself when the app opens', async () => {
    const { vm } = mountHome();
    await open(vm, { fileIndex: 0, restored: true });
    expect(player.prepare).toHaveBeenLastCalledWith(false);
    expect(closeSidebar).not.toHaveBeenCalled();
  });

  test('choosing the current file again shows it without reloading', async () => {
    const { vm } = mountHome();
    await open(vm, { fileIndex: 0, restored: true });
    await open(vm, { fileIndex: 0, seekTime: 7 });
    expect(player.prepare).toHaveBeenCalledTimes(1);
    expect(player.setCurrentTimeOnEvent).toHaveBeenCalledWith(7);
    expect(closeSidebar).toHaveBeenCalledTimes(1);
  });

  test('choosing it again retries when it failed to load', async () => {
    vi.spyOn(eventBus, '$emit').mockImplementation(() => {});
    FileController.getUrl.mockRejectedValue(new Error('offline'));
    const { vm } = mountHome();
    await open(vm, { fileIndex: 0 });
    await open(vm, { fileIndex: 0 });
    expect(player.retry).toHaveBeenCalledTimes(1);
  });

  test('a late url of a previous choice is ignored', async () => {
    const { vm } = mountHome();
    let resolveFirst;
    FileController.getUrl.mockReturnValueOnce(new Promise((r) => (resolveFirst = r)));
    await open(vm, { fileIndex: 0 });
    await open(vm, { fileIndex: 1 });
    resolveFirst({ data: { url: 'blob:first' } });
    await flushPromises();
    expect(vm.audioUrl).toBe('blob:audio');
    expect(vm.loadedFile._id).toBe('b');
    expect(player.init).toHaveBeenCalledTimes(1);
  });
});

describe('Home position saving', () => {
  test("goes to the file still playing while the next one's url is loading", async () => {
    const { vm } = mountHome();
    FileController.updateMetadata.mockResolvedValue({});
    vm.onFileSelected({ treeIndex: 0, fileIndex: 0 });
    await flushPromises();

    FileController.getUrl.mockReturnValue(new Promise(() => {}));
    vm.onFileSelected({ treeIndex: 0, fileIndex: 1 });
    await vm.updateCurrentTime({ currentTime: 15 });

    expect(FileController.updateMetadata).toHaveBeenCalledWith('a', 'currentTime', 15);
    expect(vm.currentFile._id).toBe('b');
    expect(vm.currentFile.metaData.currentTime).toBe(0);
  });

  test('is skipped for files shared by someone else', async () => {
    const { vm } = mountHome();
    vm.onSharedFileSelected(makeFile('s', 's', 20));
    await flushPromises();
    await vm.updateCurrentTime({ currentTime: 15 });
    expect(FileController.updateMetadata).not.toHaveBeenCalled();
  });

  test('only a failed periodic save is silent', async () => {
    const { vm } = mountHome();
    vm.onFileSelected({ treeIndex: 0, fileIndex: 0 });
    await flushPromises();
    FileController.updateMetadata.mockRejectedValue(new Error('offline'));
    const emit = vi.spyOn(eventBus, '$emit').mockImplementation(() => {});

    await vm.updateCurrentTime({ currentTime: 15, silent: true });
    expect(emit).not.toHaveBeenCalled();
    await vm.updateCurrentTime({ currentTime: 15 });
    expect(emit).toHaveBeenCalledTimes(1);
  });
});
