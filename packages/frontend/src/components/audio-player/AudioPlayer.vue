<template>
  <div class="audio-player">
    <!-- PROGRESS BAR -->
    <div class="progress select-none">
      <div class="progress-track">
        <div
          class="progress-bar-buffered"
          :style="{ width: progressBarBufferedPercentage + '%' }"
        ></div>
        <div
          class="progress-bar-fill"
          :style="{ width: progressBarFillPercentage + '%' }"
        ></div>
      </div>

      <!-- Bookmarks -->
      <div v-if="!refreshingBookmarks" class="bookmarks">
        <div
          v-for="bookmark in bookmarks"
          :key="bookmark._id"
          :ref="'bm_' + bookmark._id"
          class="bookmark"
          :class="'bm_' + bookmark._id"
          @click="irAMarcador(bookmark)"
        ></div>
      </div>

      <!-- Dot -->
      <div
        class="progress-bar-dot"
        :style="{ left: progressBarFillPercentage + '%' }"
      ></div>

      <!-- Vertical Mark -->
      <div class="progress-bar-vertical-mark hidden">
        <div class="progress-bar-vertical-mark-info">
          {{ timeAtHoverPoint }}
        </div>
      </div>

      <!-- Mouse Interface -->
      <div
        class="progress-bar-clickable"
        tabindex="0"
        aria-label="Position (left and right arrows to seek)"
        @mousedown="onProgressBarMousedown"
        @mousemove="onProgressBarMousemove"
        @mouseleave="onProgressBarMouseleave"
        @mouseover="onProgressBarMouseover"
      ></div>
    </div>

    <!-- Time Display -->
    <div class="time-row select-none">
      <span class="time pointer" @click="toggleCountType">
        <span v-if="countType === 'COUNTUP'">{{ timeElapsed }}</span>
        <span v-else>-{{ timeRemaining }}</span>
      </span>
      <!-- Goes away by itself with the first click anywhere -->
      <button
        v-if="pageFirstInteraction && status === 'PAUSED' && startAt > 0"
        type="button"
        class="resume"
        @click="resumePlayback(true)"
      >
        Resume at {{ toHHMMSS(startAt) }}
      </button>
      <span class="time total">{{ totalDurationDisplay }}</span>
    </div>

    <!-- BUTTONS -->
    <div class="buttons" :class="{ disabled: !loadedData }">
      <span
        class="control-icon"
        role="button"
        aria-label="Previous file"
        :tabindex="loadedData ? '0' : '-1'"
        @click="selectPrevious"
      >
        <PreviousIcon width="22" height="22" />
      </span>

      <span
        class="control-icon"
        role="button"
        :aria-label="`Back ${amountToSkip} seconds`"
        :tabindex="loadedData ? '0' : '-1'"
        @click="rewind"
      >
        <RewindIcon width="30" height="38" />
        <span class="skip-text">{{ amountToSkip }}</span>
      </span>

      <!-- PLAY/PAUSE -->
      <span
        v-if="loadedData"
        class="control-icon play-pause"
        role="button"
        :aria-label="status === 'PAUSED' ? 'Play' : 'Pause'"
        tabindex="0"
        @click="onPlayPauseClick"
      >
        <PlayIcon v-if="status === 'PAUSED'" class="play" width="24" />
        <PauseIcon v-else width="22" />
      </span>
      <span v-else class="control-icon play-pause" aria-label="Loading">
        <Spinner radius="26" thickness="3" />
      </span>

      <span
        class="control-icon"
        role="button"
        :aria-label="`Forward ${amountToSkip} seconds`"
        :tabindex="loadedData ? '0' : '-1'"
        @click="forward"
      >
        <ForwardIcon width="30" height="38" />
        <span class="skip-text">{{ amountToSkip }}</span>
      </span>

      <span
        class="control-icon"
        role="button"
        aria-label="Next file"
        :tabindex="loadedData ? '0' : '-1'"
        @click="selectNext()"
      >
        <NextIcon width="22" height="22" />
      </span>
    </div>

    <!-- SECONDARY CONTROLS -->
    <div class="secondary-controls">
      <PlaybackRateSelect
        :playback-rate="playbackRate"
        @resetPlaybackRate="resetPlaybackRate"
        @speedDown="speedDown"
        @speedUp="speedUp"
      />

      <button
        type="button"
        class="sleep-timer select-none"
        :class="{ active: sleepTimerMinutes }"
        :title="
          sleepTimerMinutes
            ? `Sleep timer: ${sleepTimerRemainingDisplay} remaining (click to change)`
            : 'Set sleep timer'
        "
        @click="cycleSleepTimer"
      >
        <MoonIcon width="16" />
        {{ sleepTimerMinutes ? sleepTimerRemainingDisplay : 'Sleep' }}
      </button>

      <!-- Volume only changes with the up/down keys: show it when it's lowered -->
      <span
        v-if="volume < 1"
        class="volume-level select-none"
        title="Volume (up/down arrow keys)"
        >Vol {{ Math.round(volume * 100) }}%</span
      >
    </div>
  </div>
</template>

<script>
import { mapGetters, mapMutations } from "vuex";
import eventBus from "@/plugins/event-bus";
import Helpers from "@/helpers/helper-functions";
import {
  getAutoplayEnabled,
  getPlaybackRate,
  setPlaybackRate,
} from "@/helpers/preferences";
import PlaybackRateSelect from "@/components/audio-player/PlaybackRateSelect";
import RewindIcon from "@/components/shared/svg/RewindIcon.vue";
import PlayIcon from "@/components/shared/svg/PlayIcon.vue";
import PauseIcon from "@/components/shared/svg/PauseIcon.vue";
import ForwardIcon from "@/components/shared/svg/ForwardIcon.vue";
import PreviousIcon from "@/components/shared/svg/PreviousIcon.vue";
import NextIcon from "@/components/shared/svg/NextIcon.vue";
import MoonIcon from "@/components/shared/svg/MoonIcon.vue";

const POSITION_SAVE_INTERVAL_MS = 10000;

export default {
  name: "AudioPlayer",
  components: {
    PlaybackRateSelect,
    PlayIcon,
    PauseIcon,
    RewindIcon,
    ForwardIcon,
    PreviousIcon,
    NextIcon,
    MoonIcon,
  },

  props: ["audioUrl", "fileName", "fileType", "startAt", "bookmarks"],

  data() {
    return {
      AP: null,
      totalDuration: 0,
      timeElapsed: "0:00",
      timeRemaining: "0:00",
      totalDurationDisplay: "0:00",
      timeAtHoverPoint: "0:00",

      progressBarIsSliding: false,
      progressBarWidth: undefined,
      progressBarFillPercentage: 0,
      progressBarBufferedPercentage: 0,

      loadedData: false,
      pendingAutoplay: false,
      volume: 1,
      volumeStep: 0.1,
      playbackRate: 1,

      amountToSkip: 20,
      status: "PAUSED",
      refreshingBookmarks: false,
      countType: "COUNTUP",

      mostrarModal: false,

      lastPositionSaveAt: 0,
      showNativePlayer: false,

      // showResumeModal: true,
      reanudarReproducción: false,
      clickTriggers: ["Enter", "Space"],

      sleepTimerMinutesOptions: [15, 30, 45, 60],
      sleepTimerMinutes: null,
      sleepTimerRemainingSeconds: 0,
      sleepTimerIntervalId: null,
    };
  },

  computed: {
    ...mapGetters(["pageFirstInteraction", "avoidKeyListeners"]),

    sleepTimerRemainingDisplay() {
      return this.sleepTimerMinutes
        ? this.toHHMMSS(this.sleepTimerRemainingSeconds)
        : null;
    },
  },

  beforeUnmount() {
    document.removeEventListener("keydown", this.onKeyDown);
    this.clearSleepTimerInterval();
  },

  mounted() {
    document.addEventListener("keydown", this.onKeyDown);
    eventBus.$on("setCurrentTime", this.setCurrentTimeOnEvent);
  },

  methods: {
    ...mapMutations({
      setTotalDuration: "audioPlayer/setTotalDuration",
      setFlooredCurrentTime: "audioPlayer/setFlooredCurrentTime",
    }),

    init(autoplay = false) {
      if (this.AP) {
        this.AP.pause();
      }
      this.AP = null;
      this.loadedData = false;
      this.pendingAutoplay = autoplay;
      this.playbackRate = getPlaybackRate();
      this.progressBarFillPercentage = 0;
      this.progressBarBufferedPercentage = 0;

      const audio = new Audio();
      audio.onerror = this.onError;
      audio.onplay = this.onPlay;
      audio.onpause = this.onPause;
      audio.onended = this.onEnded;
      audio.ontimeupdate = this.onTimeupdate;
      audio.onloadeddata = this.onLoadeddata;
      audio.ondurationchange = this.onDurationChange;
      audio.onprogress = this.onProgress;
      audio.type = this.fileType;
      audio.volume = this.volume;
      audio.src = this.audioUrl;
      this.AP = audio;
    },

    resumePlayback(doResume) {
      this.reanudarReproducción = doResume;
      if (doResume) {
        this.$nextTick(() => {
          // null while its url is still being fetched, onLoadeddata plays it then
          this.AP?.play();
        });
      }
    },

    onKeyDown(e) {
      if (!this.shouldHandleKey(e)) return;

      const code = e.code;
      if (this.clickTriggers.includes(code)) {
        // a held key must not toggle over and over
        if (!e.repeat) {
          if (e.target.classList.contains("control-icon")) {
            e.target.click();
          } else {
            this.onPlayPauseClick();
          }
        }
      } else {
        switch (code) {
          case "ArrowLeft":
            this.rewind();
            break;
          case "ArrowRight":
            this.forward();
            break;
          case "ArrowUp":
            this.changeVolume(this.volumeStep);
            break;
          case "ArrowDown":
            this.changeVolume(-this.volumeStep);
            break;
          default:
            return;
        }
      }
      // only for handled keys: avoids scrolling the page
      e.preventDefault();
    },

    shouldHandleKey(e) {
      if (this.avoidKeyListeners || !this.loadedData) return false;
      if (e.defaultPrevented) return false;
      if (e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) return false;
      // ModalBox and FileUpload both render a .backdrop while open
      if (document.querySelector(".backdrop")) return false;

      const usesAnyKey =
        'input, textarea, select, [contenteditable]:not([contenteditable="false"])';
      if (e.target.closest(usesAnyKey)) return false;

      return !(
        this.clickTriggers.includes(e.code) && e.target.closest("button, a[href]")
      );
    },

    // Native audio methods

    onTimeupdate(e) {
      // late event from the previous file's audio
      if (e.target !== this.AP) return;

      const fooredCurrentTime = Math.floor(e.target.currentTime);
      this.setFlooredCurrentTime(fooredCurrentTime);

      this.renderProgress();
      // By clock and not by number of events, whose rate depends on the browser.
      // Paused: only seeking gets here, and it's saved once playback goes on.
      if (
        this.status === "PLAYING" &&
        Date.now() - this.lastPositionSaveAt >= POSITION_SAVE_INTERVAL_MS
      ) {
        this.lastPositionSaveAt = Date.now();
        this.$emit("updateCurrentTime", {
          currentTime: fooredCurrentTime,
          silent: true,
        });
      }
    },

    onDurationChange(e) {
      const duration = e.target.duration;
      if (duration === Infinity) {
        console.log("  Infinity");
      }
      this.totalDuration = duration;
      this.setTotalDuration(duration);
    },

    onLoadeddata(e) {
      this.AP.currentTime = this.startAt;
      this.AP.playbackRate = this.playbackRate;
      this.loadedData = true;

      this.$nextTick(() => {
        this.initProgressBar();

        this.AP.addEventListener("progress", this.progress);
        this.AP.addEventListener("timeupdate", this.timeupdate);

        this.totalDurationDisplay = this.toHHMMSS(this.totalDuration);
        this.positionBookmarks();
        this.renderProgress();
        const shouldAutoplay = this.pendingAutoplay && getAutoplayEnabled();
        this.pendingAutoplay = false;
        if (this.reanudarReproducción || shouldAutoplay) {
          this.AP.play();
        }
      });
    },

    initProgressBar() {
      const progressBarUI = document.querySelector(".progress-bar-clickable");
      this.progressBarWidth = progressBarUI.getBoundingClientRect().width;

      progressBarUI.addEventListener("touchmove", this.onProgressBarMousemove, {
        passive: true,
      });

      progressBarUI.addEventListener(
        "touchstart",
        this.onProgressBarMousedown,
        { passive: false }
      );
    },

    onProgress(e) {
      if (this.progressBarIsSliding) return;
      const el = e.target;
      const bf = el.buffered;
      const duration = el.duration;

      for (let i = 0; i < bf.length; i++) {
        // console.log(bf.start(i));
        const percentage = (bf.end(i) * 100) / duration;
        this.progressBarBufferedPercentage = percentage;
      }
    },

    onPlay() {
      this.status = "PLAYING";
      this.lastPositionSaveAt = Date.now();
    },

    onPause(e, refreshCache = false) {
      this.status = "PAUSED";
      if (this.AP.currentTime !== this.AP.duration)
        this.$emit("updateCurrentTime", {
          currentTime: Math.floor(this.AP.currentTime),
          refreshCache,
        });
    },

    onEnded(e) {
      const updateTime = Math.floor(e.target.currentTime) - this.amountToSkip;

      this.$emit("updateCurrentTime", { currentTime: Math.max(0, updateTime) });
      this.$emit("fileCompleted");

      setTimeout(() => {
        this.selectNext(true);
      }, 2000);
    },

    async onError(e) {
      if (e.target.networkState === 3) {
        this.onPause(e, true);
      }
    },

    // Buttons

    speedUp() {
      if (this.playbackRate < 4) {
        this.playbackRate += 0.25;
        this.AP.playbackRate = this.playbackRate;
        setPlaybackRate(this.playbackRate);
      }
    },
    speedDown() {
      if (this.playbackRate > 0.25) {
        this.playbackRate -= 0.25;
        this.AP.playbackRate = this.playbackRate;
        setPlaybackRate(this.playbackRate);
      }
    },
    resetPlaybackRate() {
      this.playbackRate = 1;
      this.AP.playbackRate = this.playbackRate;
      setPlaybackRate(this.playbackRate);
    },

    changeVolume(delta) {
      const volume = Math.round((this.volume + delta) * 100) / 100;
      this.volume = Math.min(1, Math.max(0, volume));
      this.AP.volume = this.volume;
    },

    // Sleep Timer
    // Intentionally untouched by init() -- it should keep counting down
    // (and still pause playback when it fires) across track changes.

    cycleSleepTimer() {
      const options = this.sleepTimerMinutesOptions;
      if (this.sleepTimerMinutes === null) {
        this.startSleepTimer(options[0]);
        return;
      }

      const nextMinutes = options[options.indexOf(this.sleepTimerMinutes) + 1];
      if (nextMinutes) {
        this.startSleepTimer(nextMinutes);
      } else {
        this.cancelSleepTimer();
      }
    },

    startSleepTimer(minutes) {
      this.clearSleepTimerInterval();
      this.sleepTimerMinutes = minutes;
      this.sleepTimerRemainingSeconds = minutes * 60;
      this.sleepTimerIntervalId = setInterval(() => {
        this.sleepTimerRemainingSeconds--;
        if (this.sleepTimerRemainingSeconds <= 0) {
          if (this.AP) this.AP.pause();
          this.cancelSleepTimer();
        }
      }, 1000);
    },

    cancelSleepTimer() {
      this.clearSleepTimerInterval();
      this.sleepTimerMinutes = null;
      this.sleepTimerRemainingSeconds = 0;
    },

    clearSleepTimerInterval() {
      if (this.sleepTimerIntervalId) {
        clearInterval(this.sleepTimerIntervalId);
        this.sleepTimerIntervalId = null;
      }
    },

    // The first play of the session is the same as choosing to resume
    onPlayPauseClick() {
      if (this.pageFirstInteraction && this.status === "PAUSED") {
        this.resumePlayback(true);
      } else {
        this.togglePlayPause();
      }
    },

    togglePlayPause() {
      if (this.status === "PAUSED") {
        this.AP.play();
      } else {
        this.AP.pause();
      }
    },

    selectPrevious() {
      this.AP.pause();
      if (this.AP.currentTime < 2) {
        this.$emit("verAnterior");
      } else {
        this.AP.currentTime = 0;
        this.AP.play();
      }
    },

    selectNext(auto = false) {
      this.AP.pause();
      this.$emit("verSiguiente", auto);
    },

    toggleCountType() {
      this.countType = this.countType === "COUNTDOWN" ? "COUNTUP" : "COUNTDOWN";
      if (this.countType === "COUNTDOWN") {
        this.renderCountdown();
      } else {
        this.renderCountUp();
      }
    },

    rewind() {
      if (this.AP.currentTime - this.amountToSkip <= 1) this.AP.currentTime = 0;
      else this.AP.currentTime -= this.amountToSkip;
    },

    forward() {
      if (this.AP.currentTime + this.amountToSkip >= this.AP.duration) return;
      this.AP.currentTime += this.amountToSkip;
    },

    // Progress Bar Handlers

    onProgressBarMouseover(e) {
      const verticalMark = document.querySelector(
        ".progress-bar-vertical-mark"
      );
      verticalMark.classList.remove("hidden");
    },

    onProgressBarMouseleave(e) {
      const verticalMark = document.querySelector(
        ".progress-bar-vertical-mark"
      );
      verticalMark.classList.add("hidden");
    },

    onProgressBarMousedown(e) {
      let offsetX = e.offsetX;
      this.progressBarIsSliding = true;

      if (offsetX) this.setCurrentTimeWithMousePos(offsetX);

      document.addEventListener("mousemove", this.slideProgressBar);
      document.addEventListener("touchmove", this.slideProgressBar);
      document.addEventListener("mouseup", this.stopSlideProgressBar);
      // Without these, after dragging with a finger the next tap anywhere
      // would still move the position
      document.addEventListener("touchend", this.stopSlideProgressBar);
      document.addEventListener("touchcancel", this.stopSlideProgressBar);
    },

    // onProgressBarMouseup(e) {
    // this.progressBarIsSliding = false;
    // this.setCurrentTimeWithMousePos(e.offsetX);
    // },

    onProgressBarMousemove(e) {
      let clientX;
      if (e.touches) clientX = e.touches[0].clientX;
      else clientX = e.clientX;

      const xpos = clientX - e.target.getBoundingClientRect().left;

      this.timeAtHoverPoint = this.toHHMMSS(this.timeByMousePosition(xpos));

      this.positionVerticalMarkWithMousePos(xpos);
      // if (this.progressBarIsSliding) {
      //   this.setCurrentTimeWithMousePos(xpos);
      // }
    },

    slideProgressBar(e) {
      const slider = document
        .querySelector(".progress-bar-clickable")
        .getBoundingClientRect();

      let clientX;
      if (e.touches) clientX = e.touches[0].clientX;
      else clientX = e.clientX;

      const xpos = clientX - slider.left;
      this.setCurrentTimeWithMousePos(xpos);
    },

    stopSlideProgressBar(e) {
      this.progressBarIsSliding = false;
      document.removeEventListener("mousemove", this.slideProgressBar);
      document.removeEventListener("touchmove", this.slideProgressBar);
      document.removeEventListener("mouseup", this.stopSlideProgressBar);
      document.removeEventListener("touchend", this.stopSlideProgressBar);
      document.removeEventListener("touchcancel", this.stopSlideProgressBar);
    },

    // Progress Bar Helpers

    setCurrentTimeWithMousePos(xpos) {
      this.AP.currentTime = this.timeByMousePosition(xpos);
      this.setProgressBarWithCurrentTime();
    },

    setProgressBarWithCurrentTime() {
      this.progressBarFillPercentage = Math.round(
        (this.AP.currentTime * 100) / this.totalDuration
      );
    },

    setCurrentTimeOnEvent(time) {
      this.AP.currentTime = time;
      this.setProgressBarWithCurrentTime();
    },

    timeByMousePosition(xpos) {
      const percentage = Math.round((xpos * 100) / this.progressBarWidth);
      return (this.AP.duration / 100) * percentage;
    },

    percentageByMousePos(xpos) {
      let percentage = Math.round((xpos * 100) / this.progressBarWidth);
      if (percentage <= 0) {
        percentage = 0;
      } else if (percentage >= 100) {
        percentage = 100;
      }
      return percentage;
    },

    positionVerticalMarkWithMousePos(xpos) {
      const percentage = this.percentageByMousePos(xpos);
      const verticalMark = document.querySelector(
        ".progress-bar-vertical-mark"
      );
      verticalMark.style.left = percentage + "%";
    },

    renderProgress() {
      this.setProgressBarWithCurrentTime();

      if (this.countType === "COUNTUP") {
        this.renderCountUp();
      } else {
        this.renderCountdown();
      }
    },
    renderCountUp() {
      this.timeElapsed = this.toHHMMSS(this.AP.currentTime);
    },
    renderCountdown() {
      let timeLeft = this.totalDuration - this.AP.currentTime;
      this.timeRemaining = this.toHHMMSS(timeLeft);
    },

    cerrarModal() {
      this.mostrarModal = false;
    },

    positionBookmarks() {
      this.bookmarks.forEach((bm, b) => {
        const ref = this.$refs[`${"bm_" + bm._id}`][0];
        ref.style.left = this.getBookmarkPercentage(bm.time);
      });
    },

    refreshBookmarks() {
      this.refreshingBookmarks = true;
      this.$nextTick(() => {
        this.refreshingBookmarks = false;
        this.$nextTick(() => {
          this.positionBookmarks();
        });
      });
    },

    getBookmarkPercentage(timestamp) {
      const percentage = Math.round((timestamp * 100) / this.AP.duration);
      return percentage + "%";
    },

    irAMarcador(bookmark) {
      this.AP.currentTime = bookmark.time;
      this.renderProgress();
    },

    toHHMMSS: Helpers.toHHMMSS,
  },
};
</script>

<style lang="scss" scoped>
.audio-player {
  margin-top: var(--space-3);
}

// Progress bar

.progress {
  position: relative;
  height: var(--tap);
}

.progress-track,
.bookmarks {
  position: absolute;
  top: 50%;
  left: 0;
  right: 0;
  height: 6px;
  transform: translateY(-50%);
}

.progress-track {
  background: var(--surface-3);
  border-radius: var(--radius-full);
  overflow: hidden;
}

.progress-bar-buffered,
.progress-bar-fill {
  position: absolute;
  height: 100%;
}

.progress-bar-buffered {
  background: rgba(255, 255, 255, 0.16);
}

.progress-bar-fill {
  background: var(--accent);
}

.progress-bar-dot {
  position: absolute;
  top: 50%;
  width: 18px;
  height: 18px;
  transform: translate(-50%, -50%);
  background: var(--accent);
  border: 3px solid var(--surface-0);
  box-sizing: content-box;
  border-radius: 50%;
}

.progress-bar-clickable {
  position: absolute;
  inset: 0;
  // Sideways drags are for seeking, not for the browser
  touch-action: pan-y;
  border-radius: var(--radius-sm);
  cursor: pointer;
}

.progress-bar-vertical-mark {
  position: absolute;
  top: 50%;
  width: 3px;
  height: 18px;
  transform: translate(-50%, -50%);
  background: var(--text);
  border-radius: 2px;
  &.hidden {
    display: none;
  }
}

// Touch screens would leave it behind after every tap
@media (hover: none) {
  .progress-bar-vertical-mark {
    display: none;
  }
}

.progress-bar-vertical-mark-info {
  position: absolute;
  bottom: calc(100% + var(--space-1));
  left: 50%;
  transform: translateX(-50%);
  padding: var(--space-1) var(--space-2);
  font-size: var(--text-xs);
  font-variant-numeric: tabular-nums;
  background: var(--surface-2);
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
}

.bookmark {
  position: absolute;
  top: 50%;
  width: 4px;
  height: 14px;
  transform: translate(-50%, -50%);
  background: var(--brand);
  border-radius: 2px;
  transition: height 100ms ease-out;
  &.highlight {
    height: 26px;
  }
}

// Time

.time-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: 36px;
}

.time {
  // Same width on both sides keeps "Resume" centered
  min-width: 72px;
  text-align: left;
  font-size: var(--text-sm);
  font-variant-numeric: tabular-nums;
  color: var(--text-muted);
  &.total {
    text-align: right;
  }
}

.resume {
  min-height: 36px;
  padding: 0 var(--space-3);
  font-size: var(--text-sm);
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  color: var(--accent);
  background: var(--accent-soft);
  border: none;
  border-radius: var(--radius-full);
  cursor: pointer;
}

// Buttons

.buttons {
  display: flex;
  align-items: center;
  justify-content: space-between;
  max-width: 340px;
  margin: var(--space-3) auto var(--space-4);
}

.control-icon {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 52px;
  height: 52px;
  color: var(--text);
  border-radius: 50%;
  cursor: pointer;
  transition: background-color 0.15s ease-out;
  &:hover {
    background: var(--surface-2);
  }
}

.play-pause {
  width: 72px;
  height: 72px;
  color: var(--on-accent);
  background: var(--accent);
  &:hover {
    background: var(--accent-hover);
  }
  // A triangle looks off when it's centered by its box
  .play {
    margin-left: 4px;
  }
}

.buttons.disabled .control-icon {
  cursor: default;
  &:not(.play-pause) {
    opacity: 0.4;
  }
}

.skip-text {
  position: absolute;
  top: calc(50% + 4px);
  left: 50%;
  transform: translate(-50%, -50%);
  font-size: 0.625rem;
  font-weight: 700;
}

.secondary-controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: var(--space-2);
}

.sleep-timer {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  height: var(--tap);
  padding: 0 var(--space-3);
  font-size: var(--text-sm);
  font-weight: 500;
  font-variant-numeric: tabular-nums;
  color: var(--text);
  background: var(--surface-2);
  border: none;
  border-radius: var(--radius-full);
  cursor: pointer;
  &:hover {
    background: var(--surface-3);
  }
  &.active {
    color: var(--accent);
    background: var(--accent-soft);
  }
}

.volume-level {
  font-size: var(--text-sm);
  color: var(--text-muted);
}
</style>
