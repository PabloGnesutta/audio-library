import { describe, test, expect, vi, beforeEach } from 'vitest';
import { mount } from '@vue/test-utils';
import { createStore } from 'vuex';
import TagsModal from '../../../../src/components/tree/popups/TagsModal.vue';
import FileController from '../../../../src/controller/file-controller';

vi.mock('../../../../src/controller/file-controller', () => ({
  default: {
    updateFile: vi.fn(),
    addTagsToMultipleFiles: vi.fn(),
    removeTagsFromMultipleFiles: vi.fn(),
  },
}));

function makeStore() {
  const store = createStore({
    modules: {
      tree: {
        namespaced: true,
        state: {},
        getters: { allTags: () => ['podcast', 'spanish'] },
        mutations: { refreshTree: () => {} },
      },
    },
  });
  store.commit = vi.fn();
  return store;
}

function mountModal() {
  const store = makeStore();
  const wrapper = mount(TagsModal, { global: { plugins: [store] } });
  return { wrapper, store };
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('TagsModal single-file mode', () => {
  test('is not rendered until an edit is prompted', () => {
    const { wrapper } = mountModal();
    expect(wrapper.findComponent({ name: 'ModalBox' }).exists()).toBe(false);
  });

  test('promptEditTags seeds the tag list from the file and titles the modal with its name', async () => {
    const { wrapper } = mountModal();
    await wrapper.vm.promptEditTags({ _id: 'f1', name: 'lecture.mp3', tags: ['spanish'] });
    await wrapper.vm.$nextTick();

    expect(wrapper.vm.tags).toEqual(['spanish']);
    expect(wrapper.text()).toContain('Tags for lecture.mp3');
    expect(wrapper.text()).toContain('Save');
  });

  test('save() replaces the file\'s tags and refreshes the tree', async () => {
    FileController.updateFile.mockResolvedValue({
      data: { folders: ['f'], files: ['x'] },
    });
    const { wrapper, store } = mountModal();
    await wrapper.vm.promptEditTags({ _id: 'f1', name: 'lecture.mp3', tags: ['spanish'] });
    wrapper.vm.tags = ['spanish', 'favorite'];

    await wrapper.vm.save();

    expect(FileController.updateFile).toHaveBeenCalledWith('f1', 'tags', ['spanish', 'favorite']);
    expect(store.commit).toHaveBeenCalledWith('tree/refreshTree', { folders: ['f'], files: ['x'] });
    expect(wrapper.vm.mode).toBeNull();
  });
});

describe('TagsModal multiple-files mode', () => {
  test('promptEditTagsForMultipleFiles starts with an empty tag list and a count-based title', async () => {
    const { wrapper } = mountModal();
    await wrapper.vm.promptEditTagsForMultipleFiles([
      { _id: 'a', tags: ['x'] },
      { _id: 'b', tags: ['y', 'z'] },
    ]);
    await wrapper.vm.$nextTick();

    expect(wrapper.vm.tags).toEqual([]);
    expect(wrapper.text()).toContain('Apply tags to 2 files');
    expect(wrapper.text()).toContain('Apply tags');
  });

  test('save() applies (not replaces) tags across every selected file and emits tagsAppliedToMultipleFiles', async () => {
    FileController.addTagsToMultipleFiles.mockResolvedValue({
      data: { folders: ['f'], files: ['x'] },
    });
    const { wrapper, store } = mountModal();
    await wrapper.vm.promptEditTagsForMultipleFiles([{ _id: 'a' }, { _id: 'b' }]);
    wrapper.vm.tags = ['favorite'];

    await wrapper.vm.save();

    expect(FileController.addTagsToMultipleFiles).toHaveBeenCalledWith(['a', 'b'], ['favorite']);
    expect(FileController.updateFile).not.toHaveBeenCalled();
    expect(store.commit).toHaveBeenCalledWith('tree/refreshTree', { folders: ['f'], files: ['x'] });
    expect(wrapper.emitted('tagsAppliedToMultipleFiles')).toBeTruthy();
    expect(wrapper.vm.mode).toBeNull();
  });
});

describe('TagsModal removing tags from multiple files', () => {
  const files = [
    { _id: 'a', tags: ['spanish', 'podcast'] },
    { _id: 'b', tags: ['podcast'] },
    { _id: 'c' },
  ];

  async function openRemoveTab() {
    const mounted = mountModal();
    await mounted.wrapper.vm.promptEditTagsForMultipleFiles(files);
    await mounted.wrapper.findAll('.mode-switch button')[1].trigger('click');
    return mounted;
  }

  test('is only offered when a selected file has tags, and never for a single file', async () => {
    const { wrapper } = mountModal();
    await wrapper.vm.promptEditTagsForMultipleFiles([{ _id: 'c' }]);
    expect(wrapper.find('.mode-switch').exists()).toBe(false);

    wrapper.vm.resetState();
    await wrapper.vm.promptEditTags({ _id: 'a', name: 'a.mp3', tags: ['podcast'] });
    expect(wrapper.find('.mode-switch').exists()).toBe(false);
  });

  test('lists the tags the selected files have, with how many have each', async () => {
    const { wrapper } = await openRemoveTab();
    expect(wrapper.text()).toContain('Remove tags from 3 files');
    expect(wrapper.findAll('.tag-chip').map((chip) => chip.text())).toEqual(['podcast2/3', 'spanish1/3']);
    expect(wrapper.find('.btn-primary').attributes('disabled')).toBeDefined();
  });

  test('removes only the chosen tags, refreshes the tree and closes', async () => {
    FileController.removeTagsFromMultipleFiles.mockResolvedValue({ data: { folders: ['f'], files: ['x'] } });
    const { wrapper, store } = await openRemoveTab();
    const [podcast, spanish] = wrapper.findAll('.tag-chip');
    await podcast.trigger('click');
    await spanish.trigger('click');
    await spanish.trigger('click'); // changed my mind

    await wrapper.find('.btn-primary').trigger('click');

    expect(FileController.removeTagsFromMultipleFiles).toHaveBeenCalledWith(['a', 'b', 'c'], ['podcast']);
    expect(FileController.addTagsToMultipleFiles).not.toHaveBeenCalled();
    await vi.waitFor(() => expect(wrapper.vm.mode).toBeNull());
    expect(store.commit).toHaveBeenCalledWith('tree/refreshTree', { folders: ['f'], files: ['x'] });
    expect(wrapper.emitted('tagsRemovedFromMultipleFiles')).toBeTruthy();
  });

  test('a failed removal keeps the modal and the choice', async () => {
    FileController.removeTagsFromMultipleFiles.mockRejectedValue(new Error('nope'));
    const { wrapper, store } = await openRemoveTab();
    await wrapper.find('.tag-chip').trigger('click');
    await wrapper.vm.removeTagsFromFiles();

    expect(wrapper.vm.mode).toBe('multiple');
    expect(wrapper.vm.tagsToRemove).toEqual(['podcast']);
    expect(store.commit).not.toHaveBeenCalled();
  });
});

describe('TagsModal tag editing', () => {
  test('addTag trims, lowercases, and dedupes', async () => {
    const { wrapper } = mountModal();
    await wrapper.vm.promptEditTagsForMultipleFiles([{ _id: 'a' }]);

    wrapper.vm.newTag = '  Spanish  ';
    wrapper.vm.addTag();
    wrapper.vm.newTag = 'spanish';
    wrapper.vm.addTag();
    wrapper.vm.newTag = '   ';
    wrapper.vm.addTag();

    expect(wrapper.vm.tags).toEqual(['spanish']);
  });

  test('removeTag removes only the given tag', async () => {
    const { wrapper } = mountModal();
    await wrapper.vm.promptEditTags({ _id: 'f1', name: 'x.mp3', tags: ['a', 'b', 'c'] });

    wrapper.vm.removeTag('b');

    expect(wrapper.vm.tags).toEqual(['a', 'c']);
  });
});
