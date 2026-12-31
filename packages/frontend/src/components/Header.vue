<template>
  <div>
    <header class="header">
      <div class="logo">Audio<span class="highlight">Library</span></div>
      <button
        v-if="user.loaded"
        type="button"
        class="header-item icon-btn"
        aria-label="Menu"
        :aria-expanded="menuAbierto"
        @click="toggleMenuHamburguesa"
      >
        <BarsIcon width="24" />
      </button>

      <!-- Menu -->
      <div class="dropdown-menu" :class="{ desplegado: menuAbierto }">
        <div class="user-email">{{ user.email }}</div>
        <label class="dropdown-toggle">
          <span>Autoplay next</span>
          <input
            type="checkbox"
            class="switch"
            v-model="autoplayEnabled"
            @change="onToggleAutoplay"
          />
        </label>
        <label class="dropdown-toggle">
          <span>Play on select</span>
          <input
            type="checkbox"
            class="switch"
            v-model="playOnSelectEnabled"
            @change="onTogglePlayOnSelect"
          />
        </label>
        <hr />
        <button type="button" class="dropdown-item" @click="abrirCambiarPassword">
          Change password
        </button>
        <button type="button" class="dropdown-item" @click="cerrarSesion">
          Logout
        </button>
      </div>
    </header>
    <div v-if="menuAbierto" class="header-backdrop" @click="cerrarMenues"></div>
    <ChangePasswordModal ref="changePasswordModal" />
  </div>
</template>

<script>
import { mapMutations } from "vuex";
import BarsIcon from "@/components/shared/svg/BarsIcon.vue";
import ChangePasswordModal from "@/components/ChangePasswordModal.vue";
import {
  getAutoplayEnabled,
  setAutoplayEnabled,
  getPlayOnSelectEnabled,
  setPlayOnSelectEnabled,
} from "@/helpers/preferences";
export default {
  name: "Header",
  components: { BarsIcon, ChangePasswordModal },
  data() {
    return {
      menuAbierto: false,
      autoplayEnabled: getAutoplayEnabled(),
      playOnSelectEnabled: getPlayOnSelectEnabled(),
    };
  },

  props: {
    user: { type: Object, default: null },
  },

  methods: {
    ...mapMutations({
      logout: "auth/doLogout",
    }),

    cerrarSesion() {
      this.logout();
      this.cerrarMenues();
      this.$router.push({
        path: "/login",
      });
    },

    toggleMenuHamburguesa() {
      this.menuAbierto = !this.menuAbierto;
    },

    cerrarMenues() {
      this.menuAbierto = false;
    },

    abrirCambiarPassword() {
      this.cerrarMenues();
      this.$refs.changePasswordModal.promptChangePassword();
    },

    onToggleAutoplay() {
      setAutoplayEnabled(this.autoplayEnabled);
    },

    onTogglePlayOnSelect() {
      setPlayOnSelectEnabled(this.playOnSelectEnabled);
    },
  },
};
</script>

<style lang="scss" scoped>
.header {
  position: relative;
  z-index: 30;
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: var(--header-height);
  padding: 0 var(--space-1) 0 var(--space-3);
  background: var(--surface-1);
  border-bottom: 1px solid var(--border);
}

.logo {
  user-select: none;
  font-size: var(--text-lg);
  font-weight: 700;
  letter-spacing: -0.02em;
  color: var(--brand-dark);
  .highlight {
    color: var(--brand);
  }
}

.dropdown-menu {
  position: absolute;
  top: calc(100% + var(--space-1));
  right: var(--space-2);
  min-width: 260px;
  max-width: calc(100vw - 2 * var(--space-2));
  padding: var(--space-2);
  background: var(--surface-2);
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  box-shadow: var(--shadow-md);
  visibility: hidden;
  opacity: 0;
  transform: translateY(-8px);
  transition: opacity 0.15s ease-out, transform 0.15s ease-out,
    visibility 0.15s;
  &.desplegado {
    visibility: visible;
    opacity: 1;
    transform: none;
  }
  hr {
    margin: var(--space-2);
    border: none;
    border-top: 1px solid var(--border);
  }
}

.dropdown-item,
.dropdown-toggle {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  min-height: 48px;
  padding: 0 var(--space-3);
  color: var(--text);
  background: transparent;
  border: none;
  border-radius: var(--radius-sm);
  cursor: pointer;
  &:hover {
    background: var(--surface-3);
  }
}

.switch {
  appearance: none;
  position: relative;
  flex-shrink: 0;
  width: 40px;
  height: 24px;
  background: var(--surface-0);
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-full);
  cursor: pointer;
  transition: background-color 0.15s ease-out;
  &::before {
    content: "";
    position: absolute;
    top: 3px;
    left: 3px;
    width: 16px;
    height: 16px;
    background: var(--text-muted);
    border-radius: 50%;
    transition: transform 0.15s ease-out;
  }
  &:checked {
    background: var(--accent);
    border-color: var(--accent);
    &::before {
      background: var(--on-accent);
      transform: translateX(16px);
    }
  }
}

.user-email {
  padding: var(--space-2) var(--space-3);
  font-size: var(--text-sm);
  color: var(--text-muted);
  overflow: hidden;
  text-overflow: ellipsis;
}

.header-backdrop {
  position: fixed;
  inset: 0;
  z-index: 25;
}
</style>
