<template>
  <button
    ref="trigger"
    type="button"
    class="icon-btn"
    aria-haspopup="menu"
    :aria-expanded="open"
    :aria-label="label"
    :title="label"
    @click.stop="toggle"
  >
    <EllipsisVIcon width="6" />
  </button>

  <!-- In the body, so that no scrolling list clips it -->
  <Teleport to="body">
    <div v-if="open" class="menu-backdrop" @click.stop="close" @wheel="close">
      <div
        ref="menu"
        class="menu"
        role="menu"
        :style="position"
        @keydown.esc.stop="closeAndFocus"
      >
        <button
          v-for="action in actions"
          :key="action.name"
          type="button"
          role="menuitem"
          class="menu-item"
          :class="{ danger: action.danger }"
          @click.stop="select(action)"
        >
          <component :is="action.icon" width="16" />
          {{ action.label }}
        </button>
      </div>
    </div>
  </Teleport>
</template>

<script>
import EllipsisVIcon from '@/components/shared/svg/EllipsisVIcon';

const ITEM_HEIGHT = 48;

export default {
  name: 'ActionMenu',
  components: { EllipsisVIcon },
  props: {
    label: { type: String, default: 'More actions' },
    // [{ name, label, icon, danger }]
    actions: { type: Array, required: true },
  },
  emits: ['select'],

  data() {
    return { open: false, position: {} };
  },

  mounted() {
    window.addEventListener('resize', this.close);
  },
  beforeUnmount() {
    window.removeEventListener('resize', this.close);
  },

  methods: {
    toggle() {
      if (this.open) return this.close();
      const rect = this.$refs.trigger.getBoundingClientRect();
      const height = this.actions.length * ITEM_HEIGHT + 24;
      const opensUp = rect.bottom + height > window.innerHeight;
      this.position = {
        right: `${document.documentElement.clientWidth - rect.right}px`,
        ...(opensUp
          ? { bottom: `${window.innerHeight - rect.top}px` }
          : { top: `${rect.bottom}px` }),
      };
      this.open = true;
      this.$nextTick(() => this.$refs.menu.querySelector('button').focus());
    },

    close() {
      this.open = false;
    },

    closeAndFocus() {
      this.close();
      this.$refs.trigger.focus();
    },

    select(action) {
      this.close();
      this.$emit('select', action.name);
    },
  },
};
</script>

<style lang="scss" scoped>
.menu-backdrop {
  position: fixed;
  inset: 0;
  z-index: 90;
}

.menu {
  position: fixed;
  min-width: 180px;
  padding: var(--space-1);
  background: var(--surface-2);
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  box-shadow: var(--shadow-md);
}

.menu-item {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  width: 100%;
  height: 48px;
  padding: 0 var(--space-3);
  color: var(--text);
  text-align: left;
  background: transparent;
  border: none;
  border-radius: var(--radius-sm);
  cursor: pointer;
  &:hover,
  &:focus-visible {
    outline: none;
    background: var(--surface-3);
  }
  &.danger {
    color: var(--danger);
  }
}
</style>
