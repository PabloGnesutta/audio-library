<template>
  <div class="playback-rate select-none">
    <button type="button" class="step" aria-label="Slower" @click="speedDown">
      &minus;
    </button>
    <button
      type="button"
      class="value"
      title="Playback speed (click to reset)"
      @click="resetPlaybackRate"
    >
      {{ playbackRate }}x
    </button>
    <button type="button" class="step" aria-label="Faster" @click="speedUp">
      &plus;
    </button>
  </div>
</template>

<script>
export default {
  name: "PlaybackRateSelect",
  props: {
    playbackRate: { type: Number, default: 1 },
  },
  methods: {
    speedUp() {
      this.$emit("speedUp");
    },
    speedDown() {
      this.$emit("speedDown");
    },
    resetPlaybackRate() {
      this.$emit("resetPlaybackRate");
    },
  },
};
</script>

<style lang="scss" scoped>
.playback-rate {
  display: flex;
  background: var(--surface-2);
  border-radius: var(--radius-full);
}

button {
  height: var(--tap);
  color: var(--text);
  background: transparent;
  border: none;
  border-radius: var(--radius-full);
  cursor: pointer;
  &:hover {
    background: var(--surface-3);
  }
}

.step {
  width: var(--tap);
  font-size: var(--text-lg);
  color: var(--text-muted);
}

.value {
  min-width: 52px;
  font-size: var(--text-sm);
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}
</style>
