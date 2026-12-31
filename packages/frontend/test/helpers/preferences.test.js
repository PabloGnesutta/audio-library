import { describe, test, expect, beforeEach } from 'vitest';
import { getFileSortOrder, setFileSortOrder } from '../../src/helpers/preferences';

beforeEach(() => localStorage.clear());

describe('file sort order preference', () => {
  test('is the default order when nothing is stored', () => {
    expect(getFileSortOrder()).toBe('default');
  });

  test('returns what was stored', () => {
    setFileSortOrder('duration-desc');
    expect(getFileSortOrder()).toBe('duration-desc');
  });

  test('ignores an invalid stored value', () => {
    localStorage.setItem('fileSortOrder', 'size-asc');
    expect(getFileSortOrder()).toBe('default');
  });
});
