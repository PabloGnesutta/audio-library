<template>
  <ModalBox
    v-if="mode"
    :title="modalTitle"
    max-width="446px"
    @cerrarModal="resetState"
  >
    <div v-if="selectedFilesTags.length" class="mode-switch flex">
      <button :class="{ active: !removing }" @click="removing = false">
        Add tags
      </button>
      <button :class="{ active: removing }" @click="removing = true">
        Remove tags
      </button>
    </div>

    <div v-if="removing" class="tags-modal">
      <p class="hint select-none">Choose the tags to remove</p>
      <div class="tags-list">
        <button
          v-for="{ tag, count } in selectedFilesTags"
          :key="tag"
          class="tag-chip removable pointer"
          :class="{ marked: tagsToRemove.includes(tag) }"
          :aria-pressed="tagsToRemove.includes(tag)"
          @click="toggleTagToRemove(tag)"
        >
          <span class="tag-name">{{ tag }}</span>
          <span class="count">{{ count }}/{{ editingFiles.length }}</span>
        </button>
      </div>

      <div class="buttons">
        <div class="btn btn-secondary" @click="resetState">Cancel</div>
        <button
          class="btn btn-primary"
          :disabled="loading || !tagsToRemove.length"
          @click="removeTagsFromFiles"
        >
          Remove tags
        </button>
      </div>
    </div>

    <div v-else class="tags-modal">
      <div class="tags-list">
        <span v-for="tag in tags" :key="tag" class="tag-chip">
          {{ tag }}
          <span class="remove pointer" @click="removeTag(tag)">&times;</span>
        </span>
        <span v-if="!tags.length" class="no-tags select-none">No tags added yet</span>
      </div>

      <input
        ref="new-tag-input"
        v-model="newTag"
        type="text"
        placeholder="Add a tag and press Enter"
        list="all-tags-datalist"
        @keydown.enter.prevent="addTag"
        @keydown.,.prevent="addTag"
      />
      <datalist id="all-tags-datalist">
        <option v-for="tag in allTags" :key="tag" :value="tag" />
      </datalist>

      <div class="buttons">
        <div class="btn btn-secondary" @click="resetState">Cancel</div>
        <button class="btn btn-primary" :disabled="loading" @click="save">
          {{ mode === 'multiple' ? 'Apply tags' : 'Save' }}
        </button>
      </div>
    </div>
  </ModalBox>
</template>

<script>
import { mapGetters, mapMutations } from 'vuex';
import ErrorMixin from '@/plugins/error-mixin';
import FileController from '@/controller/file-controller';
import ModalBox from '@/components/shared/modal/ModalBox';

export default {
  name: 'TagsModal',
  mixins: [ErrorMixin],
  components: { ModalBox },

  data() {
    return {
      loading: false,
      mode: null, // 'single' | 'multiple'
      editingFile: null,
      editingFiles: [],
      tags: [],
      newTag: '',
      removing: false, // 'multiple' mode only
      tagsToRemove: [],
    };
  },

  computed: {
    ...mapGetters({
      allTags: 'tree/allTags',
    }),

    // Tags of the selected files, with how many of them have each
    selectedFilesTags() {
      const counts = new Map();
      this.editingFiles.forEach((file) => {
        (file.tags || []).forEach((tag) => {
          counts.set(tag, (counts.get(tag) || 0) + 1);
        });
      });
      return [...counts.keys()]
        .sort()
        .map((tag) => ({ tag, count: counts.get(tag) }));
    },

    modalTitle() {
      if (this.removing) {
        return `Remove tags from ${this.editingFiles.length} files`;
      }
      return this.mode === 'multiple'
        ? `Apply tags to ${this.editingFiles.length} files`
        : `Tags for ${this.editingFile && this.editingFile.name}`;
    },
  },

  methods: {
    ...mapMutations({
      refreshTree: 'tree/refreshTree',
    }),

    promptEditTags(file) {
      this.mode = 'single';
      this.editingFile = file;
      this.tags = [...(file.tags || [])];
      this.$nextTick(() => {
        this.$refs['new-tag-input'].focus();
      });
    },

    promptEditTagsForMultipleFiles(files) {
      this.mode = 'multiple';
      this.editingFiles = files;
      this.tags = [];
      this.$nextTick(() => {
        this.$refs['new-tag-input'].focus();
      });
    },

    addTag() {
      const tag = this.newTag.trim().toLowerCase();
      this.newTag = '';
      if (!tag || this.tags.includes(tag)) return;
      this.tags.push(tag);
    },

    removeTag(tag) {
      this.tags = this.tags.filter((t) => t !== tag);
    },

    toggleTagToRemove(tag) {
      this.tagsToRemove = this.tagsToRemove.includes(tag)
        ? this.tagsToRemove.filter((t) => t !== tag)
        : [...this.tagsToRemove, tag];
    },

    async removeTagsFromFiles() {
      try {
        this.loading = true;
        const { data } = await FileController.removeTagsFromMultipleFiles(
          this.editingFiles.map((file) => file._id),
          this.tagsToRemove
        );
        this.refreshTree({ folders: data.folders, files: data.files });
        this.$emit('tagsRemovedFromMultipleFiles');
        this.resetState();
      } catch (_err) {
        this.toastError(_err);
      } finally {
        this.loading = false;
      }
    },

    async save() {
      try {
        this.loading = true;
        if (this.mode === 'multiple') {
          const fileIdsList = this.editingFiles.map((file) => file._id);
          const { data } = await FileController.addTagsToMultipleFiles(
            fileIdsList,
            this.tags
          );
          this.refreshTree({ folders: data.folders, files: data.files });
          this.$emit('tagsAppliedToMultipleFiles');
        } else {
          const { data } = await FileController.updateFile(
            this.editingFile._id,
            'tags',
            this.tags
          );
          this.refreshTree({ folders: data.folders, files: data.files });
        }
        this.resetState();
      } catch (_err) {
        this.toastError(_err);
      } finally {
        this.loading = false;
      }
    },

    resetState() {
      this.mode = null;
      this.editingFile = null;
      this.editingFiles = [];
      this.tags = [];
      this.newTag = '';
      this.removing = false;
      this.tagsToRemove = [];
    },
  },
};
</script>

<style scoped lang="scss">
.tags-modal {
  min-height: 200px;
  padding: 1rem 0;
}

.tags-list {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  margin-bottom: 1rem;
  min-height: 2rem;
}

.no-tags {
  color: rgba(255, 255, 255, 0.4);
}

.tag-chip {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  background-color: rgba(255, 255, 255, 0.1);
  border-radius: 999px;
  padding: 0.25rem 0.75rem;
  font-size: 0.9rem;

  .remove {
    font-weight: bold;
    &:hover {
      color: var(--color-2);
    }
  }
}

.mode-switch {
  gap: 0.5rem;
  button {
    flex: 1;
    padding: 0.6rem;
    border: none;
    border-bottom: 2px solid transparent;
    background: transparent;
    color: rgba(255, 255, 255, 0.55);
    font-size: 0.95rem;
    cursor: pointer;
    &.active {
      color: var(--color-text);
      border-color: var(--color-1);
    }
  }
}

.hint {
  margin: 0 0 0.75rem;
  color: rgba(255, 255, 255, 0.55);
  font-size: 0.9rem;
}

.tag-chip.removable {
  border: 1px solid transparent;
  color: inherit;
  max-width: 100%;
  .tag-name {
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .count {
    opacity: 0.55;
    font-size: 0.8em;
  }
  &.marked {
    border-color: var(--color-2);
    .tag-name {
      text-decoration: line-through;
    }
  }
}

input {
  width: 100%;
  font-size: 1rem;
}

.buttons {
  display: flex;
  gap: 1em;
  margin-top: 1.5rem;
  .btn {
    border-radius: 6px;
    text-align: center;
  }
}
</style>
