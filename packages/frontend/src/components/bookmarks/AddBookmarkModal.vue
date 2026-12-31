<template>
  <ModalBox title="New bookmark" max-width="446px" @cerrarModal="closeModal">
    <form class="new-bookmark">
      <div class="inputs">
        <div class="label-field">
          <label class="base-label" for="new-bookmark-label">Label</label>
          <input
            id="new-bookmark-label"
            ref="new-bookmark-label"
            v-model="label"
            type="text"
          />
        </div>
        <div>
          <span class="base-label">Time</span>
          <div class="time select-none">{{ toHHMMSS(currentTime) }}</div>
        </div>
      </div>
      <label class="base-label" for="new-bookmark-notes">Notes</label>
      <div class="content-input-row">
        <textarea
          id="new-bookmark-notes"
          v-model="content"
          rows="4"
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
          <MicrophoneIcon width="16" />
        </button>
      </div>
      <div class="dialog-buttons">
        <button type="button" class="btn btn-secondary" @click="closeModal">
          Cancel
        </button>
        <button class="btn btn-primary" @click.prevent="addBookmark">
          Save
        </button>
      </div>
    </form>
  </ModalBox>
</template>

<script>
import ErrorMixin from '@/plugins/error-mixin';
import Helpers from '@/helpers/helper-functions';
import SpeechRecognitionHelper from '@/helpers/SpeechRecognitionHelper';
import BookmarkController from '@/controller/bookmark-controller';
import ModalBox from '@/components/shared/modal/ModalBox';
import MicrophoneIcon from '@/components/shared/svg/MicrophoneIcon';

export default {
  name: 'AddBookmarkModal',
  mixins: [ErrorMixin],
  components: { ModalBox, MicrophoneIcon },

  props: {
    currentFile: { type: Object, default: null },
    currentTime: { type: Number, default: 0 },
    bookmarksLength: { type: Number, default: 0 },
  },

  data() {
    return {
      label: 'New Bookmark!',
      content: '',
      listening: false,
      speechSupported: SpeechRecognitionHelper.isSupported(),
      recognitionHandle: null,
    };
  },

  mounted() {
    this.label = 'Bookmark ' + (this.bookmarksLength + 1);
    this.$nextTick(() => {
      this.$refs['new-bookmark-label'].focus();
      this.$refs['new-bookmark-label'].select();
    });
  },

  beforeUnmount() {
    this.recognitionHandle?.stop();
  },

  methods: {
    async addBookmark() {
      if (!this.label) {
        return alert('Label is required');
      }
      try {
        const { data } = await BookmarkController.create({
          time: this.currentTime,
          label: this.label,
          content: this.content,
          file: this.currentFile._id,
        });
        this.$emit('bookmarkAdded', data);
      } catch (_err) {
        this.toastError(_err);
      }

      this.closeModal();
    },

    toggleListening() {
      if (this.listening) {
        this.recognitionHandle?.stop();
        return;
      }
      this.recognitionHandle = SpeechRecognitionHelper.listenOnce({
        onResult: (transcript) => {
          this.content = this.content ? `${this.content} ${transcript}` : transcript;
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

    closeModal() {
      this.$emit('closeModal');
    },

    toHHMMSS: Helpers.toHHMMSS,
  },
};
</script>

<style lang="scss" scoped>
.inputs {
  display: flex;
  gap: var(--space-3);
  margin-bottom: var(--space-3);
}

.label-field {
  flex: 1;
  min-width: 0;
}

.time {
  line-height: var(--tap);
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  color: var(--brand);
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
