<template>
  <div class="file-row" :class="[`status-${status}`, { active, selected }]">
    <span v-if="busy" class="busy select-none">
      <Spinner radius="16" />
      {{ status }}
    </span>
    <label v-else class="select-file">
      <input
        type="checkbox"
        :checked="selected"
        :aria-label="`Select ${file.name}`"
        @change="toggleFileSelected($event.target.checked)"
      />
    </label>

    <div
      class="file-main"
      role="button"
      tabindex="0"
      @click="openFile()"
      @keydown.enter.prevent="openFile()"
    >
      <span class="file-name" :class="{ completed: file.completed }">{{
        file.name
      }}</span>
      <span v-if="hasDetails" class="details">
        <span v-if="file.completed" class="completed-icon" title="Completed"
          ><CheckIcon width="12"
        /></span>
        <span v-if="file.duration">{{ toHHMMSS(file.duration) }}</span>
        <span v-if="progress" class="time-left">{{ timeLeft }}</span>
        <span v-if="isLastSeen && !active">Last played</span>
        <span v-for="tag in file.tags" :key="tag" class="tag-chip">{{
          tag
        }}</span>
      </span>
      <span v-if="progress" class="listened" aria-hidden="true">
        <span :style="{ width: progress * 100 + '%' }"></span>
      </span>
    </div>
  </div>
</template>

<script>
import Helpers from "@/helpers/helper-functions";
import CheckIcon from "@/components/shared/svg/CheckIcon";

export default {
  name: "FileRow",
  components: { CheckIcon },
  props: ["file", "status", "active", "isLastSeen", "selected"],

  computed: {
    // From 0 to 1. Nothing to show when it wasn't started, or it's completed
    progress() {
      const { completed, duration, metaData } = this.file;
      if (completed || !duration || !metaData?.currentTime) return 0;
      return Math.min(1, metaData.currentTime / duration);
    },

    timeLeft() {
      return Helpers.timeLeft(
        this.file.duration * (1 - this.progress)
      );
    },

    busy() {
      return this.status === "deleting" || this.status === "moving";
    },

    hasDetails() {
      const { completed, duration, tags } = this.file;
      return completed || duration || this.isLastSeen || tags?.length;
    },
  },

  methods: {
    openFile() {
      // The active one too: on phones it goes back to the player
      if (this.status !== "deleting") {
        this.$emit("openFile");
      }
    },

    toggleFileSelected(selected) {
      this.$emit("toggleFileSelected", selected);
    },

    toHHMMSS: Helpers.toHHMMSS,
  },
};
</script>

<style lang="scss" scoped>
.file-row {
  display: flex;
  align-items: center;
  min-height: 52px;
  padding-right: var(--space-3);
  transition: background-color 0.15s ease-out;
  &.active {
    background: var(--accent-soft);
    .file-name {
      color: var(--accent);
      font-weight: 600;
    }
  }
  &.selected {
    background: var(--surface-3);
  }
  &.status-deleting {
    background: var(--danger-surface);
  }
}

// The whole square is the touch target, not just the box
.select-file {
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  align-self: stretch;
  width: 52px;
  cursor: pointer;
}

input[type="checkbox"] {
  appearance: none;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  border: 1.5px solid var(--text-muted);
  border-radius: var(--radius-sm);
  cursor: pointer;
  &:checked {
    background: var(--accent);
    border-color: var(--accent);
    &::before {
      content: "";
      width: 5px;
      height: 10px;
      margin-top: -2px;
      border: solid var(--on-accent);
      border-width: 0 2px 2px 0;
      transform: rotate(45deg);
    }
  }
}

.busy {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  padding: 0 var(--space-3);
  font-size: var(--text-sm);
  color: var(--text-muted);
}

.file-main {
  flex: 1;
  min-width: 0;
  padding: var(--space-2) 0;
  cursor: pointer;
  &:focus-visible {
    outline-offset: -2px;
  }
}

.listened {
  display: block;
  height: 3px;
  margin-top: 6px;
  background: var(--surface-3);
  border-radius: var(--radius-full);
  overflow: hidden;
  span {
    display: block;
    height: 100%;
    background: var(--accent);
  }
}

// Two lines: what tells two files apart is often at the end of the name
.file-name {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow: hidden;
  font-size: 0.9375rem;
  line-height: 1.35;
  white-space: normal;
  overflow-wrap: anywhere;
  &.completed {
    color: var(--text-muted);
  }
}

.details {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 2px var(--space-2);
  margin-top: 2px;
  font-size: var(--text-xs);
  font-variant-numeric: tabular-nums;
  color: var(--text-muted);
}

.completed-icon {
  display: inline-flex;
  color: var(--accent);
}

@media (hover: hover) {
  .file-row:not(.active):not(.selected):hover {
    background: var(--surface-2);
  }
}
</style>
