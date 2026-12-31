<template>
  <div>
    <div class="folder-row" :class="{ selected }" v-drop-files="{ folder }">
      <button
        type="button"
        class="left"
        :aria-expanded="!!unfolded"
        @click="onFolderClick"
      >
        <FolderOpenIcon v-if="unfolded" class="folder-icon" width="22" />
        <FolderIcon v-else class="folder-icon" width="22" />
        <span class="folder-name select-none">{{ folder.name }}</span>
        <span
          v-if="loaded && totalCount"
          class="folder-completion select-none"
          :title="`${completedCount} of ${totalCount} completed`"
        >
          {{ completedCount }}/{{ totalCount }}
        </span>
      </button>

      <ActionMenu
        :label="`Actions for ${folder.name}`"
        :actions="actions"
        @select="onAction"
      />
    </div>
    <RenameFolder ref="renameFolder" />
  </div>
</template>

<script>
import { markRaw } from 'vue';
import { mapMutations } from 'vuex';
import ErrorMixin from '@/plugins/error-mixin';
import UserController from '@/controller/user-controller';
import ActionMenu from '@/components/shared/menu/ActionMenu';
import RenameFolder from '@/components/tree/popups/RenameFolder';
import PenIcon from '@/components/shared/svg/PenIcon';
import TrashIcon from '@/components/shared/svg/TrashIcon';
import FolderIcon from '@/components/shared/svg/FolderIcon';
import FolderOpenIcon from '@/components/shared/svg/FolderOpenIcon';
import ShareIcon from '@/components/shared/svg/ShareIcon';

export default {
  name: 'FolderRow',
  mixins: [ErrorMixin],
  components: { ActionMenu, RenameFolder, FolderIcon, FolderOpenIcon },

  data() {
    return {
      deleting: false,
      // The icons aren't meant to be reactive, hence markRaw
      actions: [
        { name: 'rename', label: 'Rename', icon: markRaw(PenIcon) },
        { name: 'share', label: 'Share', icon: markRaw(ShareIcon) },
        { name: 'delete', label: 'Delete', icon: markRaw(TrashIcon), danger: true },
      ],
    };
  },
  props: ['folder', 'files', 'treeIndex', 'selected', 'unfolded', 'loaded'],

  computed: {
    completedCount() {
      return this.files.filter((file) => file.completed).length;
    },
    totalCount() {
      return this.files.length;
    },
  },

  methods: {
    ...mapMutations({
      removeFolderFromTree: 'tree/removeFolderFromTree',
    }),

    onAction(name) {
      if (name === 'rename') this.promptRenameFolder();
      if (name === 'share') this.promptShareFolder();
      if (name === 'delete') this.promptDeleteFolder();
    },

    promptRenameFolder() {
      this.$refs.renameFolder.prompt(this.folder, this.treeIndex);
    },

    promptShareFolder() {
      this.$emit('openFolderShareMenu', this.folder);
    },

    promptDeleteFolder() {
      if (!confirm(`Delete ${this.folder.name}?`)) return;
      const numFiles = this.files.length;
      if (numFiles)
        if (!confirm(`The ${numFiles === 1 ? 'file' : `${numFiles} files`} in it will be deleted too. Continue?`))
          return;

      this.deleteFolder();
    },

    async deleteFolder() {
      try {
        // todo: add deleting status
        await UserController.deleteFolder(this.folder.id);
        this.removeFolderFromTree(this.treeIndex);
      } catch (_err) {
        this.toastError(_err);
      }
    },

    onFolderClick() {
      this.$emit('onFolderClick');
    },
  },
};
</script>

<style lang="scss" scoped>
.folder-row {
  display: flex;
  align-items: center;
  height: 52px;
  padding-right: var(--space-1);
  border: 1px dashed transparent;
  transition: background-color 0.15s ease-out;
  // The folder where uploads go
  &.selected {
    background: var(--surface-2);
    .folder-icon {
      color: var(--accent);
    }
  }
  &.dragging-over {
    border-color: var(--accent);
    background: var(--accent-soft);
  }
}

@media (hover: hover) {
  .folder-row:hover {
    background: var(--surface-2);
  }
}

.left {
  flex: 1;
  display: flex;
  align-items: center;
  gap: var(--space-3);
  min-width: 0;
  height: 100%;
  padding: 0 var(--space-2) 0 var(--space-3);
  color: var(--text);
  text-align: left;
  background: transparent;
  border: none;
  cursor: pointer;
  &:focus-visible {
    outline-offset: -2px;
  }
}

.folder-icon {
  flex-shrink: 0;
  color: var(--text-muted);
}

.folder-name {
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.folder-completion {
  flex-shrink: 0;
  margin-left: auto;
  font-size: var(--text-xs);
  font-variant-numeric: tabular-nums;
  color: var(--text-muted);
}
</style>
