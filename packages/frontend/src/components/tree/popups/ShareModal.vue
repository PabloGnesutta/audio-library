<template>
  <ModalBox v-if="open" :title="modalTitle" max-width="446px" @cerrarModal="resetState">
    <div class="share-modal">
      <p v-if="mode !== 'multiple'" class="resource-name-label">{{ resource && resource.name }}</p>
      <div v-else class="files-list select-none">
        <div v-for="file in resources" :key="file._id" class="file-row">
          {{ file.name }}
        </div>
      </div>

      <div class="share-form flex items-center">
        <input
          ref="email-input"
          v-model="recipientEmail"
          type="email"
          placeholder="Recipient's email"
          @keydown.enter.prevent="share"
        />
        <button class="btn btn-primary" :disabled="loading" @click="share">
          Share
        </button>
      </div>

      <div v-if="mode !== 'multiple'" class="shares-list">
        <p v-if="!currentShares.length" class="no-shares select-none">
          Not shared with anyone yet
        </p>
        <div v-for="s in currentShares" :key="s._id" class="share-row flex items-center">
          <span class="flex-1">{{ s.sharedWith && (s.sharedWith.name || s.sharedWith.email) }}</span>
          <span class="remove pointer" @click="revoke(s)">&times;</span>
        </div>
      </div>
    </div>
  </ModalBox>
</template>

<script>
import { mapGetters, mapMutations } from 'vuex';
import ErrorMixin from '@/plugins/error-mixin';
import ShareController from '@/controller/share-controller';
import ModalBox from '@/components/shared/modal/ModalBox';

export default {
  name: 'ShareModal',
  mixins: [ErrorMixin],
  components: { ModalBox },

  data() {
    return {
      loading: false,
      open: false,
      mode: null, // 'file' | 'folder' | 'multiple'
      resource: null, // the file or folder object being shared
      resources: [], // files being shared, when mode === 'multiple'
      recipientEmail: '',
    };
  },

  computed: {
    ...mapGetters({
      sharesForResource: 'share/sharesForResource',
    }),
    currentShares() {
      const id = this.mode === 'file' ? this.resource?._id : this.resource?.id;
      return this.resource ? this.sharesForResource(this.mode, id) : [];
    },
    modalTitle() {
      if (this.mode === 'folder') return 'Share folder';
      if (this.mode === 'multiple') return `Share ${this.resources.length} files`;
      return 'Share file';
    },
  },

  methods: {
    ...mapMutations({
      setOutgoing: 'share/setOutgoing',
      removeShareFromStore: 'share/removeShare',
    }),

    async promptShareFile(file) {
      this.mode = 'file';
      this.resource = file;
      await this.openModal();
    },

    async promptShareFolder(folder) {
      this.mode = 'folder';
      this.resource = folder;
      await this.openModal();
    },

    async promptShareMultipleFiles(files) {
      this.mode = 'multiple';
      this.resources = files;
      await this.openModal();
    },

    async openModal() {
      this.open = true;
      this.$nextTick(() => {
        this.$refs['email-input']?.focus();
      });
      await this.refreshOutgoing();
    },

    async refreshOutgoing() {
      try {
        const { data } = await ShareController.getOutgoing();
        this.setOutgoing(data.shares);
      } catch (_err) {
        this.toastError(_err);
      }
    },

    async share() {
      const email = this.recipientEmail.trim();
      if (!email) return;
      try {
        this.loading = true;
        if (this.mode === 'folder') {
          await ShareController.shareFolder(this.resource.id, email);
        } else if (this.mode === 'multiple') {
          await Promise.all(
            this.resources.map((file) => ShareController.shareFile(file._id, email))
          );
          this.$emit('multipleFilesShared');
        } else {
          await ShareController.shareFile(this.resource._id, email);
        }
        await this.refreshOutgoing();
        this.recipientEmail = '';
      } catch (_err) {
        this.toastError(_err);
      } finally {
        this.loading = false;
      }
    },

    async revoke(share) {
      try {
        await ShareController.revoke(share._id);
        this.removeShareFromStore(share._id);
      } catch (_err) {
        this.toastError(_err);
      }
    },

    resetState() {
      this.open = false;
      this.mode = null;
      this.resource = null;
      this.resources = [];
      this.recipientEmail = '';
    },
  },
};
</script>

<style lang="scss" scoped>
.resource-name-label {
  margin-bottom: var(--space-3);
  color: var(--text-muted);
  overflow-wrap: anywhere;
}

.files-list {
  margin-bottom: var(--space-3);
  padding: var(--space-3);
  max-height: 30vh;
  overflow-y: auto;
  overflow-wrap: anywhere;
  background: var(--surface-1);
  border-radius: var(--radius-md);
  .file-row:not(:last-child) {
    margin-bottom: var(--space-2);
  }
}

.share-form {
  gap: var(--space-2);
  margin-bottom: var(--space-3);
  input {
    flex: 1;
    min-width: 0;
  }
  button {
    width: auto;
    min-height: var(--tap);
  }
}

.no-shares {
  font-size: var(--text-sm);
  color: var(--text-muted);
}

.share-row {
  border-bottom: 1px solid var(--border);

  .remove {
    display: flex;
    align-items: center;
    justify-content: center;
    width: var(--tap);
    height: var(--tap);
    font-size: var(--text-lg);
    color: var(--text-muted);
    cursor: pointer;
    &:hover {
      color: var(--danger);
    }
  }
}
</style>
