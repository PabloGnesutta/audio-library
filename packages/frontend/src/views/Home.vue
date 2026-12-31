<template>
  <div class="home">
    <SidebarAndMain v-if="user.loaded" ref="sidebarAndMain">
      <template v-slot:sidebar>
        <TreeNavigation
          ref="treeNavigation"
          :lastFileSeen="user.lastFileSeen"
          :lastFolderSeen="user.lastFolderSeen"
          @fileSelected="onFileSelected"
          @sharedFileSelected="onSharedFileSelected"
          @initialized="libraryInitialized = true"
        />
      </template>
      <template v-slot:main>
        <section v-if="recentFiles.length" class="recently-played">
          <h2 class="recently-played-title">Continue listening</h2>
          <div class="recently-played-list">
            <button
              v-for="entry in recentFiles"
              :key="entry.file._id"
              type="button"
              class="recently-played-item"
              @click="openRecentFile(entry)"
            >
              <span class="name">{{ entry.file.name }}</span>
              <span class="folder">
                <CheckIcon v-if="entry.file.completed" width="10" />
                {{ arbol[entry.treeIndex].folder.name }}
              </span>
            </button>
          </div>
        </section>

        <section v-if="currentFile" class="now-playing">
          <h1 class="track-title">{{ currentFile.name }}</h1>
          <p class="track-folder">{{ currentFolderName }}</p>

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
        </section>

        <section v-else-if="libraryInitialized" class="empty-state">
          <HeadphonesIcon width="48" />
          <h1>Choose something to play</h1>
          <p>Pick a file from your library, or upload a new one.</p>
          <button
            type="button"
            class="btn btn-primary open-library"
            @click="$refs.sidebarAndMain.openSidebar()"
          >
            Open library
          </button>
        </section>

        <BookmarkNavigation
          v-if="bookmarks"
          class="bookmarks-section"
          :bookmarks="bookmarks"
          :current-file="currentFile"
          @bookmarkAdded="onBookmarkAdded"
          @bookmarkDeleted="onBookmarkDeleted"
          @bookmarkUpdated="onBookmarkUpdated"
        />
      </template>
    </SidebarAndMain>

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
import CheckIcon from '@/components/shared/svg/CheckIcon';
import HeadphonesIcon from '@/components/shared/svg/HeadphonesIcon';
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
    CheckIcon,
    HeadphonesIcon,
  },

  data() {
    return {
      loading: true,
      // The last file seen, if any, was already looked for
      libraryInitialized: false,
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
      filesToUpload: 'fileUpload/filesToUpload',
    }),

    recentFiles() {
      const entries = [];
      this.arbol.forEach((item, treeIndex) => {
        item.files.forEach((file, fileIndex) => {
          if (file.lastInteraction && file._id !== this.currentFile?._id) entries.push({ file, treeIndex, fileIndex });
        });
      });
      entries.sort(
        (a, b) => new Date(b.file.lastInteraction) - new Date(a.file.lastInteraction)
      );
      return entries.slice(0, 8);
    },

    currentFolderName() {
      if (this.currentFileIsShared) return 'Shared with me';
      const item = this.arbol.find(({ files }) =>
        files.some((file) => file._id === this.currentFile._id)
      );
      return item ? item.folder.name : '';
    },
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

    openRecentFile({ treeIndex, fileIndex }) {
      this.$refs.treeNavigation.openFileWithIndexes(treeIndex, fileIndex);
    },
  },
};
</script>

<style lang="scss" scoped>
.home {
  height: 100%;
}

.recently-played {
  margin-bottom: var(--space-5);
}

.recently-played-title {
  margin-bottom: var(--space-2);
  font-size: var(--text-sm);
  font-weight: 600;
  color: var(--text-muted);
}

// Scrolls to the very edge of the screen, past the page's own margin
.recently-played-list {
  display: flex;
  gap: var(--space-2);
  margin: 0 calc(-1 * var(--space-3));
  padding: var(--space-1) var(--space-3);
  overflow-x: auto;
  scrollbar-width: none;
}

.recently-played-item {
  flex-shrink: 0;
  max-width: 200px;
  padding: var(--space-2) var(--space-3);
  text-align: left;
  color: var(--text);
  background: var(--surface-1);
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  cursor: pointer;
  transition: background-color 0.15s ease-out;

  .name,
  .folder {
    display: block;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .name {
    font-size: var(--text-sm);
    font-weight: 500;
  }

  .folder {
    font-size: var(--text-xs);
    color: var(--text-muted);
  }

  &:hover {
    background: var(--surface-3);
  }
}

.now-playing {
  text-align: center;
}

.track-title {
  font-size: var(--text-lg);
  font-weight: 600;
  line-height: 1.3;
  letter-spacing: -0.01em;
  text-wrap: balance;
  overflow-wrap: anywhere;
}

.track-folder {
  margin-top: var(--space-1);
  min-height: 1.4em;
  font-size: var(--text-sm);
  color: var(--text-muted);
}

.empty-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 15vh var(--space-3) var(--space-5);
  text-align: center;
  text-wrap: balance;
  color: var(--text-muted);
  h1 {
    margin: var(--space-3) 0 var(--space-1);
    font-size: var(--text-lg);
    font-weight: 600;
    color: var(--text);
  }
  .open-library {
    width: auto;
    margin-top: var(--space-4);
    padding-inline: var(--space-4);
  }
}

.bookmarks-section {
  margin-top: var(--space-5);
}

@media (min-width: 700px) {
  .recently-played-list {
    margin: 0;
    padding-inline: 0;
    scrollbar-width: thin;
  }

  .track-title {
    font-size: var(--text-xl);
  }

  // The library is already on screen
  .empty-state .open-library {
    display: none;
  }
}
</style>
