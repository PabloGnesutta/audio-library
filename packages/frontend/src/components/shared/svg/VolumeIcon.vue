<template>
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">
    <path fill="currentColor" :d="path" />
  </svg>
</template>

<script>
const SPEAKER = 'M3 9v6h4l5 5V4L7 9H3z';
const LOW = 'M16.5 12c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02z';
const HIGH =
  'M14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z';
const MUTED =
  'M21 9.4 19.6 8 17.5 10.1 15.4 8 14 9.4l2.1 2.1L14 13.6l1.4 1.4 2.1-2.1 2.1 2.1 1.4-1.4-2.1-2.1z';

export default {
  props: { volume: { type: Number, default: 1 } },
  computed: {
    path() {
      if (this.volume === 0) return SPEAKER + MUTED;
      return this.volume < 0.5 ? SPEAKER + LOW : SPEAKER + LOW + HIGH;
    },
  },
};
</script>
