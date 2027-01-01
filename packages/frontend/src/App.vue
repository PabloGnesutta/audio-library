<template>
  <div class="app-shell">
    <Header :user="user" />
    <div class="app-view">
      <router-view />
    </div>
    <Toast />
  </div>
</template>

<script>
import { mapGetters, mapMutations } from "vuex";
import Header from "@/components/Header";
import Toast from "@/components/Toast.vue";

export default {
  name: "App",
  components: { Header, Toast },

  computed: {
    ...mapGetters({
      user: "auth/user",
    }),
  },

  created() {
    window.addEventListener("click", this.setFirstInteraction);
  },

  methods: {
    ...mapMutations({
      setPageFirstInteraction: "setPageFirstInteraction",
    }),

    setFirstInteraction() {
      this.setPageFirstInteraction(false);
      window.removeEventListener("click", this.setFirstInteraction);
    },
  },
};
</script>


<style lang="scss" scoped>
// The app fills the screen and each area scrolls on its own, so the header
// and the navigation are always at hand.
.app-shell {
  display: flex;
  flex-direction: column;
  // Pinned to the screen instead of having a height in vh or dvh: on phones
  // that can come out taller than what's visible, with the address bar there,
  // and leave the navigation below the fold. This way the page never scrolls.
  position: fixed;
  inset: 0;
}

.app-view {
  flex: 1;
  min-height: 0;
}
</style>
