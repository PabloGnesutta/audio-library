<template>
  <div
    class="tree-navigation"
    :class="{ 'has-selection': selectedFiles.length }"
  >
    <!-- TREE HEADER -->
    <div class="tree-header">
      <h2>Library</h2>
      <div class="tree-header-actions">
        <button
          type="button"
          class="icon-btn"
          aria-label="Search bookmarks"
          title="Search bookmarks"
          @click="openBookmarkSearch"
        >
          <BookmarkSearchIcon width="24" />
        </button>
        <button
          type="button"
          class="icon-btn"
          aria-label="New folder"
          title="New folder"
          @click="promptAddFolder"
        >
          <FolderPlusIcon width="22" />
        </button>
        <button
          type="button"
          class="icon-btn"
          aria-label="Upload files"
          title="Upload files"
          @click="openFileUpload"
        >
          <UploadIcon width="22" />
        </button>
      </div>
    </div>

    <!-- FILE SEARCH -->
    <FileSearchBox @fileSelected="goToFileSearchResult" />

    <div class="tree-scroll">
      <!-- TAG FILTER -->
      <div v-if="allTags.length" class="tag-filter-row">
        <button
          type="button"
          v-for="tag in allTags"
          :key="tag"
          class="tag-chip"
          :aria-pressed="activeTagFilters.includes(tag)"
          :class="{ active: activeTagFilters.includes(tag) }"
          @click="toggleTagFilter(tag)"
        >
          {{ tag }}
        </button>
      </div>

      <SharedWithMe @openSharedFile="onOpenSharedFile" />

      <!-- FOLDERS -->
      <div class="folders-title">
        <h3>Folders</h3>
        <select
          class="sort-select"
          aria-label="Sort files by"
          title="Sort files by"
          :value="sortOrder"
          @change="setSortOrder($event.target.value)"
        >
          <option
            v-for="option in sortOrderOptions"
            :key="option.value"
            :value="option.value"
          >
            {{ option.label }}
          </option>
        </select>
      </div>
      <div class="folders-container" v-drop-files="{ folder: currentFolder }">
        <div
          class="folder-row-wrapper"
          v-for="(item, treeIndex) in _tree"
          :key="item.folder.id"
          :class="{ desplegada: foldersStatus[treeIndex] === 'DESPLEGADA' }"
        >
          <FolderRow
            :unfolded="foldersStatus[treeIndex] === 'DESPLEGADA'"
            :folder="item.folder"
            :files="item.files"
            :loaded="item.loaded"
            :treeIndex="treeIndex"
            :selected="currentFolder.id === item.folder.id"
            @onFolderClick="toggleFolder(treeIndex)"
            @openFolderShareMenu="openFolderShareMenu"
          />
          <!-- FILES -->
          <div
            class="files-wrapper"
            v-drop-files="{ folder: item.folder }"
            @click="selectFolder(item.folder)"
          >
            <div
              v-for="(file, fileIndex) in item.files"
              v-show="fileMatchesTagFilter(file)"
              :key="file._id"
              draggable="true"
              @dragstart="onFileDragStart($event, item.folder, file)"
            >
              <FileRow
                :file="file"
                :active="activeFile._id === file._id"
                :is-last-seen="item.folder.lastFileSeen == file._id"
                :status="filesStatus[file._id]"
                :selected="isFileSelected(file)"
                @openFile="openFileWithIndexes(treeIndex, fileIndex)"
                @toggleFileSelected="toggleFileSelected(file, $event)"
              />
            </div>
            <p v-if="folderNote(item)" class="folder-note select-none">
              {{ folderNote(item) }}
            </p>
          </div>
        </div>
      </div>
    </div>

    <AddFolder ref="addFolder" />
    <MoveFiles
      ref="moveFiles"
      @movingFile="onMovingFile"
      @moveMultipleFiles="onMoveMultipleFiles"
      @movingFileFinished="onMovingFileFinished"
      @moveMultipleFilesFinished="moveMultipleFilesFinished"
    />
    <TagsModal
      ref="tagsModal"
      @tagsAppliedToMultipleFiles="onTagsAppliedToMultipleFiles"
      @tagsRemovedFromMultipleFiles="onTagsAppliedToMultipleFiles"
    />
    <ShareModal ref="shareModal" @multipleFilesShared="onMultipleFilesShared" />
    <BookmarkSearchModal
      ref="bookmarkSearch"
      @bookmarkSelected="goToBookmarkSearchResult"
    />

    <!-- multiple-file actions -->
    <div
      class="multiple-file-actions"
      :class="{ visible: selectedFiles.length }"
    >
      <button
        type="button"
        class="icon-btn"
        aria-label="Clear selection"
        title="Clear selection"
        @click="selectedFiles = []"
      >
        <CancelIcon width="14" />
      </button>
      <span class="info select-none">{{ selectedFiles.length }} selected</span>
      <button
        type="button"
        class="icon-btn"
        aria-label="Edit tags"
        title="Edit tags"
        @click="openTagsMultipleFilesMenu"
      >
        <TagIcon width="20" />
      </button>
      <button
        type="button"
        class="icon-btn"
        :aria-label="completedActionLabel"
        :title="completedActionLabel"
        @click="toggleMultipleFilesCompleted"
      >
        <UncheckIcon v-if="selectionIsCompleted" width="20" />
        <CheckIcon v-else width="20" />
      </button>
      <button
        type="button"
        class="icon-btn"
        aria-label="Move to folder"
        title="Move to folder"
        @click="openMoveMultipleFilesMenu"
      >
        <FolderIcon width="20" />
      </button>
      <button
        type="button"
        class="icon-btn"
        aria-label="Share"
        title="Share"
        @click="openShareMultipleFilesMenu"
      >
        <ShareIcon width="20" />
      </button>
      <button
        type="button"
        class="icon-btn danger"
        aria-label="Delete"
        title="Delete"
        @click="deleteMultipleFiles"
      >
        <TrashIcon width="20" />
      </button>
    </div>
    <div class="drag-image">
      <div
        v-for="file in selectedFiles"
        :key="file._id"
        class="file-drag-image"
      >
        {{ file.name }}
      </div>
    </div>
  </div>
</template>

<script>
import { mapGetters, mapMutations } from 'vuex';
import ErrorMixin from '@/plugins/error-mixin';
import FileController from '@/controller/file-controller';
import TreeHelper from '@/helpers/TreeHelper';
import { SORT_ORDER_OPTIONS } from '@/helpers/sort-files';

import ModalBox from '@/components/shared/modal/ModalBox';
import UploadIcon from '@/components/shared/svg/UploadIcon';
import FolderSelect from '@/components/shared/inputs/FolderSelect';
import FileRow from '@/components/tree/FileRow';
import FolderRow from '@/components/tree/FolderRow';
import SharedWithMe from '@/components/tree/SharedWithMe';
import FileSearchBox from '@/components/tree/FileSearchBox';
import AddFolder from '@/components/tree/popups/AddFolder';
import MoveFiles from '@/components/tree/popups/MoveFiles';
import TagsModal from '@/components/tree/popups/TagsModal';
import ShareModal from '@/components/tree/popups/ShareModal';
import BookmarkSearchModal from '@/components/bookmarks/BookmarkSearchModal';
import BookmarkSearchIcon from '@/components/shared/svg/BookmarkSearchIcon';
import CancelIcon from '@/components/shared/svg/CancelIcon';
import FolderIcon from '@/components/shared/svg/FolderIcon';
import FolderPlusIcon from '@/components/shared/svg/FolderPlusIcon';
import TrashIcon from '@/components/shared/svg/TrashIcon';
import TagIcon from '@/components/shared/svg/TagIcon';
import CheckIcon from '@/components/shared/svg/CheckIcon';
import UncheckIcon from '@/components/shared/svg/UncheckIcon';
import ShareIcon from '@/components/shared/svg/ShareIcon';

export default {
  name: 'TreeNavigation',
  mixins: [ErrorMixin],
  components: {
    ModalBox,
    UploadIcon,
    FileRow,
    FolderRow,
    SharedWithMe,
    FileSearchBox,
    FolderSelect,
    AddFolder,
    MoveFiles,
    TagsModal,
    ShareModal,
    BookmarkSearchModal,
    BookmarkSearchIcon,
    CancelIcon,
    FolderIcon,
    FolderPlusIcon,
    TrashIcon,
    TagIcon,
    CheckIcon,
    UncheckIcon,
    ShareIcon,
  },
  data() {
    return {
      foldersStatus: [],
      activeFile: {},
      selectedFiles: [],
      filesStatus: {},
      activeTagFilters: [],
      sortOrderOptions: SORT_ORDER_OPTIONS,
    };
  },

  props: ['lastFileSeen', 'lastFolderSeen'],

  computed: {
    ...mapGetters({
      _tree: 'tree/arbol',
      currentFolder: 'tree/currentFolder',
      allTags: 'tree/allTags',
      sortOrder: 'tree/sortOrder',
    }),

    selectionIsCompleted() {
      return this.selectedFiles.every((file) => file.completed);
    },
    completedActionLabel() {
      return this.selectionIsCompleted
        ? 'Mark as not completed'
        : 'Mark as completed';
    },
  },

  watch: {
    // A tag no file has anymore loses its chip, so it couldn't be toggled off
    allTags(tags) {
      this.activeTagFilters = this.activeTagFilters.filter((tag) =>
        tags.includes(tag)
      );
    },
  },

  mounted() {
    this.initialize(true);
    this.loadAllFolderFiles();
  },

  methods: {
    ...mapMutations({
      refreshTree: 'tree/refreshTree',
      setCurrentFolder: 'tree/setCurrentFolder',
      updateFolderInTree: 'tree/updateFolderInTree',
      removeFileFromTree: 'tree/removeFileFromTree',
      removeFolderFromTree: 'tree/removeFolderFromTree',
      setFilesTargetFolder: 'fileUpload/setFilesTargetFolder',
      setFilesToUpload: 'fileUpload/setFilesToUpload',
      setFolderFiles: 'tree/setFolderFiles',
      setSortOrder: 'tree/setSortOrder',
    }),

    onFileDragStart(e, originFolder, file) {
      if (this.selectedFiles.length) {
        const dragImage = document.querySelector('.drag-image');
        e.dataTransfer.setDragImage(dragImage, 10, 10);
        e.dataTransfer.setData(
          'text/plain',
          JSON.stringify({ files: this.selectedFiles })
        );
      } else {
        e.dataTransfer.setData(
          'text/plain',
          JSON.stringify({ originFolder, files: [file] })
        );
      }
    },

    async initialize(initPlaybackAfterParse) {
      if (initPlaybackAfterParse && this.lastFileSeen) {
        await this.openLastFileSeen(this.lastFileSeen, this.lastFolderSeen);
      }
      this.$emit('initialized');
    },

    selectFolder(folder) {
      this.setCurrentFolder(folder);
    },

    async loadFolderFiles(treeIndex) {
      const item = this._tree[treeIndex];
      if (!item || item.loaded) return;
      try {
        const { data } = await FileController.getFilesForFolder(item.folder.id);
        this.setFolderFiles({ treeIndex, files: data.files });
      } catch (_err) {
        this.toastError(_err);
      }
    },

    // Folder files normally load lazily on expand -- fetch every folder's
    // files up front too so the completion badge and "recently played"
    // row have data before the user opens anything.
    loadAllFolderFiles() {
      this._tree.forEach((_item, treeIndex) => this.loadFolderFiles(treeIndex));
    },

    async toggleFolder(i) {
      this.selectFolder(this._tree[i].folder);
      const nuevoEstado =
        this.foldersStatus[i] === 'DESPLEGADA' ? 'PLEGADA' : 'DESPLEGADA';
      this.foldersStatus[i] = nuevoEstado;
      if (nuevoEstado === 'DESPLEGADA') {
        await this.loadFolderFiles(i);
      }
    },

    promptAddFolder() {
      this.$refs.addFolder.prompt();
    },

    openBookmarkSearch() {
      this.$refs.bookmarkSearch.open();
    },

    async goToBookmarkSearchResult(result) {
      const treeIndex = TreeHelper.treeIndexByFolderId(result.folderId);
      if (treeIndex === -1) return;

      await this.loadFolderFiles(treeIndex);

      const { fileIndex } = TreeHelper.indexesByFileId(result.fileId);
      if (fileIndex === -1) return;

      this.openFileWithIndexes(treeIndex, fileIndex, { seekTime: result.time });
      if (this.foldersStatus[treeIndex] !== 'DESPLEGADA') {
        this.toggleFolder(treeIndex);
      }
    },

    async goToFileSearchResult(result) {
      const treeIndex = TreeHelper.treeIndexByFolderId(result.folderId);
      if (treeIndex === -1) return;

      await this.loadFolderFiles(treeIndex);

      const { fileIndex } = TreeHelper.indexesByFileId(result._id);
      if (fileIndex === -1) return;

      this.openFileWithIndexes(treeIndex, fileIndex);
      if (this.foldersStatus[treeIndex] !== 'DESPLEGADA') {
        this.toggleFolder(treeIndex);
      }
    },

    openFolderShareMenu(folder) {
      this.$refs.shareModal.promptShareFolder(folder);
    },

    onOpenSharedFile(file) {
      this.setActiveFile({});
      this.$emit('sharedFileSelected', file);
    },

    toggleTagFilter(tag) {
      const index = this.activeTagFilters.indexOf(tag);
      if (index === -1) {
        this.activeTagFilters.push(tag);
      } else {
        this.activeTagFilters.splice(index, 1);
      }
    },

    fileMatchesTagFilter(file) {
      if (!this.activeTagFilters.length) return true;
      return (file.tags || []).some((tag) =>
        this.activeTagFilters.includes(tag)
      );
    },

    // Why an open folder shows no files
    folderNote({ files, loaded }) {
      if (!loaded) return 'Loading...';
      if (!files.length) return 'No files in this folder yet';
      if (!files.some(this.fileMatchesTagFilter)) return 'No files with these tags';
      return null;
    },

    onMovingFile(file) {
      this.filesStatus[file._id] = 'moving';
    },
    onMovingFileFinished(file) {
      this.filesStatus[file._id] = 'undefined';
    },

    openMoveMultipleFilesMenu() {
      this.$refs.moveFiles.promptMoveMultipleFiles(this.selectedFiles);
    },
    onMoveMultipleFiles() {
      this.selectedFiles.forEach((file) => {
        this.filesStatus[file._id] = 'moving';
      });
    },
    moveMultipleFilesFinished() {
      this.selectedFiles.forEach((file) => {
        this.filesStatus[file._id] = 'undefined';
      });
      this.selectedFiles = [];
    },

    openTagsMultipleFilesMenu() {
      this.$refs.tagsModal.promptEditTagsForMultipleFiles(this.selectedFiles);
    },
    onTagsAppliedToMultipleFiles() {
      this.selectedFiles = [];
    },

    openShareMultipleFilesMenu() {
      this.$refs.shareModal.promptShareMultipleFiles(this.selectedFiles);
    },
    onMultipleFilesShared() {
      this.selectedFiles = [];
    },

    async toggleMultipleFilesCompleted() {
      const completed = !this.selectionIsCompleted;
      const fileIdsList = this.selectedFiles.map((file) => file._id);
      try {
        const { data } = await FileController.updateMultipleFiles(
          fileIdsList,
          'completed',
          completed
        );
        this.refreshTree({ folders: data.folders, files: data.files });
        this.selectedFiles = [];
      } catch (_err) {
        this.toastError(_err);
      }
    },

    async deleteFile(file, promptConfirm = true, unselectFilesAfterDelete) {
      if (promptConfirm) {
        if (!confirm(`Delete ${file.name}?`)) return;
      }
      try {
        this.filesStatus[file._id] = 'deleting';

        const { data } = await FileController.deleteFile(file._id);
        const { treeIndex, fileIndex } = TreeHelper.indexesByFileId(
          data.fileId
        );

        if (treeIndex === -1 || fileIndex === -1) {
          return console.error('File not found in tree');
        }

        this.removeFileFromTree({ treeIndex, fileIndex });
        delete this.filesStatus[file._id];

        if (unselectFilesAfterDelete) {
          const index = this.selectedFiles.findIndex((f) => f._id === file._id);
          this.unselectFile(index);
        }
      } catch (_err) {
        this.toastError(  _err );
      }
    },

    deleteMultipleFiles() {
      const { length } = this.selectedFiles;
      const files = length === 1 ? '1 file' : `${length} files`;
      if (!confirm(`Delete ${files}?`)) {
        return;
      }
      this.selectedFiles.forEach((file) => {
        this.deleteFile(file, false, true);
      });
    },

    //select file and open containg folder
    async openLastFileSeen(fileId, folderId) {
      const treeIndex = TreeHelper.treeIndexByFolderId(folderId);
      if (treeIndex === -1) return;

      await this.loadFolderFiles(treeIndex);

      const { fileIndex } = TreeHelper.indexesByFileId(fileId);
      if (fileIndex === -1) return;

      this.openFileWithIndexes(treeIndex, fileIndex, { restored: true });
      this.toggleFolder(treeIndex);
    },

    // options: { seekTime, play, restored }, see Home's onFileSelected
    openFileWithIndexes(treeIndex, fileIndex, options) {
      this.setActiveFile(this._tree[treeIndex].files[fileIndex]);
      this.$emit('fileSelected', { treeIndex, fileIndex, ...options });
    },

    setActiveFile(file) {
      this.activeFile = file;
    },

    toggleFileSelected(file, selected) {
      if (selected) {
        this.selectedFiles.push(file);
      } else {
        const index = this.selectedFiles.findIndex((f) => f._id === file._id);
        this.selectedFiles.splice(index, 1);
      }
    },

    isFileSelected(file) {
      return this.selectedFiles.some((f) => f._id === file._id);
    },

    unselectFile(index) {
      this.selectedFiles.splice(index, 1);
    },

    openFileUpload() {
      this.setFilesToUpload([]);
      this.setFilesTargetFolder(this.currentFolder);
    },
  },
};
</script>

<style lang="scss" scoped>
.tree-navigation {
  position: relative;
  display: flex;
  flex-direction: column;
  height: 100%;
  overflow: hidden;
}

.tree-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-shrink: 0;
  gap: var(--space-2);
  height: 60px;
  padding: 0 var(--space-1) 0 var(--space-3);
  h2 {
    font-size: var(--text-lg);
    font-weight: 600;
    letter-spacing: -0.01em;
  }
  .tree-header-actions {
    display: flex;
    flex-shrink: 0;
  }
}

// Everything under the search box scrolls together
.tree-scroll {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-height: 0;
  overflow-y: auto;
  scrollbar-width: thin;
  scrollbar-color: var(--surface-3) transparent;
}

.has-selection .tree-scroll {
  padding-bottom: 72px;
}

.tag-filter-row {
  display: flex;
  flex-shrink: 0;
  gap: var(--space-2);
  padding: var(--space-1) var(--space-3) var(--space-2);
  overflow-x: auto;
  scrollbar-width: none;
  .tag-chip {
    flex-shrink: 0;
    min-height: 36px;
    padding: 0 0.875rem;
    font-size: var(--text-sm);
    background: var(--surface-2);
    border: 1px solid var(--border);
    cursor: pointer;
    &.active {
      font-weight: 600;
      color: var(--on-accent);
      background: var(--accent);
      border-color: var(--accent);
    }
  }
}

.folders-title {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 var(--space-3);
  min-height: var(--tap);
  h3 {
    font-size: var(--text-sm);
    font-weight: 600;
    color: var(--text-muted);
  }
}

.sort-select {
  min-height: 36px;
  padding: 0 var(--space-2);
  // iOS zooms in on fields with a smaller font
  font-size: var(--text-base);
  color: var(--text);
  background: var(--surface-2);
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  cursor: pointer;
}

.folders-container {
  // Files can be dropped on the empty space under the last folder too
  flex: 1 0 auto;
  padding-bottom: var(--space-5);
  &.dragging-over {
    outline: 2px dashed var(--accent);
    outline-offset: -2px;
  }
}

.files-wrapper {
  border: 1px dashed transparent;
  transition: background-color 200ms ease-out;
  &.dragging-over {
    border-color: var(--accent);
    background: var(--accent-soft);
  }
}

.folder-note {
  padding: var(--space-3) var(--space-3) var(--space-3) 52px;
  font-size: var(--text-sm);
  color: var(--text-muted);
}

.folder-row-wrapper:not(.desplegada) .files-wrapper {
  display: none;
}

.drag-image {
  position: absolute;
  z-index: -999;
  color: var(--on-accent);
  background: var(--accent);
  .file-drag-image {
    padding: 0.75rem;
  }
}

.multiple-file-actions {
  position: absolute;
  left: var(--space-2);
  right: var(--space-2);
  bottom: var(--space-2);
  display: flex;
  align-items: center;
  padding: var(--space-1);
  background: var(--surface-3);
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-md);
  box-shadow: var(--shadow-md);
  visibility: hidden;
  transform: translateY(calc(100% + var(--space-3)));
  transition: transform 200ms ease-out, visibility 200ms;
  &.visible {
    visibility: visible;
    transform: none;
  }
  .info {
    flex: 1;
    min-width: 0;
    font-size: var(--text-sm);
    font-weight: 600;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .icon-btn {
    color: var(--text);
    &:hover {
      background: var(--surface-1);
    }
    &.danger {
      color: var(--danger);
    }
  }
}

@media (max-width: 400px) {
  .multiple-file-actions .icon-btn {
    width: 40px;
  }
}

@media (min-width: 700px) {
  .sort-select {
    font-size: var(--text-sm);
  }
}
</style>
