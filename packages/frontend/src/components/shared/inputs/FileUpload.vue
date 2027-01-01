<template>
  <div class="file-upload loading-box" :class="{ minimized }">
    <div v-if="!minimized" class="backdrop" @click.self="closeModal"></div>
    <div class="content">
      <div class="top-bar">
        <h3>Upload files</h3>
        <div class="actions flex items-center">
          <div class="icon-btn" role="button" aria-label="Minimize" @click="toggleMinimize">&minus;</div>
          <div class="icon-btn" role="button" aria-label="Close" @click="closeModal">&times;</div>
        </div>
      </div>

      <FolderSelect
        v-model="selectedFolder"
        label="Upload to"
        class="folder-select-component"
      />

      <form class="form of-hidden">
        <!-- Files Drag Zone -->
        <div
          class="drop-zone flex flex-col h-auto justify-center items-center"
          @dragover="dragover"
          @dragleave="dragleave"
          @drop="drop"
        >
          <input
            class="file-input"
            multiple
            ref="file"
            type="file"
            accept="audio/*"
            :disabled="uploading"
            :class="{ disabled: uploading }"
            @change="onChange"
          />

          <label
            for="file"
            class="relative pointer font-normal"
            :class="{ disabled: uploading }"
          >
            <p>Drop audio files here, or tap to choose</p>
          </label>
        </div>

        <div class="files-list relative w-full">
          <div
            v-for="item in items"
            :key="item.id"
            class="file-row flex items-center justify-between w-full"
            :class="`status-${item.status}`"
          >
            <span class="file-name">
              {{ item.file.name }}
              <span v-if="item.error" class="file-error">{{ item.error }}</span>
            </span>
            <span v-if="isActive(item)" class="flex items-center">
              <span v-if="item.status === 'uploading'"
                >Uploading {{ item.progress }}% &nbsp;
              </span>
              <span v-else>Processing &nbsp; </span>
              <Spinner radius="20" />
            </span>
            <span v-else-if="item.status === 'uploaded'">Uploaded</span>
            <span
              v-else
              class="remove-file-icon"
              title="Remove from the list"
              @click="removeFile(item)"
              >&times;</span
            >
          </div>
        </div>

        <div v-if="rejectedFiles.length" class="rejected-files">
          <div>These files can't be uploaded:</div>
          <ul>
            <li v-for="(rejected, i) in rejectedFiles" :key="i">
              {{ rejected.name }}: {{ rejected.reason }}
            </li>
          </ul>
        </div>

        <button
          class="btn btn-primary"
          :disabled="noFileSelected || uploading"
          @click.prevent="uploadFiles"
        >
          {{ uploadButtonText }}
        </button>
      </form>
      <div v-if="minimized" class="minimized-overlay" @click="toggleMinimize">
        <div v-if="uploading">Uploading files {{ totalProgressPercent }}%</div>
        <div
          v-else-if="items.length"
          class="flex items-center justify-between w-full"
        >
          <span v-if="failedItems.length" class="failed-count">
            Failed uploads: {{ failedItems.length }}
          </span>
          <span v-else> Selected files: {{ pendingItems.length }} </span>
          <span class="close-icon-minimized" @click.stop="closeModal">&times;</span>
        </div>
        <div v-else class="w-full text-center">Uploads</div>
      </div>
    </div>
  </div>
</template>

<script>
import { mapGetters, mapMutations } from 'vuex';
import ErrorMixin from '@/plugins/error-mixin';
import FileController from '@/controller/file-controller';
import FolderSelect from '@/components/shared/inputs/FolderSelect';
import { readAudioDuration } from '@/helpers/audio-duration';

const gb = 1_073_741_824;
const maxFileSize = 1.5 * gb; // keep in sync with backend's config.maxFileSize
const validMimetypes = ['mp3', 'wav', 'mpeg'];
const maxFilesPerUpload = 100; // keep in sync with backend's config.maxFilesPerUpload

let nextItemId = 0;

export default {
  name: 'FileUpload',
  mixins: [ErrorMixin],
  components: { FolderSelect },

  computed: {
    ...mapGetters({
      tree: 'tree/arbol',
      filesTargetFolder: 'fileUpload/filesTargetFolder',
      filesToUpload: 'fileUpload/filesToUpload',
    }),

    // What the next click on the upload button sends: new and failed files
    pendingItems() {
      return this.items.filter((item) =>
        ['selected', 'error'].includes(item.status)
      );
    },

    failedItems() {
      return this.items.filter((item) => item.status === 'error');
    },

    noFileSelected() {
      return this.pendingItems.length === 0;
    },

    uploadButtonText() {
      if (this.uploading) return 'Uploading...';
      if (this.noFileSelected) return 'No files selected';
      const onlyRetries = this.failedItems.length === this.pendingItems.length;
      return onlyRetries ? 'Retry failed files' : 'Upload files';
    },

    totalProgressPercent() {
      const batch = this.items.filter((item) => this.batchIds.includes(item.id));
      if (!batch.length) return 0;
      const sum = batch.reduce((total, item) => total + item.progress, 0);
      return Math.floor(sum / batch.length);
    },
  },

  data() {
    return {
      // { id, file, status, progress, error, storageKey }
      // status: selected -> uploading -> processing -> uploaded | error
      items: [],
      rejectedFiles: [],
      batchIds: [],
      selectedFolder: null,
      uploading: false,
      minimized: false,
    };
  },

  mounted() {
    this.validateAndAppend(this.filesToUpload);
    // With no target, keep the default that FolderSelect picked when it mounted
    if (this.filesTargetFolder) {
      this.selectedFolder = this.filesTargetFolder;
    }
  },

  watch: {
    uploading(uploading) {
      const action = uploading ? 'addEventListener' : 'removeEventListener';
      window[action]('beforeunload', this.warnBeforeLeaving);
    },
  },

  beforeUnmount() {
    window.removeEventListener('beforeunload', this.warnBeforeLeaving);
  },

  methods: {
    // The browser asks for confirmation, with its own text
    warnBeforeLeaving(event) {
      event.preventDefault();
      event.returnValue = true;
    },

    ...mapMutations({
      addFileToTree: 'tree/addFileToTree',
      setFilesToUpload: 'fileUpload/setFilesToUpload',
      setFilesTargetFolder: 'fileUpload/setFilesTargetFolder',
    }),

    async uploadFiles() {
      if (this.noFileSelected || this.uploading) {
        return;
      }
      const batch = this.pendingItems;
      if (batch.length > maxFilesPerUpload) {
        this.pushToast({
          msg: `You can upload up to ${maxFilesPerUpload} files at once (${batch.length} selected)`,
          success: false,
        });
        return;
      }
      const folderId = this.selectedFolder.id;
      this.uploading = true;

      try {
        // One batched call for every file's signed URL, instead of one
        // request per file before any of them can start uploading. Files
        // already in storage (only the confirmation failed) don't need one.
        const toStore = batch.filter((item) => !item.storageKey);
        const uploads = new Map();
        if (toStore.length) {
          const { data } = await FileController.getUploadUrls(
            toStore.map((item) => item.file)
          );
          toStore.forEach((item, i) => uploads.set(item.id, data.urls[i]));
        }

        this.batchIds = batch.map((item) => item.id);
        batch.forEach((item) => {
          item.status = 'uploading';
          item.progress = 0;
          item.error = null;
        });
        this.minimized = true;

        await Promise.all(
          batch.map((item) =>
            this.uploadItem(item, folderId, uploads.get(item.id))
          )
        );
      } catch (_err) {
        this.toastError(_err);
        return;
      } finally {
        this.uploading = false;
      }

      this.onBatchFinished(batch);
    },

    // Never rejects: a failure is kept in the item, so it can be retried.
    async uploadItem(item, folderId, upload) {
      let savedFile;
      try {
        const duration = await readAudioDuration(item.file);

        if (!item.storageKey) {
          await FileController.uploadToStorage(item.file, upload.url, (e) =>
            this.onProgress(item, e)
          );
          item.storageKey = upload.key;
        }

        item.progress = 100;
        item.status = 'processing';
        const { data } = await FileController.confirmUpload(item.file, {
          key: item.storageKey,
          folderId,
          duration,
        });
        savedFile = data.file;
      } catch (_err) {
        console.warn(`Upload of ${item.file.name} failed`, _err);
        item.status = 'error';
        item.error = this.uploadErrorMessage(item, _err);
        return;
      }

      item.status = 'uploaded';
      // Looked up now: folders may have changed while the file was uploading
      const treeIndex = this.tree.findIndex(({ folder }) => folder.id == folderId);
      if (treeIndex >= 0) {
        this.addFileToTree({ treeIndex, file: savedFile });
      }
    },

    uploadErrorMessage(item, error) {
      if (!error.response) {
        return 'Connection failed';
      }
      // Storage answers with XML, only our own API's messages are readable
      const { data, status } = error.response;
      return item.storageKey && typeof data === 'string' && data
        ? data
        : `Upload failed (${status})`;
    },

    onProgress(item, { loaded, total }) {
      if (!total) return;
      item.progress = Math.round((loaded * 100) / total);
      if (item.progress >= 100) {
        item.status = 'processing';
      }
    },

    onBatchFinished(batch) {
      const failed = batch.filter((item) => item.status === 'error').length;
      if (failed) {
        this.pushToast({
          msg: `${failed} of ${batch.length} files failed to upload`,
          success: false,
        });
      }
      // Stay open for failed files and for the ones added during the upload
      if (this.noFileSelected) {
        this.closeModal();
      }
    },

    isActive(item) {
      return ['uploading', 'processing'].includes(item.status);
    },

    removeFile(item) {
      this.items = this.items.filter(({ id }) => id !== item.id);
    },

    dragover(event) {
      event.preventDefault();
      event.currentTarget.classList.add('bg-active');
    },

    dragleave(event) {
      event.currentTarget.classList.remove('bg-active');
    },

    drop(event) {
      event.preventDefault();
      this.validateAndAppend(event.dataTransfer.files);
      event.currentTarget.classList.remove('bg-active');
    },

    onChange(e) {
      if (this.uploading) {
        return;
      }
      this.validateAndAppend(e.target.files);
      // Otherwise picking a removed file again doesn't fire a change event
      e.target.value = '';
    },

    validateAndAppend(files) {
      this.rejectedFiles = [];
      for (const file of files) {
        const reason = this.rejectionReason(file);
        if (reason) {
          this.rejectedFiles.push({ name: file.name, reason });
          continue;
        }
        this.items.push({
          id: ++nextItemId,
          file,
          status: 'selected',
          progress: 0,
          error: null,
          storageKey: null,
        });
      }
    },

    rejectionReason(file) {
      const [type, subtype] = file.type.split('/');
      if (type !== 'audio') {
        return 'not an audio file';
      }
      if (!validMimetypes.includes(subtype)) {
        return `${subtype} files are not supported`;
      }
      if (file.size > maxFileSize) {
        return `larger than ${maxFileSize / gb} GB`;
      }
      return null;
    },

    toggleMinimize() {
      this.minimized = !this.minimized;
    },

    closeModal() {
      if (this.uploading) {
        this.minimized = true;
      } else {
        this.setFilesToUpload(null);
        this.setFilesTargetFolder(null);
      }
    },
  },
};
</script>

<style lang="scss" scoped>
// Above the header and the bottom navigation, like the other dialogs
.file-upload {
  position: relative;
  z-index: 100;
  &.minimized {
    z-index: 20;
  }
}

.backdrop {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.65);
}

.content {
  position: fixed;
  right: 50%;
  bottom: 50%;
  width: calc(100% - 2 * var(--space-3));
  max-width: 560px;
  padding: var(--space-3) var(--space-4) var(--space-4);
  transform: translate(50%, 50%);
  background: var(--surface-2);
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-lg);
}

.top-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: var(--space-3);
  h3 {
    font-size: var(--text-lg);
    font-weight: 600;
  }
  .actions {
    margin-right: calc(-1 * var(--space-2));
    font-size: var(--text-xl);
  }
}

.minimized .content {
  right: var(--space-2);
  bottom: calc(
    var(--bottom-nav-height) + var(--mini-player-height) + var(--space-2)
  );
  width: 220px;
  height: 48px;
  padding: 0;
  overflow: hidden;
  transform: none;
  border-radius: var(--radius-md);
}

.minimized-overlay {
  position: absolute;
  inset: 0;
  z-index: 100;
  display: flex;
  align-items: center;
  padding: 0 var(--space-3);
  font-size: var(--text-sm);
  font-weight: 500;
  background: var(--surface-3);
  cursor: pointer;
  .failed-count {
    color: var(--danger);
  }
  .close-icon-minimized {
    padding: var(--space-2);
    margin-right: calc(-1 * var(--space-2));
    font-size: var(--text-xl);
    line-height: 1;
  }
}

.folder-select-component {
  margin-bottom: var(--space-3);
}

.drop-zone {
  position: relative;
  padding: var(--space-5) var(--space-3);
  text-align: center;
  color: var(--text-muted);
  border: 2px dashed var(--border-strong);
  border-radius: var(--radius-md);
  transition: background-color 200ms ease-out, border-color 200ms ease-out;
  &:hover,
  &.bg-active {
    border-color: var(--accent);
    background: var(--accent-soft);
  }
  .file-input {
    position: absolute;
    inset: 0;
    z-index: 10;
    width: 100%;
    height: 100%;
    opacity: 0;
    &:not(:disabled) {
      cursor: pointer;
    }
  }
}

// FILES LIST

.files-list {
  margin-top: var(--space-2);
  max-height: 30vh;
  overflow-y: auto;
  .file-row {
    min-height: var(--tap);
    margin-bottom: var(--space-1);
    padding: var(--space-2) var(--space-3);
    font-size: var(--text-sm);
    background: var(--surface-1);
    border-radius: var(--radius-sm);
    .file-name {
      min-width: 0;
      margin-right: var(--space-2);
      overflow-wrap: anywhere;
    }
    .file-error {
      display: block;
      color: var(--danger);
    }
    .remove-file-icon {
      padding: 0 var(--space-2);
      margin-right: calc(-1 * var(--space-2));
      font-size: var(--text-xl);
      line-height: 1;
      color: var(--text-muted);
      cursor: pointer;
      &:hover {
        color: var(--danger);
      }
    }
    &.status-error {
      background: var(--danger-surface);
    }
    &.status-uploaded {
      color: var(--accent);
    }
  }
}

.rejected-files {
  margin-top: var(--space-2);
  padding-left: var(--space-1);
  max-height: 20vh;
  overflow-y: auto;
  font-size: var(--text-sm);
  color: var(--danger);
  overflow-wrap: anywhere;
  ul {
    padding-left: var(--space-3);
  }
}

.btn {
  margin-top: var(--space-3);
}
</style>
