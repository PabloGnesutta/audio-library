import { describe, test, expect, vi, beforeEach } from 'vitest';
import { shallowMount } from '@vue/test-utils';
import store from '../../../src/store';
import TreeNavigation from '../../../src/components/tree/TreeNavigation.vue';
import FileController from '../../../src/controller/file-controller';
import FileRow from '../../../src/components/tree/FileRow.vue';

vi.mock('../../../src/controller/file-controller', () => ({
  default: { updateMultipleFiles: vi.fn() },
}));

const files = [
  { _id: 'ten', name: 'Track 10', duration: 5, folderId: 0 },
  { _id: 'two', name: 'Track 2', duration: 90, folderId: 0 },
  { _id: 'one', name: 'track 1', duration: 30, folderId: 0 },
];

// The real store is used on purpose: what matters here is that the rows and
// the indexes handed to the player come from the same order.
function mountTree() {
  return shallowMount(TreeNavigation, {
    global: {
      plugins: [store],
      directives: { 'drop-files': {} },
    },
  });
}

const rowIds = (wrapper) =>
  wrapper.findAllComponents(FileRow).map((row) => row.props('file')._id);

beforeEach(() => {
  localStorage.clear();
  store.commit('tree/setSortOrder', 'default');
  store.commit('tree/refreshTree', { folders: [{ id: 0, name: 'Desktop' }], files });
});

describe('TreeNavigation sort control', () => {
  test('starts on the default order', () => {
    const wrapper = mountTree();
    expect(wrapper.find('.sort-select').element.value).toBe('default');
    expect(rowIds(wrapper)).toEqual(['ten', 'two', 'one']);
  });

  test('choosing an order re-sorts the rows and stores the choice', async () => {
    const wrapper = mountTree();

    await wrapper.find('.sort-select').setValue('name-asc');
    expect(rowIds(wrapper)).toEqual(['one', 'two', 'ten']);
    expect(localStorage.getItem('fileSortOrder')).toBe('name-asc');

    await wrapper.find('.sort-select').setValue('duration-desc');
    expect(rowIds(wrapper)).toEqual(['two', 'one', 'ten']);
  });

  test('opening a row after sorting selects the file that was clicked', async () => {
    const wrapper = mountTree();
    await wrapper.find('.sort-select').setValue('duration-asc');

    const row = wrapper.findAllComponents(FileRow)[1];
    row.vm.$emit('openFile');

    const [{ treeIndex, fileIndex }] = wrapper.emitted('fileSelected')[0];
    expect(row.props('file')._id).toBe('one');
    expect(store.state.tree.arbol[treeIndex].files[fileIndex]._id).toBe('one');
  });
});

describe('TreeNavigation tag filter', () => {
  // Otherwise every file stays hidden by a filter whose chip is gone
  test('drops an active filter once no file has that tag anymore', async () => {
    const folders = [{ id: 0, name: 'Desktop' }];
    const file = { _id: 'a', name: 'a', folderId: 0 };
    store.commit('tree/refreshTree', { folders, files: [{ ...file, tags: ['x', 'y'] }] });
    const wrapper = mountTree();
    await wrapper.findAll('.tag-filter-row .tag-chip')[0].trigger('click');
    await wrapper.findAll('.tag-filter-row .tag-chip')[1].trigger('click');
    expect(wrapper.vm.activeTagFilters).toEqual(['x', 'y']);

    store.commit('tree/refreshTree', { folders, files: [{ ...file, tags: ['y'] }] });
    await wrapper.vm.$nextTick();

    expect(wrapper.vm.activeTagFilters).toEqual(['y']);
  });
});

test('the completed button unmarks when everything selected is completed', async () => {
  const folders = [{ id: 0, name: 'Desktop' }];
  FileController.updateMultipleFiles.mockResolvedValue({ data: { folders, files } });
  const wrapper = mountTree();
  const click = async (label) => {
    await wrapper.find(`[aria-label="${label}"]`).trigger('click');
    return FileController.updateMultipleFiles.mock.lastCall;
  };

  wrapper.vm.selectedFiles = [{ _id: 'a', completed: true }, { _id: 'b', completed: false }];
  await wrapper.vm.$nextTick();
  expect(await click('Mark as completed')).toEqual([['a', 'b'], 'completed', true]);

  wrapper.vm.selectedFiles = [{ _id: 'a', completed: true }];
  await wrapper.vm.$nextTick();
  expect(await click('Mark as not completed')).toEqual([['a'], 'completed', false]);
});

test('an open folder without files says so', () => {
  store.commit('tree/refreshTree', { folders: [{ id: 0, name: 'Desktop' }], files: [] });
  expect(mountTree().find('.folder-note').text()).toBe('No files in this folder yet');
});
