<template>
  <div class="volume">
    <button
      type="button"
      class="mute"
      :aria-label="volume ? 'Mute' : 'Unmute'"
      :title="volume ? 'Mute' : 'Unmute'"
      @click="toggleMute"
    >
      <VolumeIcon :volume="volume" width="20" />
    </button>
    <!-- Without the focus once it's set, so that the player's keys keep working -->
    <input
      type="range"
      class="range"
      min="0"
      max="1"
      step="0.05"
      aria-label="Volume"
      title="Volume (up/down arrow keys)"
      :value="volume"
      :style="{ '--level': volume * 100 + '%' }"
      @input="$emit('change', Number($event.target.value))"
      @pointerup="$event.target.blur()"
    />
  </div>
</template>

<script>
import VolumeIcon from "@/components/shared/svg/VolumeIcon";

export default {
  name: "VolumeSlider",
  components: { VolumeIcon },
  props: {
    volume: { type: Number, default: 1 },
  },
  emits: ["change"],

  data() {
    return { volumeBeforeMute: 1 };
  },

  methods: {
    toggleMute() {
      if (this.volume) this.volumeBeforeMute = this.volume;
      this.$emit("change", this.volume ? 0 : this.volumeBeforeMute);
    },
  },
};
</script>

<style lang="scss" scoped>
.volume {
  display: flex;
  align-items: center;
  height: var(--tap);
  padding-right: var(--space-3);
  background: var(--surface-2);
  border-radius: var(--radius-full);
}

// Phones have their own buttons for it, and iOS doesn't let pages change it
@media (hover: none) {
  .volume {
    display: none;
  }
}

.mute {
  display: flex;
  align-items: center;
  justify-content: center;
  width: var(--tap);
  height: var(--tap);
  color: var(--text);
  background: transparent;
  border: none;
  border-radius: 50%;
  cursor: pointer;
  &:hover {
    background: var(--surface-3);
  }
}

.volume .range[type="range"] {
  appearance: none;
  width: 88px;
  min-height: 0;
  height: 4px;
  padding: 0;
  background: linear-gradient(
    to right,
    var(--accent) var(--level),
    var(--surface-3) var(--level)
  );
  border: none;
  border-radius: var(--radius-full);
  cursor: pointer;
  &::-webkit-slider-thumb {
    appearance: none;
    width: 14px;
    height: 14px;
    background: var(--accent);
    border-radius: 50%;
  }
  &::-moz-range-thumb {
    width: 14px;
    height: 14px;
    background: var(--accent);
    border: none;
    border-radius: 50%;
  }
}
</style>
