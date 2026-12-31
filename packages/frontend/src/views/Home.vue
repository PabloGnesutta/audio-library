<template>
  <div class="home relative">
    <div class="home-inner" v-if="user.loaded">
      <div class="sidebar-and-main-wraper">
        <SidebarAndMain ref="sidebarAndMain">
          <template v-slot:sidebar class="sidebar-slot">
            <TreeNavigation
              ref="treeNavigation"
              :lastFileSeen="user.lastFileSeen"
              :lastFolderSeen="user.lastFolderSeen"
              @fileSelected="onFileSelected"
              @sharedFileSelected="onSharedFileSelected"
              @ocultarSidebar="hideSidebar"
            />
          </template>
          <template
            class="main-wrapper"
            v-slot:main
            v-drop-files="{ folder: currentFolder }"
          >
            <div v-if="recentFiles.length" class="recently-played-wraper m-auto">
              <h4 class="recently-played-title">Continue listening</h4>
              <div class="recently-played-list flex">
                <div
                  v-for="entry in recentFiles"
                  :key="entry.file._id"
                  class="recently-played-item pointer"
                  :class="{ completed: entry.file.completed }"
                  @click="openRecentFile(entry)"
                >
                  <span class="name">{{ entry.file.name }}</span>
                </div>
              </div>
            </div>

            <!-- <div v-if="!loading" class="audio-player-wraper m-auto"> -->
            <div v-if="currentFile" class="audio-player-wraper m-auto">
              <p class="reproduciendo text-center mb-2">
                Reproduciendo:
                <span class="color-2">{{ currentFile.name }} </span>
              </p>

              <AudioPlayer
                ref="audioPlayer"
                :audio-url="audioUrl"
                :file-type="currentFile.type"
                :file-name="currentFile.name"
                :start-at="currentFile.metaData.currentTime"
                :bookmarks="bookmarks"
                @updateCurrentTime="updateCurrentTime"
                @fileCompleted="onFileCompleted"
                @verAnterior="selectPrevious"
                @verSiguiente="selectNext"
              />
            </div>
            <div class="bookmarks-wrapper">
              <BookmarkNavigation
                v-if="bookmarks"
                :bookmarks="bookmarks"
                :current-file="currentFile"
                @bookmarkAdded="onBookmarkAdded"
                @bookmarkDeleted="onBookmarkDeleted"
                @bookmarkUpdated="onBookmarkUpdated"
              />
            </div>

            <!-- Files Drag Zone -->
            <div class="dropzone-wrapper flex items-center justify-center">
              <div class="dropzone flex items-center justify-center">
                Drop 'em files!
              </div>
            </div>
          </template>
        </SidebarAndMain>
      </div>
    </div>

    <FileUpload v-if="filesToUpload" />
  </div>
</template>

<script>
import { mapGetters, mapMutations } from 'vuex';
import ErrorMixin from '@/plugins/error-mixin';
import FileController from '@/controller/file-controller';
import BookmarkController from '@/controller/bookmark-controller';
import TreeHelper from '@/helpers/TreeHelper';
import SidebarAndMain from '@/layouts/SidebarAndMain';
import TreeNavigation from '@/components/tree/TreeNavigation.vue';
import AudioPlayer from '@/components/audio-player/AudioPlayer.vue';
import BookmarkNavigation from '@/components/bookmarks/BookmarkNavigation';
import FileUpload from '@/components/shared/inputs/FileUpload';
import { getPlayOnSelectEnabled } from '@/helpers/preferences';

export default {
  name: 'Home',
  mixins: [ErrorMixin],
  components: {
    SidebarAndMain,
    TreeNavigation,
    AudioPlayer,
    BookmarkNavigation,
    FileUpload,
  },

  data() {
    return {
      loading: true,
      currentFile: null,
      currentTreeIndex: null,
      currentFileIndex: null,
      filesAudioUrlCache: {},
      fileBookmarksCache: [],
      bookmarks: null,
      audioUrl: '',
      autoplayNextFile: false,
      currentFileIsShared: false,
      loadedFile: null,
      loadedFileIsShared: false,
    };
  },

  computed: {
    ...mapGetters({
      user: 'auth/user',
      arbol: 'tree/arbol',
      currentFolder: 'tree/currentFolder',
      filesToUpload: 'fileUpload/filesToUpload',
    }),

    recentFiles() {
      const entries = [];
      this.arbol.forEach((item, treeIndex) => {
        item.files.forEach((file, fileIndex) => {
          if (file.lastInteraction) entries.push({ file, treeIndex, fileIndex });
        });
      });
      entries.sort(
        (a, b) => new Date(b.file.lastInteraction) - new Date(a.file.lastInteraction)
      );
      return entries.slice(0, 8);
    },
  },

  mounted() {
    console.log(this.user);
    console.log(this.arbol);
    console.log(this.currentFile);
  },

  methods: {
    ...mapMutations({
      updateFileCurrentTimeInTree: 'tree/updateFileCurrentTimeInTree',
    }),

    onBookmarkAdded(bookmark) {
      this.fileBookmarksCache[this.currentFile._id].push(bookmark);
      this.sortAndSetBookmarks();
    },

    onBookmarkDeleted(index) {
      this.fileBookmarksCache[this.currentFile._id].splice(index, 1);
      this.sortAndSetBookmarks();
    },

    onBookmarkUpdated({ index, data }) {
      this.fileBookmarksCache[this.currentFile._id][index] = data.bookmark;
      this.bookmarks = this.fileBookmarksCache[this.currentFile._id];
      this.$refs.audioPlayer.refreshBookmarks();
    },

    sortAndSetBookmarks() {
      this.fileBookmarksCache[this.currentFile._id].sort(function (a, b) {
        if (a.time < b.time) return -1;
        if (a.time > b.time) return 1;
        return 0;
      });
      this.bookmarks = this.fileBookmarksCache[this.currentFile._id];
      this.$refs.audioPlayer.refreshBookmarks();
    },

    // Saves the position of the file whose audio is loaded, which isn't
    // currentFile while a newly selected file's url is still being fetched.
    // `silent`: periodic saves, a failed one is made up for by the next.
    async updateCurrentTime({ currentTime, refreshCache, silent }) {
      if (currentTime > 0 && this.loadedFile && !this.loadedFileIsShared) {
        const { _id } = this.loadedFile;
        try {
          await FileController.updateMetadata(_id, 'currentTime', currentTime);
          const { treeIndex, fileIndex } = TreeHelper.indexesByFileId(_id);
          if (fileIndex !== -1) {
            this.updateFileCurrentTimeInTree({ currentTime, treeIndex, fileIndex });
          }
        } catch (_err) {
          if (!silent) this.toastError(_err);
        }
      }
      if (refreshCache) {
        delete this.filesAudioUrlCache[this.currentFile._id];
        this.getFileUrl(this.currentFile);
      }
    },

    async onFileCompleted() {
      if (this.currentFileIsShared) return;
      try {
        await FileController.updateFile(this.currentFile._id, 'completed', true);
        this.currentFile.completed = true;
      } catch (_err) {
        this.toastError(_err);
      }
    },

    // todo: check race condition with file ulr and bookmarks
    async getFileBookmakrs(file) {
      const bookmarksCache = this.fileBookmarksCache[file._id];
      if (bookmarksCache) {
        this.bookmarks = bookmarksCache;
        return;
      }
      try {
        const { data } = await BookmarkController.getForFile(file._id);
        const { bookmarks } = data;
        this.bookmarks = bookmarks;
        this.fileBookmarksCache[file._id] = bookmarks;
      } catch (_err) {
        this.toastError(_err);
      }
    },

    async getFileUrl(file, autoplay = false) {
      const isShared = this.currentFileIsShared;
      const audioUrlCache = this.filesAudioUrlCache[file._id];
      if (audioUrlCache) {
        this.audioUrl = audioUrlCache;
        this.$nextTick(() => {
          this.loadedFile = file;
          this.loadedFileIsShared = isShared;
          this.$refs.audioPlayer.init(autoplay);
        });
        return;
      }
      try {
        const { data } = await FileController.getUrl(file._id, file.folderId);
        const { url } = data;
        this.audioUrl = url;
        this.filesAudioUrlCache[file._id] = url;
        this.$nextTick(() => {
          this.loadedFile = file;
          this.loadedFileIsShared = isShared;
          this.$refs.audioPlayer.init(autoplay);
        });
      } catch (_err) {
        this.toastError(_err);
      }
    },

    getFileUrlAndBookmarks(file, autoplay = false) {
      this.getFileUrl(file, autoplay);
      this.getFileBookmakrs(file);
    },

    onFileSelected({ treeIndex, fileIndex, seekTime }) {
      this.currentFile = this.arbol[treeIndex].files[fileIndex];
      this.currentTreeIndex = treeIndex;
      this.currentFileIndex = fileIndex;
      this.currentFileIsShared = false;
      this.arbol[treeIndex].folder.lastFileSeen = this.currentFile._id;

      if (typeof seekTime === 'number') {
        this.updateFileCurrentTimeInTree({
          currentTime: seekTime,
          treeIndex,
          fileIndex,
        });
      }

      const playOnSelect = getPlayOnSelectEnabled();
      const autoplay = this.autoplayNextFile || playOnSelect;
      this.autoplayNextFile = false;
      if (playOnSelect) this.$refs.sidebarAndMain.closeSidebar();

      this.getFileUrlAndBookmarks(this.currentFile, autoplay);
    },

    onSharedFileSelected(file) {
      // folderId is only meaningful within the owner's own folder ids -- null
      // it out so the backend's markLastFileSeen bookkeeping (keyed off the
      // *viewer's* folders) doesn't accidentally match one of their own.
      this.currentFile = { ...file, folderId: null };
      this.currentTreeIndex = null;
      this.currentFileIndex = null;
      this.currentFileIsShared = true;

      const playOnSelect = getPlayOnSelectEnabled();
      if (playOnSelect) this.$refs.sidebarAndMain.closeSidebar();

      this.getFileUrlAndBookmarks(this.currentFile, playOnSelect);
    },

    // The playing file's position changes when its folder is re-sorted or
    // gets files added, moved or deleted. If the file itself is gone from the
    // tree, its last known position is kept.
    syncCurrentIndexes() {
      const { treeIndex, fileIndex } = TreeHelper.indexesByFileId(
        this.currentFile._id
      );
      if (fileIndex === -1) return;
      this.currentTreeIndex = treeIndex;
      this.currentFileIndex = fileIndex;
    },

    // Shared files aren't in the tree, so they have no previous or next.
    selectPrevious() {
      if (this.currentFileIsShared) return;
      this.syncCurrentIndexes();
      const index = this.currentFileIndex - 1;
      if (index >= 0) {
        this.$refs.treeNavigation.openFileWithIndexes(
          this.currentTreeIndex,
          index
        );
      } else {
        console.log('first file on folder');
      }
    },

    selectNext(auto = false) {
      if (this.currentFileIsShared) return;
      this.syncCurrentIndexes();
      const index = this.currentFileIndex + 1;
      if (index < this.arbol[this.currentTreeIndex].files.length) {
        this.autoplayNextFile = auto;
        this.$refs.treeNavigation.openFileWithIndexes(
          this.currentTreeIndex,
          index
        );
      } else {
        console.log('last file on folder');
      }
    },

    hideSidebar() {
      this.$refs.sidebarAndMain.toggleSidebar();
    },

    openRecentFile({ treeIndex, fileIndex }) {
      this.$refs.treeNavigation.openFileWithIndexes(treeIndex, fileIndex);
    },
  },
};
</script>

<style scoped lang="scss">
.sidebar-slot {
  height: 100%;
}

.main-wrapper {
  min-height: calc(100vh - var(--header-height));
  min-height: calc(100dvh - var(--header-height));
  &.dragging-over .dropzone-wrapper {
    visibility: visible;
    opacity: 1;
  }
}

.audio-player-wraper {
  padding-top: 4rem;
  max-width: 600px;
}

.recently-played-wraper {
  padding-top: 4rem;
  max-width: 600px;

  .recently-played-title {
    margin: 0 0 0.75rem;
    font-size: 1rem;
    color: #a8a8a8;
  }

  .recently-played-list {
    gap: 0.75rem;
    overflow-x: auto;
    padding-bottom: 0.5rem;
  }

  .recently-played-item {
    flex-shrink: 0;
    max-width: 220px;
    padding: 0.6rem 1rem;
    border-radius: 8px;
    background-color: #222;
    white-space: nowrap;

    .name {
      display: block;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    &:hover {
      background-color: #333;
      color: var(--color-2);
    }

    &.completed {
      opacity: 0.6;
    }
  }
}

.bookmarks-wrapper {
  margin: auto;
  padding-top: 4rem;
  max-width: 600px;
}

.dropzone-wrapper {
  position: absolute;
  pointer-events: none;
  user-select: none;
  top: 0;
  left: 0;
  width: 100%;
  height: calc(100vh - var(--header-height));
  height: calc(100dvh - var(--header-height));
  background: rgba(0, 0, 0, 1);
  z-index: 15;
  visibility: hidden;
  opacity: 0;
  transition: opacity 200ms ease-out;
  .dropzone {
    width: 100%;
    height: calc(90vh - var(--header-height));
    height: calc(90dvh - var(--header-height));
    border: 3px dashed #8af2e2;
    pointer-events: none;
    font-size: 2rem;
  }
}
</style>
