<template>
  <div class="toasts">
    <transition-group name="slide" tag="ul" mode="out-in">
      <li
        v-for="(message, index) in messages"
        :key="message.id"
        class="toast"
        :class="{ success: message.success }"
      >
        <span> {{ message.text }} </span>
        <span class="close-icon" @click="closeToast(index)">&times;</span>
      </li>
    </transition-group>
  </div>
</template>

<script>
import eventBus from '@/plugins/event-bus';
export default {
  name: 'Toast',
  data() {
    return {
      toastDuration: 6000,
      idCount: 0,
      messages: [],
    };
  },
  mounted() {
    eventBus.$on('push_toast', this.onPushToast);
  },
  methods: {
    onPushToast({ msg, success }) {
      const msgObj = {
        text: msg,
        id: ++this.idCount,
        success: success || false,
      };

      this.messages.unshift(msgObj);

      setTimeout(() => {
        const index = this.messages.findIndex((m) => m.id === msgObj.id);
        this.messages.splice(index, 1);
      }, this.toastDuration);

      success ? console.log(msg) : console.warn(msg);
    },

    closeToast(index) {
      this.messages.splice(index, 1);
    },
  },
};
</script>

<style lang="scss" scoped>
.toasts {
  position: fixed;
  bottom: calc(
    var(--bottom-nav-height) + var(--mini-player-height) + var(--space-3)
  );
  left: var(--space-3);
  right: var(--space-3);
  z-index: 999;
  max-width: 420px;
  pointer-events: none;
  ul {
    list-style: none;
  }
}

.toast {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  min-height: 52px;
  margin-top: var(--space-2);
  padding: var(--space-2) var(--space-2) var(--space-2) var(--space-3);
  font-size: var(--text-sm);
  overflow-wrap: anywhere;
  background: var(--danger-surface);
  border: 1px solid var(--border);
  border-left: 4px solid var(--danger);
  border-radius: var(--radius-md);
  box-shadow: var(--shadow-md);
  pointer-events: auto;
  &.success {
    background: var(--surface-2);
    border-left-color: var(--accent);
  }
  .close-icon {
    padding: 0 var(--space-2);
    font-size: var(--text-xl);
    line-height: 1;
    cursor: pointer;
  }
}

.slide-enter-active,
.slide-leave-active {
  transition: transform 250ms ease-out, opacity 250ms ease-out;
}

.slide-enter-from,
.slide-leave-to {
  opacity: 0;
  transform: translateY(16px);
}
</style>
