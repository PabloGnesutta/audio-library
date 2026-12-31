<template>
  <div class="folder-select">
    <label class="base-label"> {{ label }}</label>

    <div v-if="modelValue" class="input" @click="toggleDropdown">
      <span> {{ modelValue.name }} </span>
      <ChevronDownIcon width="20" />
    </div>
    <div v-if="showDropdown" class="dropdown">
      <div
        v-for="folder in folders"
        :key="folder.id"
        class="item"
        @click="selectFolder(folder)"
      >
        {{ folder.name }}
      </div>
    </div>
  </div>
</template>

<script>
import { mapGetters } from "vuex";
import ChevronDownIcon from "@/components/shared/svg/ChevronDownIcon";

export default {
  name: "FolderSelect",
  components: { ChevronDownIcon },
  props: {
    modelValue: { type: Object, default: null },
    label: { type: String, default: "Select a folder" },
  },

  emits: ["update:modelValue"],

  computed: {
    ...mapGetters({
      folders: "tree/folders",
    }),
  },

  data() {
    return {
      showDropdown: false,
    };
  },

  mounted() {
    if (!this.modelValue) {
      this.selectFolder(this.folders[0]);
    }
  },

  methods: {
    selectFolder(folder) {
      this.$emit("update:modelValue", folder);
      this.closeDropdown();
    },

    toggleDropdown() {
      this.showDropdown = !this.showDropdown;
    },
    closeDropdown() {
      this.showDropdown = false;
    },
  },
};
</script>

<style lang="scss" scoped>
.folder-select {
  position: relative;
}

.input {
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: var(--tap);
  padding: 0 0.75rem;
  background: var(--surface-0);
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-sm);
  cursor: pointer;
}

.dropdown {
  position: absolute;
  z-index: 11;
  width: 100%;
  max-height: 300px;
  margin-top: var(--space-1);
  padding: var(--space-1);
  overflow-y: auto;
  background: var(--surface-1);
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-md);
  box-shadow: var(--shadow-md);
  .item {
    padding: 0.625rem 0.75rem;
    border-radius: var(--radius-sm);
    cursor: pointer;
    &:hover {
      background: var(--surface-3);
    }
  }
}
</style>
