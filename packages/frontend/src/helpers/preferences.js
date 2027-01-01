import { DEFAULT_SORT_ORDER, isValidSortOrder } from '@/helpers/sort-files';

const AUTOPLAY_KEY = 'autoplayEnabled';
const PLAYBACK_RATE_KEY = 'playbackRate';
const PLAY_ON_SELECT_KEY = 'playOnSelectEnabled';
const FILE_SORT_ORDER_KEY = 'fileSortOrder';

export function getAutoplayEnabled() {
  const stored = localStorage.getItem(AUTOPLAY_KEY);
  return stored === null ? true : stored === 'true';
}

export function setAutoplayEnabled(enabled) {
  localStorage.setItem(AUTOPLAY_KEY, enabled ? 'true' : 'false');
}

export function getPlayOnSelectEnabled() {
  return localStorage.getItem(PLAY_ON_SELECT_KEY) !== 'false';
}

export function setPlayOnSelectEnabled(enabled) {
  localStorage.setItem(PLAY_ON_SELECT_KEY, enabled ? 'true' : 'false');
}

export function getPlaybackRate() {
  const stored = Number(localStorage.getItem(PLAYBACK_RATE_KEY));
  return stored > 0 ? stored : 1;
}

export function setPlaybackRate(rate) {
  localStorage.setItem(PLAYBACK_RATE_KEY, rate);
}

export function getFileSortOrder() {
  const stored = localStorage.getItem(FILE_SORT_ORDER_KEY);
  return isValidSortOrder(stored) ? stored : DEFAULT_SORT_ORDER;
}

export function setFileSortOrder(sortOrder) {
  localStorage.setItem(FILE_SORT_ORDER_KEY, sortOrder);
}
