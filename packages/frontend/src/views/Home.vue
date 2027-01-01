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
      <template v-if="currentFile" v-slot:mini-player>
        <MiniPlayer
          :file-name="currentFile.name"
          @open="$refs.sidebarAndMain.closeSidebar()"
          @toggle="$refs.audioPlayer.togglePlayPause()"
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
            :folder-name="currentFolderName"
            :duration="currentFile.duration || 0"
            :start-at="currentFile.metaData.currentTime || 0"
            :completed="!!currentFile.completed"
            :bookmarks="bookmarks"
            :has-previous="currentPlace.index > 0"
            :has-next="currentPlace.index < currentPlace.last"
            :refresh-url="refreshUrl"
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
          v-if="currentFile"
          class="bookmarks-section"
          :bookmarks="bookmarks"
          :loading="bookmarksLoading"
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
import MiniPlayer from '@/components/audio-player/MiniPlayer.vue';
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
    MiniPlayer,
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
      fileBookmarksCache: {},
      bookmarks: [],
      bookmarksLoading: false,
      audioUrl: '',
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

    // Shared files aren't in the tree, so they have no previous or next.
    currentPlace() {
      const files =
        (!this.currentFileIsShared &&
          this.arbol.find((item) =>
            item.files.some((file) => file._id === this.currentFile?._id)
          )?.files) ||
        [];
      return {
        index: files.findIndex((file) => file._id === this.currentFile._id),
        last: files.length ? files.length - 1 : -1,
      };
    },
  },

  methods: {
    ...mapMutations({
      updateFileCurrentTimeInTree: 'tree/updateFileCurrentTimeInTree',
    }),

    // The bookmark's own file: another one may have been opened meanwhile
    onBookmarkAdded(bookmark) {
      const fileId = bookmark.file || this.currentFile._id;
      this.fileBookmarksCache[fileId]?.push(bookmark);
      this.fileBookmarksCache[fileId]?.sort((a, b) => a.time - b.time);
    },

    onBookmarkDeleted(index) {
      this.bookmarks.splice(index, 1);
    },

    onBookmarkUpdated({ index, data }) {
      this.bookmarks[index] = data.bookmark;
    },

    // Saves the position of the file whose audio is loaded, which isn't
    // currentFile while a newly selected file's url is still being fetched.
    // `silent`: periodic saves, a failed one is made up for by the next.
    async updateCurrentTime({ currentTime, silent }) {
      if (!this.loadedFile || this.loadedFileIsShared) return;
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
    },

    async onFileCompleted() {
      const file = this.currentFile;
      if (this.currentFileIsShared) return;
      try {
        await FileController.updateFile(file._id, 'completed', true);
        file.completed = true;
      } catch (_err) {
        this.toastError(_err);
      }
    },

    isCurrentFile(file) {
      return this.currentFile?._id === file._id;
    },

    async getFileBookmarks(file) {
      const cached = this.fileBookmarksCache[file._id];
      // Not the previous file's ones while these are loading
      this.bookmarks = cached || [];
      this.bookmarksLoading = !cached;
      if (cached) return;
      try {
        const { data } = await BookmarkController.getForFile(file._id);
        this.fileBookmarksCache[file._id] = data.bookmarks;
        // Another file may have been opened meanwhile
        if (this.isCurrentFile(file)) {
          this.bookmarks = this.fileBookmarksCache[file._id];
        }
      } catch (_err) {
        this.toastError(_err);
      } finally {
        if (this.isCurrentFile(file)) this.bookmarksLoading = false;
      }
    },

    async fetchUrl(file) {
      const { data } = await FileController.getUrl(file._id, file.folderId);
      this.filesAudioUrlCache[file._id] = data.url;
      return data.url;
    },

    async openFile(file, play) {
      const isShared = this.currentFileIsShared;
      this.getFileBookmarks(file);
      // The player needs the new file's props, or to be there at all
      await this.$nextTick();
      if (!this.isCurrentFile(file)) return;
      this.$refs.audioPlayer.prepare(play);

      let url;
      try {
        url = this.filesAudioUrlCache[file._id] || (await this.fetchUrl(file));
      } catch (_err) {
        if (!this.isCurrentFile(file)) return;
        this.toastError(_err);
        this.$refs.audioPlayer.onLoadFailed();
        return;
      }
      if (!this.isCurrentFile(file)) return;
      this.setLoadedFile(file, isShared, url);
      await this.$nextTick();
      if (this.isCurrentFile(file)) this.$refs.audioPlayer.init();
    },

    setLoadedFile(file, isShared, url) {
      this.loadedFile = file;
      this.loadedFileIsShared = isShared;
      this.audioUrl = url;
    },

    // For the player, when the url it has doesn't work anymore
    async refreshUrl() {
      const file = this.currentFile;
      const isShared = this.currentFileIsShared;
      const url = await this.fetchUrl(file);
      if (this.isCurrentFile(file)) this.setLoadedFile(file, isShared, url);
      return url;
    },

    // `play`: whether it starts playing. Without it the file was chosen by
    // the user, and their preference decides.
    // `restored`: the last file seen, when the app opens. It never plays.
    onFileSelected({ treeIndex, fileIndex, seekTime, play, restored }) {
      const file = this.arbol[treeIndex].files[fileIndex];
      const chosen = play === undefined && !restored;

      if (!this.currentFileIsShared && this.isCurrentFile(file)) {
        return this.reopenCurrentFile(seekTime);
      }

      this.currentFile = file;
      this.currentTreeIndex = treeIndex;
      this.currentFileIndex = fileIndex;
      this.currentFileIsShared = false;
      this.arbol[treeIndex].folder.lastFileSeen = file._id;

      if (typeof seekTime === 'number') {
        this.updateFileCurrentTimeInTree({
          currentTime: seekTime,
          treeIndex,
          fileIndex,
        });
      }

      if (chosen) {
        play = getPlayOnSelectEnabled();
        if (play) this.$refs.sidebarAndMain.closeSidebar();
      }
      this.openFile(this.currentFile, !!play);
    },

    // It's already there: just show it, in the given position if any
    reopenCurrentFile(seekTime) {
      const { audioPlayer, sidebarAndMain } = this.$refs;
      if (typeof seekTime === 'number') audioPlayer.setCurrentTimeOnEvent(seekTime);
      if (audioPlayer.loadFailed) audioPlayer.retry(getPlayOnSelectEnabled());
      sidebarAndMain.closeSidebar();
    },

    onSharedFileSelected(file) {
      if (this.currentFileIsShared && this.isCurrentFile(file)) {
        return this.reopenCurrentFile();
      }
      // folderId is only meaningful within the owner's own folder ids -- null
      // it out so the backend's markLastFileSeen bookkeeping (keyed off the
      // *viewer's* folders) doesn't accidentally match one of their own.
      this.currentFile = { metaData: {}, ...file, folderId: null };
      this.currentTreeIndex = null;
      this.currentFileIndex = null;
      this.currentFileIsShared = true;

      const play = getPlayOnSelectEnabled();
      if (play) this.$refs.sidebarAndMain.closeSidebar();

      this.openFile(this.currentFile, play);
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

    selectPrevious(play = false) {
      this.openSibling(-1, play);
    },

    selectNext(play = false) {
      this.openSibling(1, play);
    },

    openSibling(offset, play) {
      // Shared files aren't in the tree
      if (this.currentFileIsShared) return;
      this.syncCurrentIndexes();
      const index = this.currentFileIndex + offset;
      if (!this.arbol[this.currentTreeIndex]?.files[index]) return;
      this.$refs.treeNavigation.openFileWithIndexes(
        this.currentTreeIndex,
        index,
        { play }
      );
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
