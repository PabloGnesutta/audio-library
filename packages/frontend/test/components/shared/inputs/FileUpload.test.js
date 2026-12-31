import { describe, test, expect, vi, beforeEach } from 'vitest';
import { mount, flushPromises } from '@vue/test-utils';
import { createStore } from 'vuex';
import FileUpload from '../../../../src/components/shared/inputs/FileUpload.vue';
import FileController from '../../../../src/controller/file-controller';

vi.mock('../../../../src/controller/file-controller', () => ({
  default: {
    getUploadUrls: vi.fn(),
    uploadToStorage: vi.fn(),
    confirmUpload: vi.fn(),
  },
}));
vi.mock('../../../../src/helpers/audio-duration', () => ({
  readAudioDuration: async () => 60,
}));

const folder = { id: 'main', name: 'Main' };

function audioFile(name, { type = 'audio/mpeg', size } = {}) {
  const file = new File(['same size'], name, { type });
  if (size) Object.defineProperty(file, 'size', { value: size });
  return file;
}

async function mountUploader(files, targetFolder = folder) {
  const store = createStore({
    modules: {
      tree: {
        namespaced: true,
        getters: { arbol: () => [{ folder: { id: 'other' } }, { folder }], folders: () => [folder] },
      },
      fileUpload: {
        namespaced: true,
        getters: { filesToUpload: () => files, filesTargetFolder: () => targetFolder },
      },
    },
  });
  store.commit = vi.fn();
  const wrapper = mount(FileUpload, { global: { plugins: [store] } });
  await flushPromises();
  return { wrapper, store };
}

const clickUpload = async (wrapper) => {
  await wrapper.find('button').trigger('click');
  await flushPromises();
};
const statuses = (wrapper) => wrapper.vm.items.map((item) => item.status);
const isClosed = (store) =>
  store.commit.mock.calls.some(
    ([name, value]) => name === 'fileUpload/setFilesToUpload' && value === null
  );

beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  FileController.getUploadUrls.mockImplementation(async (files) => ({
    data: { urls: files.map(({ name }) => ({ url: `url-${name}`, key: `key-${name}` })) },
  }));
  FileController.uploadToStorage.mockResolvedValue({});
  FileController.confirmUpload.mockImplementation(async (file) => ({
    data: { file: { name: file.name } },
  }));
});

describe('FileUpload', () => {
  test('uploads every file, adds them to the tree and closes', async () => {
    const { wrapper, store } = await mountUploader([audioFile('a.mp3'), audioFile('b.mp3')]);
    await clickUpload(wrapper);

    expect(store.commit).toHaveBeenCalledWith('tree/addFileToTree', {
      treeIndex: 1,
      file: { name: 'a.mp3' },
    });
    expect(store.commit).toHaveBeenCalledWith('tree/addFileToTree', {
      treeIndex: 1,
      file: { name: 'b.mp3' },
    });
    expect(isClosed(store)).toBe(true);
  });

  test('a failed file, even of the same size as others, can be retried alone', async () => {
    FileController.uploadToStorage.mockImplementation(async (file) => {
      if (file.name === 'b.mp3') throw new Error('Network Error');
    });
    const { wrapper, store } = await mountUploader([audioFile('a.mp3'), audioFile('b.mp3')]);
    await clickUpload(wrapper);

    expect(statuses(wrapper)).toEqual(['uploaded', 'error']);
    expect(wrapper.text()).toContain('Connection failed');
    expect(wrapper.text()).toContain('Failed uploads: 1');
    expect(isClosed(store)).toBe(false);
    expect(wrapper.find('button').text()).toBe('Retry failed files');

    FileController.uploadToStorage.mockReset();
    FileController.uploadToStorage.mockResolvedValue({});
    await clickUpload(wrapper);

    expect(FileController.uploadToStorage).toHaveBeenCalledTimes(1);
    expect(FileController.uploadToStorage.mock.calls[0][0].name).toBe('b.mp3');
    expect(isClosed(store)).toBe(true);
  });

  test('can be closed after a failure', async () => {
    FileController.uploadToStorage.mockRejectedValue(new Error('Network Error'));
    const { wrapper, store } = await mountUploader([audioFile('a.mp3')]);
    await clickUpload(wrapper);

    await wrapper.find('.close-icon-minimized').trigger('click');
    expect(isClosed(store)).toBe(true);
  });

  test('only repeats the confirmation when the file already reached storage', async () => {
    FileController.confirmUpload.mockRejectedValueOnce({
      response: { status: 400, data: 'Error while updating file' },
    });
    const { wrapper, store } = await mountUploader([audioFile('a.mp3')]);
    await clickUpload(wrapper);
    expect(wrapper.text()).toContain('Error while updating file');

    await clickUpload(wrapper);
    expect(FileController.getUploadUrls).toHaveBeenCalledTimes(1);
    expect(FileController.uploadToStorage).toHaveBeenCalledTimes(1);
    expect(FileController.confirmUpload.mock.calls[1][1].key).toBe('key-a.mp3');
    expect(isClosed(store)).toBe(true);
  });

  test("doesn't show storage's XML errors", async () => {
    FileController.uploadToStorage.mockRejectedValue({
      response: { status: 403, data: '<?xml version="1.0"?>' },
    });
    const { wrapper } = await mountUploader([audioFile('a.mp3')]);
    await clickUpload(wrapper);
    expect(wrapper.text()).toContain('Upload failed (403)');
    expect(wrapper.text()).not.toContain('xml');
  });

  test('can be tried again when the signed URLs fail', async () => {
    FileController.getUploadUrls.mockRejectedValueOnce(new Error('Network Error'));
    const { wrapper, store } = await mountUploader([audioFile('a.mp3')]);
    await clickUpload(wrapper);
    expect(statuses(wrapper)).toEqual(['selected']);

    await clickUpload(wrapper);
    expect(isClosed(store)).toBe(true);
  });

  test('uploads to the first folder when opened without a target folder', async () => {
    const { wrapper, store } = await mountUploader([audioFile('a.mp3')], null);
    await clickUpload(wrapper);
    expect(FileController.confirmUpload.mock.calls[0][1].folderId).toBe('main');
    expect(isClosed(store)).toBe(true);
  });

  test('says which files are rejected and why', async () => {
    const { wrapper } = await mountUploader([
      audioFile('ok.mp3'),
      audioFile('song.flac', { type: 'audio/flac' }),
      audioFile('cover.png', { type: 'image/png' }),
      audioFile('huge.mp3', { size: 1.6 * 1024 ** 3 }),
    ]);
    expect(wrapper.vm.items.map((item) => item.file.name)).toEqual(['ok.mp3']);
    expect(wrapper.text()).toContain('song.flac: flac files are not supported');
    expect(wrapper.text()).toContain('cover.png: not an audio file');
    expect(wrapper.text()).toContain('huge.mp3: larger than 1.5 GB');
  });
});
