// The lock screen, notification and headphone controls. Not every browser has
// them, nor every action, so nothing here may fail because of that.
const session = () =>
  typeof navigator === 'undefined' ? null : navigator.mediaSession;

const ACTIONS = [
  'play',
  'pause',
  'seekbackward',
  'seekforward',
  'seekto',
  'previoustrack',
  'nexttrack',
];

const ICONS = [192, 512].map((size) => ({
  src: `${import.meta.env.BASE_URL}icons/pwa-${size}.png`,
  sizes: `${size}x${size}`,
  type: 'image/png',
}));

export default {
  setFile({ title, folder }) {
    if (!session() || typeof MediaMetadata === 'undefined') return;
    session().metadata = new MediaMetadata({
      title,
      artist: folder || 'Audio Library',
      album: 'Audio Library',
      artwork: ICONS,
    });
  },

  // { [action]: handler }, a null handler hides its button
  setActions(handlers) {
    if (!session()) return;
    ACTIONS.forEach((action) => {
      try {
        session().setActionHandler(action, handlers[action] || null);
      } catch (_err) {
        // this browser doesn't know the action
      }
    });
  },

  setPlaying(playing) {
    if (session()) session().playbackState = playing ? 'playing' : 'paused';
  },

  setPosition({ duration, position, playbackRate }) {
    if (!session()?.setPositionState || !(duration > 0)) return;
    session().setPositionState({
      duration,
      playbackRate,
      position: Math.min(position, duration),
    });
  },

  clear() {
    if (!session()) return;
    session().metadata = null;
    session().playbackState = 'none';
    this.setActions({});
  },
};
