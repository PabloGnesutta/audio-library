import { describe, test, expect, vi, beforeEach } from 'vitest';
import { shallowMount } from '@vue/test-utils';
import store from '../../src/store';
import Home from '../../src/views/Home.vue';
import FileController from '../../src/controller/file-controller';

vi.mock('../../src/controller/file-controller', () => ({
  default: { getUrl: vi.fn(), updateMetadata: vi.fn() },
}));
vi.mock('../../src/controller/bookmark-controller', () => ({
  default: { getForFile: vi.fn(() => Promise.resolve({ data: { bookmarks: [] } })) },
}));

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
        SidebarAndMain: { template: '<div><slot name="sidebar" /><slot name="main" /></div>' },
        TreeNavigation: {
          template: '<div />',
          emits: ['fileSelected'],
          methods: {
            openFileWithIndexes(treeIndex, fileIndex) {
              this.$emit('fileSelected', { treeIndex, fileIndex });
            },
          },
        },
        AudioPlayer: { template: '<div />', methods: { init() {} } },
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
    store.commit('tree/setSortOrder', 'duration-asc');
    FileController.updateMetadata.mockResolvedValue({});

    await vm.updateCurrentTime({ currentTime: 15 });

    const times = store.state.tree.arbol[0].files.map((f) => [f._id, f.metaData.currentTime]);
    expect(times).toEqual([['c', 0], ['a', 15], ['b', 0]]);
  });
});
