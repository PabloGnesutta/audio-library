
export default {
  namespaced: true,

  state: {
    totalDuration: 0,
    flooredCurrentTime: 0,
    playing: false,
    // Loading, buffering or reconnecting
    waiting: false,
  },

  getters: {
    totalDuration: state => state.totalDuration,
    flooredCurrentTime: state => state.flooredCurrentTime,
    playing: state => state.playing,
    waiting: state => state.waiting,
  },

  mutations: {
    setTotalDuration: (state, payload) => {
      state.totalDuration = payload;
    },
    setFlooredCurrentTime: (state, payload) => {
      state.flooredCurrentTime = payload;
    },
    setPlayerState: (state, { playing, waiting }) => {
      state.playing = playing;
      state.waiting = waiting;
    },
  },

  actions: {
  },

};
