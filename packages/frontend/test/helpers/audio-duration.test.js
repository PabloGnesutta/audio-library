import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';
import { readAudioDuration } from '../../src/helpers/audio-duration';

let audio;

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('Audio', function () {
    audio = this;
  });
  URL.createObjectURL = vi.fn(() => 'blob:x');
  URL.revokeObjectURL = vi.fn();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  delete URL.createObjectURL;
  delete URL.revokeObjectURL;
});

describe('readAudioDuration', () => {
  test('resolves with the duration and releases the object URL', async () => {
    const result = readAudioDuration({});
    audio.duration = 12.5;
    audio.onloadedmetadata();
    expect(await result).toBe(12.5);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:x');
  });

  test.each([Infinity, NaN])('resolves with 0 when the duration is %s', async (duration) => {
    const result = readAudioDuration({});
    audio.duration = duration;
    audio.onloadedmetadata();
    expect(await result).toBe(0);
  });

  test('resolves with 0 when the browser cannot read the file', async () => {
    const result = readAudioDuration({});
    audio.onerror();
    expect(await result).toBe(0);
  });

  test('resolves with 0 when the browser never answers', async () => {
    const result = readAudioDuration({}, 1000);
    vi.advanceTimersByTime(1000);
    expect(await result).toBe(0);
  });
});
