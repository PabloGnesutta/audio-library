// Duration of a local audio file in seconds, 0 when the browser can't tell.
// Never rejects or hangs: the duration is only used for display and sorting,
// so not knowing it must not block the upload.
export function readAudioDuration(file, timeoutMs = 30000) {
  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const audio = new Audio();

    const finish = (duration) => {
      clearTimeout(timeout);
      audio.onloadedmetadata = null;
      audio.onerror = null;
      URL.revokeObjectURL(objectUrl);
      resolve(Number.isFinite(duration) ? duration : 0);
    };

    const timeout = setTimeout(() => finish(0), timeoutMs);
    audio.onloadedmetadata = () => finish(audio.duration);
    audio.onerror = () => finish(0);
    audio.preload = 'metadata';
    audio.src = objectUrl;
  });
}
