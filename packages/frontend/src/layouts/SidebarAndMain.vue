<template>
  <div class="sidebar-and-main" :class="{ 'sidebar-visible': sidebarVisible }">
    <aside class="sidebar">
      <slot name="sidebar" />
    </aside>
    <main class="main">
      <div class="main-content">
        <slot name="main" />
      </div>
    </main>

    <!-- Phones only: the library and the player are one screen each -->
    <nav class="bottom-nav select-none" aria-label="Main">
      <button
        type="button"
        class="nav-item"
        :aria-current="sidebarVisible ? null : 'page'"
        @click="closeSidebar"
      >
        <HeadphonesIcon width="24" />
        Player
      </button>
      <button
        type="button"
        class="nav-item nav-library"
        :aria-current="sidebarVisible ? 'page' : null"
        @click="openSidebar"
      >
        <FolderTreeIcon width="24" height="24" />
        Library
      </button>
    </nav>
  </div>
</template>

<script>
import FolderTreeIcon from "@/components/shared/svg/FolderTreeIcon";
import HeadphonesIcon from "@/components/shared/svg/HeadphonesIcon";
export default {
  name: "SidebarAndMain",
  components: { FolderTreeIcon, HeadphonesIcon },
  data() {
    return {
      sidebarVisible: false,
    };
  },

  methods: {
    openSidebar() {
      this.sidebarVisible = true;
    },

    closeSidebar() {
      this.sidebarVisible = false;
    },
  },
};
</script>

<style lang="scss" scoped>
.sidebar-and-main {
  position: relative;
  height: 100%;
  padding-bottom: var(--bottom-nav-height);
}

.main {
  height: 100%;
  overflow-y: auto;
}

.main-content {
  max-width: 680px;
  margin: 0 auto;
  padding: var(--space-3) var(--space-3) var(--space-5);
}

.sidebar {
  position: absolute;
  inset: 0 0 var(--bottom-nav-height);
  background: var(--surface-1);
}

// Hidden with visibility and not with display: it keeps the scroll position
// of both, and the player needs its width to place the progress bar. No
// z-index or transform here, dialogs opened from within would end up under
// the header.
@media (max-width: 699.98px) {
  .sidebar-and-main:not(.sidebar-visible) .sidebar,
  .sidebar-visible .main {
    visibility: hidden;
  }
}

.bottom-nav {
  position: absolute;
  bottom: 0;
  left: 0;
  right: 0;
  display: flex;
  height: var(--bottom-nav-height);
  padding-bottom: env(safe-area-inset-bottom);
  background: var(--surface-1);
  border-top: 1px solid var(--border);
}

.nav-item {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: var(--space-1);
  font-size: var(--text-xs);
  font-weight: 500;
  color: var(--text-muted);
  background: transparent;
  border: none;
  cursor: pointer;
  &[aria-current] {
    color: var(--accent);
  }
  &:focus-visible {
    outline-offset: -4px;
  }
}

@media (min-width: 700px) {
  .sidebar-and-main {
    display: flex;
  }

  .sidebar {
    position: static;
    flex-shrink: 0;
    width: clamp(300px, 34vw, 400px);
    border-right: 1px solid var(--border);
  }

  .main {
    flex: 1;
    min-width: 0;
  }

  .main-content {
    padding: var(--space-5) var(--space-5) var(--space-6);
  }

  .bottom-nav {
    display: none;
  }
}
</style>
