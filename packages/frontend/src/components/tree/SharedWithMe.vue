<template>
  <div v-if="incoming.length" class="shared-with-me">
    <h3 class="section-title select-none">Shared with me</h3>

    <div v-for="s in incoming" :key="s._id">
      <!-- file share -->
      <button
        v-if="s.resourceType === 'file'"
        type="button"
        class="shared-row"
        @click="openFile(s.fileId)"
      >
        <HeadphonesIcon width="20" />
        <span class="text">
          <span class="name">{{ s.fileId.name }}</span>
          <span class="from">From {{ s.owner.name || s.owner.email }}</span>
        </span>
      </button>

      <!-- folder share -->
      <template v-else>
        <button
          type="button"
          class="shared-row"
          :aria-expanded="expandedShareId === s._id"
          @click="toggleFolder(s)"
        >
          <FolderOpenIcon v-if="expandedShareId === s._id" width="20" />
          <FolderIcon v-else width="20" />
          <span class="text">
            <span class="name">{{ s.folderName || 'Folder' }}</span>
            <span class="from">From {{ s.owner.name || s.owner.email }}</span>
          </span>
        </button>
        <template v-if="expandedShareId === s._id">
          <p v-if="!folderFiles[s._id]" class="note select-none">Loading...</p>
          <p v-else-if="!folderFiles[s._id].length" class="note select-none">
            No files in this folder
          </p>
          <template v-else>
            <button
              v-for="file in folderFiles[s._id]"
              :key="file._id"
              type="button"
              class="shared-row nested"
              @click="openFile(file)"
            >
              <span class="name">{{ file.name }}</span>
            </button>
          </template>
        </template>
      </template>
    </div>
  </div>
</template>

<script>
import { mapGetters, mapMutations } from 'vuex';
import ErrorMixin from '@/plugins/error-mixin';
import ShareController from '@/controller/share-controller';
import FolderIcon from '@/components/shared/svg/FolderIcon';
import FolderOpenIcon from '@/components/shared/svg/FolderOpenIcon';
import HeadphonesIcon from '@/components/shared/svg/HeadphonesIcon';

export default {
  name: 'SharedWithMe',
  mixins: [ErrorMixin],
  components: { FolderIcon, FolderOpenIcon, HeadphonesIcon },

  data() {
    return {
      expandedShareId: null,
      folderFiles: {},
    };
  },

  computed: {
    ...mapGetters({
      incoming: 'share/incoming',
    }),
  },

  mounted() {
    this.fetchIncoming();
  },

  methods: {
    ...mapMutations({
      setIncoming: 'share/setIncoming',
    }),

    async fetchIncoming() {
      try {
        const { data } = await ShareController.getIncoming();
        this.setIncoming(data.shares);
      } catch (_err) {
        this.toastError(_err);
      }
    },

    async toggleFolder(share) {
      if (this.expandedShareId === share._id) {
        this.expandedShareId = null;
        return;
      }
      this.expandedShareId = share._id;
      if (this.folderFiles[share._id]) return;

      try {
        const { data } = await ShareController.getSharedFolderFiles(share._id);
        this.folderFiles = { ...this.folderFiles, [share._id]: data.files };
      } catch (_err) {
        this.toastError(_err);
      }
    },

    openFile(file) {
      this.$emit('openSharedFile', file);
    },
  },
};
</script>

<style lang="scss" scoped>
.shared-with-me {
  padding-bottom: var(--space-2);
  margin-bottom: var(--space-2);
  border-bottom: 1px solid var(--border);
}

.section-title {
  padding: var(--space-2) var(--space-3) var(--space-1);
  font-size: var(--text-sm);
  font-weight: 600;
  color: var(--text-muted);
}

.shared-row {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  width: 100%;
  min-height: 52px;
  padding: var(--space-1) var(--space-3);
  color: var(--text);
  text-align: left;
  background: transparent;
  border: none;
  cursor: pointer;
  svg {
    flex-shrink: 0;
    color: var(--text-muted);
  }
  &.nested {
    min-height: var(--tap);
    padding-left: 52px;
  }
  &:hover {
    background: var(--surface-2);
  }
  &:focus-visible {
    outline-offset: -2px;
  }
}

.text {
  min-width: 0;
}

.name,
.from {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.name {
  font-size: 0.9375rem;
}

.from {
  font-size: var(--text-xs);
  color: var(--text-muted);
}

.note {
  padding: var(--space-2) var(--space-3) var(--space-2) 52px;
  font-size: var(--text-sm);
  color: var(--text-muted);
}
</style>
