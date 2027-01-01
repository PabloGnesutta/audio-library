import { describe, test, expect, vi, beforeEach } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import AddBookmarkModal from '../../src/components/bookmarks/AddBookmarkModal.vue';
import BookmarkController from '../../src/controller/bookmark-controller';

vi.mock('../../src/controller/bookmark-controller', () => ({ default: { create: vi.fn() } }));

beforeEach(() => vi.clearAllMocks());

describe('AddBookmarkModal', () => {
  const mountModal = () =>
    mount(AddBookmarkModal, { props: { currentFile: { _id: 'a' }, currentTime: 100 } });

  test('keeps the time and file it was opened with while the audio goes on', async () => {
    BookmarkController.create.mockResolvedValue({ data: { _id: 'n' } });
    const wrapper = mountModal();
    await wrapper.setProps({ currentTime: 160, currentFile: { _id: 'b' } });
    await wrapper.find('.btn-primary').trigger('click');
    await flushPromises();
    expect(BookmarkController.create.mock.lastCall[0]).toMatchObject({ time: 100, file: 'a' });
    expect(wrapper.emitted('bookmarkAdded')).toEqual([[{ _id: 'n', file: 'a' }]]);
    expect(wrapper.emitted('closeModal')).toHaveLength(1);
  });

  test('stays open with the note when saving fails', async () => {
    BookmarkController.create.mockRejectedValue(new Error('offline'));
    const wrapper = mountModal();
    await wrapper.find('textarea').setValue('a long note');
    await wrapper.find('.btn-primary').trigger('click');
    await flushPromises();
    expect(wrapper.emitted('closeModal')).toBeUndefined();
    expect(wrapper.find('textarea').element.value).toBe('a long note');
  });
});
