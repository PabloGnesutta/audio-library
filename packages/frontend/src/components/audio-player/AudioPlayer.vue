<template>
  <div class="audio-player">
    <!-- PROGRESS BAR -->
    <div class="progress select-none">
      <div class="progress-track">
        <div
          class="progress-bar-buffered"
          :style="{ width: bufferedPercentage + '%' }"
        ></div>
        <div
          class="progress-bar-fill"
          :style="{ width: progressPercentage + '%' }"
        ></div>
      </div>

      <!-- Bookmarks -->
      <div v-if="totalDuration" class="bookmarks">
        <div
          v-for="bookmark in bookmarks"
          :key="bookmark._id"
          class="bookmark"
          :class="'bm_' + bookmark._id"
          :style="{ left: percentageOf(bookmark.time) + '%' }"
        ></div>
      </div>

      <!-- Dot -->
      <div
        class="progress-bar-dot"
        :class="{ dragging: dragTime !== null }"
        :style="{ left: progressPercentage + '%' }"
      ></div>

      <!-- The time under the finger or the mouse -->
      <div
        v-if="previewTime !== null"
        class="seek-preview"
        :style="{ '--at': percentageOf(previewTime) + '%' }"
      >
        {{ toHHMMSS(previewTime) }}
      </div>

      <!-- Mouse Interface -->
      <div
        ref="progressBar"
        class="progress-bar-clickable"
        role="slider"
        tabindex="0"
        aria-label="Position (left and right arrows to seek)"
        aria-valuemin="0"
        :aria-valuemax="Math.floor(totalDuration)"
        :aria-valuenow="Math.floor(displayTime)"
        :aria-valuetext="toHHMMSS(displayTime)"
        @pointerdown="onDragStart"
        @pointermove="onHover"
        @pointerleave="hoverTime = null"
      ></div>
    </div>

    <!-- Time Display -->
    <div class="time-row select-none">
      <span class="time pointer" @click="toggleCountType">
        <span v-if="countType === 'COUNTUP'">{{ toHHMMSS(displayTime) }}</span>
        <span v-else
          >-{{ toHHMMSS(Math.max(0, totalDuration - displayTime)) }}</span
        >
      </span>

      <button
        v-if="loadFailed"
        type="button"
        class="time-action retry"
        @click="retry(true)"
      >
        Can't load it. Try again
      </button>
      <span v-else-if="reconnecting" class="player-state" role="status"
        >Reconnecting...</span
      >
      <button
        v-else-if="undoTime !== null"
        type="button"
        class="time-action undo-seek"
        @click="undoSeek"
      >
        Back to {{ toHHMMSS(undoTime) }}
      </button>
      <!-- Goes away by itself with the first click anywhere -->
      <button
        v-else-if="pageFirstInteraction && status === 'PAUSED' && startAt > 0"
        type="button"
        class="time-action resume"
        @click="play"
      >
        Resume at {{ toHHMMSS(startAt) }}
      </button>
      <span v-else-if="waiting" class="player-state" role="status">{{
        loadedData ? 'Buffering...' : 'Loading...'
      }}</span>

      <span class="time total">{{ toHHMMSS(totalDuration) }}</span>
    </div>

    <!-- BUTTONS -->
    <div class="buttons">
      <span
        class="control-icon"
        role="button"
        aria-label="Previous file"
        tabindex="0"
        @click="selectPrevious"
      >
        <PreviousIcon width="22" height="22" />
      </span>

      <span
        class="control-icon"
        :class="{ disabled: !loadedData }"
        role="button"
        :aria-label="`Back ${amountToSkip} seconds`"
        :aria-disabled="!loadedData"
        :tabindex="loadedData ? '0' : '-1'"
        @click="rewind"
      >
        <RewindIcon width="30" height="38" />
        <span class="skip-text">{{ amountToSkip }}</span>
      </span>

      <!-- PLAY/PAUSE: works while loading too, it says what to do next -->
      <span
        class="control-icon play-pause"
        role="button"
        :aria-label="status === 'PAUSED' ? 'Play' : 'Pause'"
        :aria-busy="waiting"
        tabindex="0"
        @click="togglePlayPause"
      >
        <PlayIcon v-if="status === 'PAUSED'" class="play" width="24" />
        <PauseIcon v-else width="22" />
        <Spinner v-if="waiting" class="ring" radius="84" thickness="3" />
      </span>

      <span
        class="control-icon"
        :class="{ disabled: !loadedData }"
        role="button"
        :aria-label="`Forward ${amountToSkip} seconds`"
        :aria-disabled="!loadedData"
        :tabindex="loadedData ? '0' : '-1'"
        @click="forward"
      >
        <ForwardIcon width="30" height="38" />
        <span class="skip-text">{{ amountToSkip }}</span>
      </span>

      <span
        class="control-icon"
        :class="{ disabled: !hasNext }"
        role="button"
        aria-label="Next file"
        :aria-disabled="!hasNext"
        :tabindex="hasNext ? '0' : '-1'"
        @click="selectNext"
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

      <VolumeSlider :volume="volume" @change="setVolume" />
    </div>
  </div>
</template>

<script>
import { mapGetters, mapMutations } from "vuex";
import eventBus from "@/plugins/event-bus";
import Helpers from "@/helpers/helper-functions";
import MediaSession from "@/helpers/media-session";
import {
  getAutoplayEnabled,
  getPlaybackRate,
  setPlaybackRate,
} from "@/helpers/preferences";
import PlaybackRateSelect from "@/components/audio-player/PlaybackRateSelect";
import VolumeSlider from "@/components/audio-player/VolumeSlider";
import RewindIcon from "@/components/shared/svg/RewindIcon.vue";
import PlayIcon from "@/components/shared/svg/PlayIcon.vue";
import PauseIcon from "@/components/shared/svg/PauseIcon.vue";
import ForwardIcon from "@/components/shared/svg/ForwardIcon.vue";
import PreviousIcon from "@/components/shared/svg/PreviousIcon.vue";
import NextIcon from "@/components/shared/svg/NextIcon.vue";
import MoonIcon from "@/components/shared/svg/MoonIcon.vue";

const POSITION_SAVE_INTERVAL_MS = 10000;
// Several skips in a row while paused are saved once
const PAUSED_SAVE_DELAY_MS = 600;
// Shorter waits would only make the spinner flicker
const BUFFERING_DELAY_MS = 250;
// Waiting this long without receiving any data counts as a lost connection
const STALL_TIMEOUT_MS = 15000;
const RETRY_DELAYS_MS = [0, 2000, 5000, 10000, 20000];
const NEXT_FILE_DELAY_MS = 2000;
const UNDO_MIN_JUMP_S = 30;
const UNDO_VISIBLE_MS = 10000;
// A completed file's saved position is almost at its end: start it over
const COMPLETED_TAIL_S = 30;

export default {
  name: "AudioPlayer",
  components: {
    PlaybackRateSelect,
    VolumeSlider,
    PlayIcon,
    PauseIcon,
    RewindIcon,
    ForwardIcon,
    PreviousIcon,
    NextIcon,
    MoonIcon,
  },

  props: {
    audioUrl: { type: String, default: "" },
    fileName: { type: String, default: "" },
    folderName: { type: String, default: "" },
    fileType: { type: String, default: "" },
    // Known before the audio loads, except for old files
    duration: { type: Number, default: 0 },
    startAt: { type: Number, default: 0 },
    completed: { type: Boolean, default: false },
    bookmarks: { type: Array, default: () => [] },
    hasPrevious: { type: Boolean, default: false },
    hasNext: { type: Boolean, default: false },
    // async () => a new url for the same file. They expire after an hour.
    refreshUrl: { type: Function, default: null },
  },
  emits: ["updateCurrentTime", "fileCompleted", "verAnterior", "verSiguiente"],

  data() {
    return {
      AP: null,
      // What's displayed. It's set when seeking, without waiting for the
      // audio to get there.
      position: 0,
      totalDuration: 0,
      bufferedPercentage: 0,
      dragTime: null,
      hoverTime: null,
      undoTime: null,

      loadedData: false,
      buffering: false,
      reconnecting: false,
      loadFailed: false,
      // What the user wants, even while there is nothing to play yet
      playWhenReady: false,
      status: "PAUSED",

      volume: 1,
      volumeStep: 0.1,
      playbackRate: 1,
      amountToSkip: 20,
      countType: "COUNTUP",
      clickTriggers: ["Enter", "Space"],
      lastPositionSaveAt: 0,

      sleepTimerMinutesOptions: [15, 30, 45, 60],
      sleepTimerMinutes: null,
      sleepTimerRemainingSeconds: 0,
      sleepTimerIntervalId: null,
    };
  },

  computed: {
    ...mapGetters(["pageFirstInteraction", "avoidKeyListeners"]),

    displayTime() {
      return this.dragTime ?? this.position;
    },
    progressPercentage() {
      return this.percentageOf(this.displayTime);
    },
    previewTime() {
      return this.dragTime ?? this.hoverTime;
    },
    waiting() {
      return (
        !this.loadFailed &&
        (!this.loadedData || this.buffering || this.reconnecting)
      );
    },

    sleepTimerRemainingDisplay() {
      return this.sleepTimerMinutes
        ? this.toHHMMSS(this.sleepTimerRemainingSeconds)
        : null;
    },
  },

  watch: {
    status: "shareState",
    waiting: "shareState",
    fileName: "updateMediaSession",
    folderName: "updateMediaSession",
    hasNext: "updateMediaSession",
    // The next file waited for a bookmark to be written
    avoidKeyListeners(avoid) {
      if (!avoid && this.nextFileIsWaiting) this.goToNextAfterEnd();
    },
  },

  created() {
    // Not in data(): nothing displays them
    this.loadId = 0;
    this.resumeFrom = 0;
    this.pendingSeek = null;
    this.retries = 0;
    this.failedAt = 0;
    this.lastDataAt = 0;
    this.nextFileIsWaiting = false;
    this.timers = {};
  },

  mounted() {
    document.addEventListener("keydown", this.onKeyDown);
    document.addEventListener("visibilitychange", this.onVisibilityChange);
    window.addEventListener("online", this.onOnline);
    eventBus.$on("setCurrentTime", this.setCurrentTimeOnEvent);
    this.updateMediaSession();
    this.shareState();
  },

  beforeUnmount() {
    this.flushPositionSave();
    document.removeEventListener("keydown", this.onKeyDown);
    document.removeEventListener("visibilitychange", this.onVisibilityChange);
    window.removeEventListener("online", this.onOnline);
    eventBus.$off("setCurrentTime", this.setCurrentTimeOnEvent);
    this.stopDragging();
    this.clearSleepTimerInterval();
    Object.keys(this.timers).forEach(this.clearTimer);
    this.loadId++;
    this.AP?.pause();
    MediaSession.clear();
  },

  methods: {
    ...mapMutations({
      setTotalDurationInStore: "audioPlayer/setTotalDuration",
      setFlooredCurrentTime: "audioPlayer/setFlooredCurrentTime",
      setPlayerState: "audioPlayer/setPlayerState",
    }),

    // Loading

    // A file was chosen but its url isn't here yet. The previous one stops
    // right away, otherwise the controls would still act on it.
    prepare(play = false) {
      this.flushPositionSave();
      this.resetPlayback();
      if (this.AP) {
        this.AP.pause();
        this.AP.removeAttribute("src");
        this.AP.load();
      }
      this.playWhenReady = play;
      this.status = play ? "PLAYING" : "PAUSED";
      this.setDuration(this.duration);
      this.setPosition(this.startAt || 0);
    },

    // The url is here. Play may have been pressed in the meantime.
    init(play = false) {
      const start = this.pendingSeek ?? (this.startAt || 0);
      this.resetPlayback();
      this.playbackRate = getPlaybackRate();
      this.load(this.audioUrl, start, play || this.playWhenReady);
    },

    resetPlayback() {
      this.loadId++;
      this.stopDragging();
      this.cancelNextFile();
      this.clearTimer("retry");
      this.clearTimer("pausedSave");
      this.hideUndo();
      this.hoverTime = null;
      this.pendingSeek = null;
      this.retries = 0;
      this.loadedData = false;
      this.loadFailed = false;
      this.reconnecting = false;
      this.bufferedPercentage = 0;
      this.stopBuffering();
    },

    load(url, start, play) {
      this.loadedData = false;
      this.loadFailed = false;
      this.resumeFrom = start;
      this.setPosition(start);
      // Always the same element: phones only allow playing without a tap (the
      // next file, for example) on one that was already played with a tap.
      if (!this.AP) this.AP = this.createAudio();
      this.AP.volume = this.volume;
      this.AP.src = url;
      this.lastDataAt = Date.now();
      this.updateBuffering();
      if (play) this.play();
    },

    createAudio() {
      const audio = new Audio();
      audio.onerror = this.onError;
      audio.onplay = this.onPlay;
      audio.onpause = this.onPause;
      audio.onended = this.onEnded;
      audio.ontimeupdate = this.onTimeupdate;
      audio.onloadedmetadata = this.onLoadedmetadata;
      audio.ondurationchange = this.onDurationChange;
      audio.onprogress = this.onProgress;
      ["waiting", "seeking", "seeked", "playing", "canplay"].forEach((name) =>
        audio.addEventListener(name, this.updateBuffering)
      );
      return audio;
    },

    onLoadedmetadata() {
      this.setDuration(this.AP.duration);
      let start = this.pendingSeek ?? this.resumeFrom;
      const isSavedPosition = this.pendingSeek === null && !this.reconnecting;
      if (
        isSavedPosition &&
        this.completed &&
        start >= this.totalDuration - COMPLETED_TAIL_S
      ) {
        start = 0;
      }
      this.pendingSeek = null;
      if (start > 0) this.AP.currentTime = start;
      this.AP.playbackRate = this.playbackRate;
      this.setPosition(start);
      this.loadedData = true;
      this.reconnecting = false;
      if (this.playWhenReady && this.AP.paused) this.play();
      this.updateBuffering();
      this.updateMediaPosition();
    },

    // Lost connection

    onError() {
      if (!this.AP?.error) return;
      this.reconnect();
    },

    // Gets a new url, in case it was the old one expiring, and goes on from
    // the same position. It waits longer after each failed attempt.
    reconnect() {
      this.stopBuffering();
      if (!this.reconnecting) this.failedAt = this.position;
      if (!this.refreshUrl || this.retries >= RETRY_DELAYS_MS.length) {
        return this.onLoadFailed();
      }
      this.reconnecting = true;
      this.setTimer("retry", this.reload, RETRY_DELAYS_MS[this.retries++]);
    },

    async reload() {
      const id = this.loadId;
      let url;
      try {
        url = await this.refreshUrl();
      } catch (_err) {
        if (id === this.loadId) this.reconnect();
        return;
      }
      // Another file was opened meanwhile
      if (id !== this.loadId) return;
      this.load(url, this.position, this.playWhenReady);
    },

    onLoadFailed() {
      this.clearTimer("retry");
      this.stopBuffering();
      this.reconnecting = false;
      this.loadedData = false;
      this.loadFailed = true;
      this.playWhenReady = false;
      this.status = "PAUSED";
    },

    retry(play = this.playWhenReady) {
      this.playWhenReady = play;
      this.status = play ? "PLAYING" : "PAUSED";
      this.loadFailed = false;
      this.retries = 0;
      this.reconnect();
    },

    onOnline() {
      if (this.loadFailed || this.reconnecting) this.retry();
    },

    // Buffering

    // Worked out from the state of the audio and not from which event came,
    // whose order changes between browsers.
    updateBuffering() {
      const { AP } = this;
      if (!AP || this.loadFailed) return;
      const stalled =
        !this.loadedData || AP.seeking || (!AP.paused && AP.readyState < 3);
      if (!stalled) return this.stopBuffering();
      if (!this.buffering && !this.timers.buffering) {
        this.setTimer(
          "buffering",
          () => (this.buffering = true),
          BUFFERING_DELAY_MS
        );
      }
      if (!this.timers.stall) this.watchStall();
    },

    watchStall() {
      // Saving data, some browsers don't load anything until it's played
      if (!this.playWhenReady && this.AP.networkState === 1) {
        this.lastDataAt = Date.now();
      }
      const silence = Date.now() - this.lastDataAt;
      if (silence >= STALL_TIMEOUT_MS) return this.reconnect();
      this.setTimer("stall", this.watchStall, STALL_TIMEOUT_MS - silence);
    },

    stopBuffering() {
      this.clearTimer("buffering");
      this.clearTimer("stall");
      this.buffering = false;
      // Counts from when the next wait starts
      this.lastDataAt = Date.now();
    },

    onProgress() {
      this.lastDataAt = Date.now();
      this.updateBuffered();
    },

    // Only what follows the current position: there may be other parts loaded,
    // from before a jump.
    updateBuffered() {
      const ranges = this.AP?.buffered;
      let end = 0;
      for (let i = 0; i < (ranges?.length || 0); i++) {
        if (ranges.start(i) <= this.position + 1 && ranges.end(i) > this.position) {
          end = ranges.end(i);
        }
      }
      this.bufferedPercentage = this.percentageOf(end);
    },

    // Shortcuts

    onKeyDown(e) {
      if (!this.shouldHandleKey(e)) return;

      const code = e.code;
      if (this.clickTriggers.includes(code)) {
        // a held key must not toggle over and over
        if (!e.repeat) {
          if (e.target.classList.contains("control-icon")) {
            e.target.click();
          } else {
            this.togglePlayPause();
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
      // Not loaded: the audio going back to 0 when its file changes
      if (e.target !== this.AP || !this.loadedData) return;

      this.setPosition(e.target.currentTime);
      this.updateBuffered();
      this.updateBuffering();
      if (this.position > this.failedAt + 5) this.retries = 0;

      // By clock and not by number of events, whose rate depends on the browser.
      // Paused: only seeking gets here, and seekTo saves it.
      if (
        this.status === "PLAYING" &&
        Date.now() - this.lastPositionSaveAt >= POSITION_SAVE_INTERVAL_MS
      ) {
        this.savePosition();
      }
    },

    onDurationChange(e) {
      // NaN when the previous file is unloaded
      if (e.target.duration > 0) this.setDuration(e.target.duration);
    },

    onPlay() {
      this.playWhenReady = true;
      this.status = "PLAYING";
      this.lastPositionSaveAt = Date.now();
      this.cancelNextFile();
      this.updateBuffering();
      this.updateMediaPosition();
    },

    // Also when it wasn't us: a phone call, unplugged headphones...
    onPause() {
      if (!this.loadedData || this.reconnecting) return;
      this.playWhenReady = false;
      this.status = "PAUSED";
      this.updateBuffering();
      if (this.AP.currentTime !== this.AP.duration) {
        this.clearTimer("pausedSave");
        this.$emit("updateCurrentTime", {
          currentTime: Math.floor(this.AP.currentTime),
        });
      }
    },

    onEnded(e) {
      const updateTime = Math.floor(e.target.currentTime) - this.amountToSkip;

      this.playWhenReady = false;
      this.status = "PAUSED";
      this.$emit("updateCurrentTime", { currentTime: Math.max(0, updateTime) });
      this.$emit("fileCompleted");

      if (this.hasNext) {
        this.setTimer("nextFile", this.goToNextAfterEnd, NEXT_FILE_DELAY_MS);
      }
    },

    goToNextAfterEnd() {
      // Changing the file would close the bookmark being written
      this.nextFileIsWaiting = this.avoidKeyListeners;
      if (this.nextFileIsWaiting) return;
      this.$emit("verSiguiente", getAutoplayEnabled());
    },

    cancelNextFile() {
      this.clearTimer("nextFile");
      this.nextFileIsWaiting = false;
    },

    // Saving the position

    savePosition() {
      this.lastPositionSaveAt = Date.now();
      this.clearTimer("pausedSave");
      this.$emit("updateCurrentTime", {
        currentTime: Math.floor(this.position),
        silent: true,
      });
    },

    // Before leaving the file, or the app going to the background, from where
    // it may never come back
    flushPositionSave() {
      const pending = this.status === "PLAYING" || this.timers.pausedSave;
      if (this.loadedData && pending) this.savePosition();
    },

    onVisibilityChange() {
      if (document.visibilityState === "hidden") this.flushPositionSave();
    },

    // Buttons

    play() {
      if (this.loadFailed) return this.retry(true);
      this.playWhenReady = true;
      this.status = "PLAYING";
      this.AP?.play()?.catch((err) => {
        // The browser wants a tap first. Other rejections are an interrupted
        // play(), or a loading error that onError takes care of.
        if (err.name === "NotAllowedError") this.pause();
      });
    },

    pause() {
      this.playWhenReady = false;
      this.status = "PAUSED";
      this.cancelNextFile();
      this.AP?.pause();
    },

    togglePlayPause() {
      if (this.status === "PAUSED") this.play();
      else this.pause();
    },

    speedUp() {
      if (this.playbackRate < 4) this.changePlaybackRate(this.playbackRate + 0.25);
    },
    speedDown() {
      if (this.playbackRate > 0.25)
        this.changePlaybackRate(this.playbackRate - 0.25);
    },
    resetPlaybackRate() {
      this.changePlaybackRate(1);
    },
    changePlaybackRate(rate) {
      this.playbackRate = rate;
      if (this.AP) this.AP.playbackRate = rate;
      setPlaybackRate(rate);
      this.updateMediaPosition();
    },

    changeVolume(delta) {
      this.setVolume(Math.round((this.volume + delta) * 100) / 100);
    },
    setVolume(volume) {
      this.volume = Math.min(1, Math.max(0, volume));
      if (this.AP) this.AP.volume = this.volume;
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
          this.pause();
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

    // Like in other players: back to the start first, then to the previous file
    selectPrevious() {
      if (this.hasPrevious && (!this.loadedData || this.position < 3)) {
        this.$emit("verAnterior", this.status === "PLAYING");
      } else {
        this.seekTo(0, { offerUndo: true });
      }
    },

    selectNext() {
      if (!this.hasNext) return;
      this.$emit("verSiguiente", this.status === "PLAYING");
    },

    toggleCountType() {
      this.countType = this.countType === "COUNTDOWN" ? "COUNTUP" : "COUNTDOWN";
    },

    rewind() {
      if (!this.loadedData) return;
      const time = this.AP.currentTime - this.amountToSkip;
      this.seekTo(time <= 1 ? 0 : time);
    },

    forward() {
      if (!this.loadedData) return;
      const time = this.AP.currentTime + this.amountToSkip;
      if (time < this.AP.duration) this.seekTo(time);
    },

    // Seeking

    seekTo(time, { offerUndo = false } = {}) {
      const from = this.position;
      const target = Math.max(0, time);
      this.cancelNextFile();
      this.setPosition(target);
      if (!this.loadedData) {
        this.pendingSeek = target;
        return;
      }
      this.AP.currentTime = target;
      if (offerUndo && Math.abs(target - from) >= UNDO_MIN_JUMP_S) {
        this.showUndo(from);
      }
      this.updateBuffered();
      this.updateBuffering();
      this.updateMediaPosition();
      if (this.status === "PAUSED") {
        this.setTimer("pausedSave", this.savePosition, PAUSED_SAVE_DELAY_MS);
      }
    },

    setCurrentTimeOnEvent(time) {
      this.seekTo(time, { offerUndo: true });
    },

    // After several jumps in a row it goes back to where the first one started
    showUndo(time) {
      this.undoTime ??= time;
      this.setTimer("undo", this.hideUndo, UNDO_VISIBLE_MS);
    },

    hideUndo() {
      this.clearTimer("undo");
      this.undoTime = null;
    },

    undoSeek() {
      const time = this.undoTime;
      this.hideUndo();
      this.seekTo(time);
    },

    // Progress bar: dragging only moves the dot, the audio moves on release

    onDragStart(e) {
      if (!this.loadedData || e.button > 0 || this.dragTime !== null) return;
      this.dragPointerId = e.pointerId;
      this.dragTime = this.timeAt(e.clientX);
      document.addEventListener("pointermove", this.onDrag);
      document.addEventListener("pointerup", this.onDragEnd);
      // The finger went up or down and the browser is scrolling instead
      document.addEventListener("pointercancel", this.onDragCancel);
    },

    onDrag(e) {
      if (e.pointerId !== this.dragPointerId) return;
      this.dragTime = this.timeAt(e.clientX);
    },

    onDragEnd(e) {
      if (e.pointerId !== this.dragPointerId) return;
      // Never the very end: it would finish the file and open the next one
      const time = Math.min(this.dragTime, Math.max(0, this.totalDuration - 1));
      this.stopDragging();
      this.seekTo(time, { offerUndo: true });
    },

    onDragCancel(e) {
      if (e.pointerId === this.dragPointerId) this.stopDragging();
    },

    stopDragging() {
      this.dragTime = null;
      document.removeEventListener("pointermove", this.onDrag);
      document.removeEventListener("pointerup", this.onDragEnd);
      document.removeEventListener("pointercancel", this.onDragCancel);
    },

    onHover(e) {
      if (e.pointerType === "mouse" && this.totalDuration) {
        this.hoverTime = this.timeAt(e.clientX);
      }
    },

    // Measured every time: the width changes when the phone is rotated
    timeAt(clientX) {
      const { left, width } = this.$refs.progressBar.getBoundingClientRect();
      if (!width) return 0;
      const fraction = Math.min(1, Math.max(0, (clientX - left) / width));
      return fraction * this.totalDuration;
    },

    percentageOf(time) {
      if (!this.totalDuration) return 0;
      return Math.min(100, Math.max(0, (time * 100) / this.totalDuration));
    },

    // Shared state

    setPosition(time) {
      this.position = time;
      this.setFlooredCurrentTime(Math.floor(time));
    },

    setDuration(duration) {
      this.totalDuration = Number.isFinite(duration) ? duration : 0;
      this.setTotalDurationInStore(this.totalDuration);
    },

    shareState() {
      this.setPlayerState({
        playing: this.status === "PLAYING",
        waiting: this.waiting,
      });
      MediaSession.setPlaying(this.status === "PLAYING");
    },

    updateMediaSession() {
      MediaSession.setFile({ title: this.fileName, folder: this.folderName });
      MediaSession.setActions({
        play: this.play,
        pause: this.pause,
        seekbackward: this.rewind,
        seekforward: this.forward,
        seekto: ({ seekTime }) => this.seekTo(seekTime),
        previoustrack: this.selectPrevious,
        nexttrack: this.hasNext ? this.selectNext : null,
      });
    },

    updateMediaPosition() {
      MediaSession.setPosition({
        duration: this.totalDuration,
        position: this.position,
        playbackRate: this.playbackRate,
      });
    },

    setTimer(name, callback, delay) {
      this.clearTimer(name);
      this.timers[name] = setTimeout(() => {
        delete this.timers[name];
        callback();
      }, delay);
    },

    clearTimer(name) {
      clearTimeout(this.timers[name]);
      delete this.timers[name];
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

// Swipes that start at the edges of the screen are Android's gesture to go
// back (30px on each side by default), and pages can't turn it off. With the
// page's own margin this leaves the ends of the bar 40px away.
@media (max-width: 699.98px) {
  .progress {
    margin: 0 var(--space-4);
  }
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
  &.dragging {
    width: 24px;
    height: 24px;
  }
}

.progress-bar-clickable {
  position: absolute;
  inset: 0;
  // Sideways drags are for seeking, not for the browser
  touch-action: pan-y;
  border-radius: var(--radius-sm);
  cursor: pointer;
  // The dot sticks out at both ends, and can be grabbed from there too
  &::before {
    content: "";
    position: absolute;
    inset: 0 -12px;
  }
}

.seek-preview {
  position: absolute;
  bottom: calc(50% + 18px);
  // Stays inside of the screen at both ends
  left: clamp(28px, var(--at), calc(100% - 28px));
  transform: translateX(-50%);
  padding: var(--space-1) var(--space-2);
  font-size: var(--text-sm);
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  background: var(--surface-3);
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  pointer-events: none;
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
  // Same width on both sides keeps what's in the middle centered
  min-width: 72px;
  text-align: left;
  font-size: var(--text-sm);
  font-variant-numeric: tabular-nums;
  color: var(--text-muted);
  &.total {
    text-align: right;
  }
}

.time-action {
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

.retry {
  color: var(--danger);
  background: var(--danger-surface);
}

.player-state {
  font-size: var(--text-sm);
  color: var(--text-muted);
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

// Around the button, which still works
.ring {
  position: absolute;
  inset: -6px;
  color: var(--accent);
}

.control-icon.disabled {
  opacity: 0.35;
  cursor: default;
  &:hover {
    background: transparent;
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
</style>
