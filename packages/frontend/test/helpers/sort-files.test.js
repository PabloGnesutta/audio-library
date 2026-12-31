import { describe, test, expect } from 'vitest';
import { sortFiles } from '../../src/helpers/sort-files';

const names = (files) => files.map((f) => f.name);
const byName = (...list) => list.map((name) => ({ name }));

describe('sortFiles', () => {
  test('default keeps the plain string order the app always had', () => {
    const files = byName('b', 'Track 2', 'a', 'Track 10', 'B');
    expect(names(sortFiles(files, 'default'))).toEqual(['B', 'Track 10', 'Track 2', 'a', 'b']);
  });

  test('falls back to the default order for a missing or unknown order', () => {
    const files = byName('Track 2', 'Track 10');
    expect(names(sortFiles(files))).toEqual(['Track 10', 'Track 2']);
    expect(names(sortFiles(files, 'toString'))).toEqual(['Track 10', 'Track 2']);
  });

  test('sorts names naturally and ignoring case, both ways', () => {
    const files = byName('Track 10', 'beta', 'track 2', 'Alpha', 'Track 1');
    const ascending = ['Alpha', 'beta', 'Track 1', 'track 2', 'Track 10'];
    expect(names(sortFiles(files, 'name-asc'))).toEqual(ascending);
    expect(names(sortFiles(files, 'name-desc'))).toEqual([...ascending].reverse());
  });

  test('sorts by duration, with unknown durations last both ways', () => {
    const files = [
      { name: 'zero', duration: 0 },
      { name: 'long', duration: 300 },
      { name: 'missing' },
      { name: 'short', duration: 9 },
      { name: 'empty', duration: null },
      { name: 'medium', duration: 40 },
    ];
    const unknown = ['empty', 'missing', 'zero'];
    expect(names(sortFiles(files, 'duration-asc'))).toEqual(['short', 'medium', 'long', ...unknown]);
    expect(names(sortFiles(files, 'duration-desc'))).toEqual(['long', 'medium', 'short', ...unknown]);
  });

  test('breaks duration ties by name', () => {
    const files = [
      { name: 'Track 10', duration: 5 },
      { name: 'Track 2', duration: 5 },
    ];
    expect(names(sortFiles(files, 'duration-asc'))).toEqual(['Track 2', 'Track 10']);
    expect(names(sortFiles(files, 'duration-desc'))).toEqual(['Track 2', 'Track 10']);
  });

  test('does not mutate the array it is given', () => {
    const files = byName('b', 'a');
    sortFiles(files, 'name-asc');
    expect(names(files)).toEqual(['b', 'a']);
  });
});
