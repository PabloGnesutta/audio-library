<template>
  <div class="mini-player">
    <div class="mini-progress" :style="{ width: percentage + '%' }"></div>
    <button type="button" class="open" @click="$emit('open')">
      <span class="name">{{ fileName }}</span>
      <span class="time">
        {{ toHHMMSS(currentTime) }} / {{ toHHMMSS(totalDuration) }}
      </span>
    </button>
    <button
      type="button"
      class="toggle"
      :aria-label="playing ? 'Pause' : 'Play'"
      :aria-busy="waiting"
      @click="$emit('toggle')"
    >
      <PauseIcon v-if="playing" width="14" />
      <PlayIcon v-else class="play" width="15" />
      <Spinner v-if="waiting" class="ring" radius="44" />
    </button>
  </div>
</template>

<script>
import { mapGetters } from "vuex";
import Helpers from "@/helpers/helper-functions";
import PlayIcon from "@/components/shared/svg/PlayIcon";
import PauseIcon from "@/components/shared/svg/PauseIcon";

// What's playing, while the library covers the player on phones
export default {
  name: "MiniPlayer",
  components: { PlayIcon, PauseIcon },
  props: {
    fileName: { type: String, default: "" },
  },
  emits: ["open", "toggle"],

  computed: {
    ...mapGetters({
      playing: "audioPlayer/playing",
      waiting: "audioPlayer/waiting",
      currentTime: "audioPlayer/flooredCurrentTime",
      totalDuration: "audioPlayer/totalDuration",
    }),
    percentage() {
      if (!this.totalDuration) return 0;
      return Math.min(100, (this.currentTime * 100) / this.totalDuration);
    },
  },

  methods: { toHHMMSS: Helpers.toHHMMSS },
};
</script>

<style lang="scss" scoped>
.mini-player {
  position: relative;
  display: flex;
  align-items: center;
  height: 100%;
  padding-right: var(--space-3);
  background: var(--surface-2);
  border-top: 1px solid var(--border);
}

.mini-progress {
  position: absolute;
  top: -1px;
  left: 0;
  height: 2px;
  background: var(--accent);
}

.open {
  flex: 1;
  min-width: 0;
  height: 100%;
  padding: 0 var(--space-3);
  text-align: left;
  color: var(--text);
  background: transparent;
  border: none;
  cursor: pointer;
  &:focus-visible {
    outline-offset: -4px;
  }
}

.name,
.time {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.name {
  font-size: var(--text-sm);
  font-weight: 600;
}

.time {
  font-size: var(--text-xs);
  font-variant-numeric: tabular-nums;
  color: var(--text-muted);
}

.toggle {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  width: var(--tap);
  height: var(--tap);
  color: var(--accent);
  background: var(--accent-soft);
  border: none;
  border-radius: 50%;
  cursor: pointer;
}

.play {
  margin-left: 2px;
}

.ring {
  position: absolute;
  inset: 0;
}
</style>
