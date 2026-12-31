<template>
  <div class="backdrop" @click.self="onClickBackdrop">
    <div
      class="backdrop-content"
      role="dialog"
      aria-modal="true"
      :aria-label="title"
      :style="{ maxWidth, maxHeight }"
    >
      <div class="top">
        <h3 class="title">{{ title }}</h3>
        <button
          type="button"
          class="close-icon icon-btn"
          aria-label="Close"
          @click="cerrarModal"
        >
          &times;
        </button>
      </div>

      <slot>
        <!-- Content -->
      </slot>
    </div>
  </div>
</template>

<script>
export default {
  props: {
    title: { type: String, default: 'Modal' },
    evitarCierre: { type: Boolean, default: true },
    maxWidth: { type: String, default: '700px' },
    maxHeight: { type: String, default: '90vh' },
  },
  mounted() {
    document.addEventListener('keyup', this.handleEscape);
  },
  beforeUnmount() {
    document.removeEventListener('keyup', this.handleEscape);
  },
  methods: {
    cerrarModal() {
      document.removeEventListener('keyup', this.handleEscape);
      this.$emit('cerrarModal');
    },
    onClickBackdrop() {
      if (this.evitarCierre) return;
      this.cerrarModal();
    },
    handleEscape({ keyCode }) {
      if (keyCode === 27) this.cerrarModal();
    },
  },
};
</script>

<style lang="scss" scoped>
.backdrop {
  position: fixed;
  inset: 0;
  z-index: 100;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: var(--space-3);
  background: rgba(0, 0, 0, 0.65);
}

.backdrop-content {
  width: 100%;
  padding: var(--space-3) var(--space-4) var(--space-4);
  overflow-y: auto;
  white-space: normal;
  color: var(--text);
  background: var(--surface-2);
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-lg);
}

.top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
  margin-bottom: var(--space-3);
}

.title {
  min-width: 0;
  font-size: var(--text-lg);
  font-weight: 600;
  letter-spacing: -0.01em;
  overflow-wrap: anywhere;
}

.close-icon {
  margin-right: calc(-1 * var(--space-2));
  font-size: var(--text-xl);
}
</style>
