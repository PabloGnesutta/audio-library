<template>
  <section class="bookmark-navigation">
    <div class="top">
      <h2 class="heading">
        Bookmarks
        <span v-if="bookmarks.length" class="count">{{ bookmarks.length }}</span>
      </h2>
      <button
        type="button"
        class="add-bookmark"
        :disabled="loading"
        @click.prevent="openAddBookmarkModal"
      >
        <AddBookmarkIcon width="16" />
        Add bookmark
      </button>
    </div>

    <p v-if="loading" class="no-bookmarks">Loading...</p>
    <p v-else-if="bookmarks.length === 0" class="no-bookmarks">
      No bookmarks yet. Add one to save this moment, with a note if you like.
    </p>

    <div class="bookmarks-list">
      <div
        v-for="(bookmark, b) in bookmarks"
        :key="bookmark._id"
        class="bookmark-row"
        @mouseenter="onMouseenter(bookmark)"
        @mouseleave="onMouseleave(bookmark)"
      >
        <!-- left -->
        <button
          v-if="!bookmakrsBeignEdited[b]"
          type="button"
          class="left"
          @click="goToBookmark(bookmark)"
        >
          <span class="time">{{ toHHMMSS(bookmark.time) }}</span>
          <span class="text">
            <span class="label">{{ bookmark.label }}</span>
            <span v-if="bookmark.content" class="bookmark-content">{{
              bookmark.content
            }}</span>
          </span>
        </button>
        <form v-else class="edit-bookmark-form">
          <input
            :ref="'label_' + b"
            v-model="editableLabel"
            type="text"
            aria-label="Label"
          />
          <div class="content-input-row">
            <textarea
              v-model="editableContent"
              rows="3"
              aria-label="Notes"
              placeholder="Take a note..."
            />
            <button
              v-if="speechSupported"
              type="button"
              class="icon-btn mic"
              :class="{ listening }"
              aria-label="Dictate"
              @click.prevent="toggleListening"
            >
              <MicrophoneIcon width="14" />
            </button>
          </div>
          <button @click.prevent="confirmEdit(b)" hidden></button>
        </form>

        <!-- right -->
        <div v-if="!bookmakrsBeignEdited[b]" class="right">
          <button
            type="button"
            class="icon-btn edit"
            aria-label="Edit bookmark"
            @click="startEdit(b)"
          >
            <PenIcon width="16" />
          </button>
          <button
            type="button"
            class="icon-btn delete"
            aria-label="Delete bookmark"
            @click="deleteBookmark(bookmark, b)"
          >
            <TrashIcon width="15" />
          </button>
        </div>
        <div v-else class="right">
          <button
            type="button"
            class="icon-btn confirm"
            aria-label="Save"
            :disabled="saving"
            @click="confirmEdit(b)"
          >
            <CheckIcon width="16" />
          </button>
          <button
            type="button"
            class="icon-btn cancel"
            aria-label="Cancel"
            @click="stopEdit(b)"
          >
            <CancelIcon width="14" />
          </button>
        </div>
      </div>
    </div>

    <AddBookmarkModal
      v-if="showAddBookmarkModal"
      :current-file="currentFile"
      :current-time="currentTime"
      :bookmarks-length="bookmarks.length"
      @bookmarkAdded="bookmarkAdded"
      @closeModal="closeAddBookmarkModal"
    />
  </section>
</template>

<script>
import { mapGetters, mapMutations } from 'vuex';
import ErrorMixin from '@/plugins/error-mixin';
import eventBus from '@/plugins/event-bus';
import Helpers from '@/helpers/helper-functions';
import SpeechRecognitionHelper from '@/helpers/SpeechRecognitionHelper';
import BookmarkController from '@/controller/bookmark-controller';

import AddBookmarkModal from '@/components/bookmarks/AddBookmarkModal';
import PenIcon from '@/components/shared/svg/PenIcon';
import CheckIcon from '@/components/shared/svg/CheckIcon';
import CancelIcon from '@/components/shared/svg/CancelIcon';
import AddBookmarkIcon from '@/components/shared/svg/AddBookmarkIcon.vue';
import TrashIcon from '@/components/shared/svg/TrashIcon';
import MicrophoneIcon from '@/components/shared/svg/MicrophoneIcon';

export default {
  name: 'BookmarkNavigation',
  mixins: [ErrorMixin],
  components: {
    AddBookmarkModal,
    PenIcon,
    CheckIcon,
    CancelIcon,
    AddBookmarkIcon,
    TrashIcon,
    MicrophoneIcon,
  },
  props: {
    bookmarks: { type: Array, default: () => [] },
    loading: { type: Boolean, default: false },
    currentFile: { type: Object, default: null },
  },
  data() {
    return {
      editing: false,
      saving: false,
      editableLabel: '',
      editableContent: '',
      bookmakrsBeignEdited: [],
      showAddBookmarkModal: false,
      listening: false,
      speechSupported: SpeechRecognitionHelper.isSupported(),
      recognitionHandle: null,
    };
  },
  computed: {
    ...mapGetters({
      currentTime: 'audioPlayer/flooredCurrentTime',
    }),
  },
  watch: {
    // The rows are known by their index, which belongs to the previous file
    'currentFile._id'() {
      if (this.editing) this.stopEdit(this.bookmakrsBeignEdited.indexOf(true));
    },
  },

  beforeUnmount() {
    this.recognitionHandle?.stop();
    this.setAvoidKeyListeners(false);
  },

  methods: {
    ...mapMutations({
      setAvoidKeyListeners: 'setAvoidKeyListeners',
    }),

    goToBookmark(bookmark) {
      if (this.editing) return;
      eventBus.$emit('setCurrentTime', bookmark.time);
    },

    openAddBookmarkModal() {
      const time = this.currentTime;
      const bookmark = this.bookmarks.find((b) => b.time === time);
      if (bookmark) {
        alert('A bookmark for the given time already exists');
        return;
      }

      this.setAvoidKeyListeners(true);
      this.showAddBookmarkModal = true;
    },

    bookmarkAdded(data) {
      this.$emit('bookmarkAdded', data);
    },

    async deleteBookmark(bookmark, index) {
      if (this.editing) return;
      if (!confirm('Delete this bookmark?')) {
        return;
      }
      try {
        await BookmarkController.deleteBookmark(bookmark._id);
        this.$emit('bookmarkDeleted', index);
      } catch (_err) {
        this.toastError(_err);
      }
    },

    startEdit(index) {
      if (this.editing) return;
      this.setAvoidKeyListeners(true);

      this.editableLabel = this.bookmarks[index].label;
      this.editableContent = this.bookmarks[index].content || '';
      this.bookmakrsBeignEdited[index] = true;

      this.editing = true;

      this.$nextTick(() => {
        this.$refs['label_' + index][0].focus();
        this.$refs['label_' + index][0].select();
      });
    },

    async confirmEdit(index) {
      if (this.saving) return;
      const { _id } = this.bookmarks[index];
      this.saving = true;
      try {
        const { data } = await BookmarkController.updateBookmark(
          _id,
          { label: this.editableLabel, content: this.editableContent }
        );
        // Otherwise another file was opened while it was being saved
        if (this.bookmarks[index]?._id !== _id) return;
        this.$emit('bookmarkUpdated', { index, data });
        this.stopEdit(index);
      } catch (_err) {
        // Still open, to try again without writing it all over
        this.toastError(_err);
      } finally {
        this.saving = false;
      }
    },

    stopEdit(index) {
      this.recognitionHandle?.stop();
      this.editing = false;
      this.bookmakrsBeignEdited[index] = false;
      this.setAvoidKeyListeners(false);
    },

    toggleListening() {
      if (this.listening) {
        this.recognitionHandle?.stop();
        return;
      }
      this.recognitionHandle = SpeechRecognitionHelper.listenOnce({
        onResult: (transcript) => {
          this.editableContent = this.editableContent
            ? `${this.editableContent} ${transcript}`
            : transcript;
        },
        onError: (error) => {
          if (error !== 'aborted' && error !== 'no-speech') {
            this.toastError({ message: 'Speech recognition error: ' + error });
          }
        },
        onEnd: () => {
          this.listening = false;
          this.recognitionHandle = null;
        },
      });
      this.listening = !!this.recognitionHandle;
    },

    closeAddBookmarkModal() {
      this.showAddBookmarkModal = false;
      this.setAvoidKeyListeners(false);
    },

    onMouseenter(bookmark) {
      document
        .querySelector('.bm_' + bookmark._id)
        ?.classList.add('highlight');
    },
    onMouseleave(bookmark) {
      document
        .querySelector('.bm_' + bookmark._id)
        ?.classList.remove('highlight');
    },

    toHHMMSS: Helpers.toHHMMSS,
  },
};
</script>

<style lang="scss" scoped>
.bookmark-navigation {
  background: var(--surface-1);
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  overflow: hidden;
}

.top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
  padding: var(--space-2) var(--space-2) var(--space-2) var(--space-3);
}

.heading {
  font-size: var(--text-base);
  font-weight: 600;
  .count {
    margin-left: var(--space-1);
    font-weight: 500;
    color: var(--text-muted);
  }
}

.add-bookmark {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  min-height: var(--tap);
  padding: 0 var(--space-3);
  font-size: var(--text-sm);
  font-weight: 600;
  color: var(--text);
  background: var(--surface-3);
  border: none;
  border-radius: var(--radius-full);
  cursor: pointer;
  svg {
    color: var(--brand);
  }
  &:hover {
    background: var(--surface-2);
  }
}

.no-bookmarks {
  padding: var(--space-2) var(--space-3) var(--space-4);
  font-size: var(--text-sm);
  color: var(--text-muted);
}

.bookmark-row {
  display: flex;
  align-items: flex-start;
  border-top: 1px solid var(--border);
}

.left {
  flex: 1;
  display: flex;
  gap: var(--space-3);
  min-width: 0;
  min-height: 52px;
  padding: 0.875rem 0 0.875rem var(--space-3);
  color: var(--text);
  text-align: left;
  background: transparent;
  border: none;
  cursor: pointer;
  &:focus-visible {
    outline-offset: -2px;
  }
}

.time {
  flex-shrink: 0;
  min-width: 44px;
  font-size: var(--text-sm);
  line-height: 1.5rem;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  color: var(--brand);
}

.text {
  min-width: 0;
  overflow-wrap: anywhere;
}

.label {
  display: block;
  font-size: 0.9375rem;
  line-height: 1.5rem;
  font-weight: 500;
}

.bookmark-content {
  display: block;
  font-size: var(--text-sm);
  line-height: 1.5;
  color: var(--text-muted);
  white-space: pre-wrap;
}

.right {
  display: flex;
  flex-shrink: 0;
  padding: var(--space-1);
  .delete:hover {
    color: var(--danger);
  }
}

@media (hover: hover) {
  .bookmark-row:hover {
    background: var(--surface-2);
  }
}

.edit-bookmark-form {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  min-width: 0;
  padding: var(--space-3) 0 var(--space-3) var(--space-3);
}

.content-input-row {
  position: relative;
  textarea {
    display: block;
    resize: vertical;
    padding-right: var(--tap);
  }
  .mic {
    position: absolute;
    right: 0;
    bottom: 0;
    &.listening {
      color: var(--accent);
    }
  }
}
</style>
