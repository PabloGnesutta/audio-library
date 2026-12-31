export const DEFAULT_SORT_ORDER = 'default';

export const SORT_ORDER_OPTIONS = [
  { value: DEFAULT_SORT_ORDER, label: 'Default' },
  { value: 'name-asc', label: 'Name A-Z' },
  { value: 'name-desc', label: 'Name Z-A' },
  { value: 'duration-asc', label: 'Shortest' },
  { value: 'duration-desc', label: 'Longest' },
];

// `numeric` puts "Track 2" before "Track 10"; `accent` ignores case only.
const nameCollator = new Intl.Collator(undefined, {
  numeric: true,
  sensitivity: 'accent',
});

export function isValidSortOrder(sortOrder) {
  return SORT_ORDER_OPTIONS.some((option) => option.value === sortOrder);
}

function compareDefault(a, b) {
  if (a.name < b.name) return -1;
  if (a.name > b.name) return 1;
  return 0;
}

function compareNames(a, b) {
  return nameCollator.compare(a.name || '', b.name || '');
}

// Uploads store 0 when the browser couldn't work out the duration, so 0
// counts as missing too.
function hasDuration(file) {
  return Number.isFinite(file.duration) && file.duration > 0;
}

function compareDurations(a, b, direction) {
  const aHasDuration = hasDuration(a);
  const bHasDuration = hasDuration(b);
  // Outside of `direction`, so that missing durations go last both ways.
  if (aHasDuration !== bHasDuration) return aHasDuration ? -1 : 1;
  if (!aHasDuration || a.duration === b.duration) return compareNames(a, b);
  return (a.duration - b.duration) * direction;
}

const comparators = {
  [DEFAULT_SORT_ORDER]: compareDefault,
  'name-asc': compareNames,
  'name-desc': (a, b) => compareNames(b, a),
  'duration-asc': (a, b) => compareDurations(a, b, 1),
  'duration-desc': (a, b) => compareDurations(a, b, -1),
};

// Returns a new array, the one passed in is left untouched.
export function sortFiles(files, sortOrder) {
  const order = isValidSortOrder(sortOrder) ? sortOrder : DEFAULT_SORT_ORDER;
  return [...files].sort(comparators[order]);
}
