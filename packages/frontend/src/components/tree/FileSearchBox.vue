<template>
  <div class="file-search">
    <input
      aria-label="Search files"
      v-model="query"
      type="text"
      class="file-search-input"
      placeholder="Search files"
      @input="onQueryChange"
    />
    <div v-if="query.trim()" class="results-list">
      <div v-if="loading" class="status select-none">Searching...</div>
      <div v-else-if="!results.length" class="status select-none">
        No files found
      </div>
      <div
        v-for="result in results"
        :key="result._id"
        class="result-row pointer"
        @click="selectResult(result)"
      >
        <div class="result-name">{{ result.name }}</div>
        <div class="result-meta select-none">{{ result.folderName }}</div>
      </div>
    </div>
  </div>
</template>

<script>
import ErrorMixin from "@/plugins/error-mixin";
import FileController from "@/controller/file-controller";

export default {
  name: "FileSearchBox",
  mixins: [ErrorMixin],

  data() {
    return {
      query: "",
      results: [],
      loading: false,
      debounceTimer: null,
    };
  },

  methods: {
    onQueryChange() {
      clearTimeout(this.debounceTimer);
      const query = this.query.trim();
      if (!query) {
        this.results = [];
        this.loading = false;
        return;
      }
      this.loading = true;
      this.debounceTimer = setTimeout(() => this.search(query), 300);
    },

    async search(query) {
      try {
        const { data } = await FileController.search(query);
        if (query === this.query.trim()) {
          this.results = data.files;
        }
      } catch (_err) {
        this.toastError(_err);
      } finally {
        this.loading = false;
      }
    },

    selectResult(result) {
      this.$emit("fileSelected", result);
      clearTimeout(this.debounceTimer);
      this.query = "";
      this.results = [];
    },
  },
};
</script>

<style lang="scss" scoped>
.file-search {
  position: relative;
  padding: 0 var(--space-3) var(--space-2);
}

.results-list {
  position: absolute;
  left: var(--space-3);
  right: var(--space-3);
  top: 100%;
  z-index: 11;
  max-height: 50vh;
  overflow-y: auto;
  background: var(--surface-2);
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  box-shadow: var(--shadow-md);
}

.status {
  padding: var(--space-3);
  color: var(--text-muted);
}

.result-row {
  padding: var(--space-2) var(--space-3);
  overflow-wrap: anywhere;
  &:not(:last-child) {
    border-bottom: 1px solid var(--border);
  }
  &:hover {
    background: var(--surface-3);
  }
}

.result-name {
  font-weight: 500;
}

.result-meta {
  font-size: var(--text-sm);
  color: var(--text-muted);
}
</style>
