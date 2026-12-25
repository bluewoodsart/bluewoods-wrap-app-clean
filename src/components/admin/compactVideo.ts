/** Generate a private upload copy. Never replace the source or silently drop tracks. */
export async function compactVideo(file: File, limit: number, progress: (percent: number) => void) {
  const { Input, Output, BlobSource, ALL_FORMATS, Conversion, Mp4OutputFormat, BufferTarget } = await import('mediabunny');
  const read = (blob: Blob) => new Input({ source: new BlobSource(blob), formats: ALL_FORMATS });
  const input = read(file);
  try {
    const video = await input.getPrimaryVideoTrack();
    const seconds = await input.computeDuration();
    if (!video || !Number.isFinite(seconds) || seconds <= 0) throw new Error('Cannot read video duration.');
    const audio = await input.getAudioTracks();
    const bitrate = Math.min(2400000, Math.floor(limit * 7 / seconds) - audio.length * 128000);
    if (bitrate < 500000) throw new Error('Clip is too long to compress safely. Split it into shorter clips.');
    const w = await video.getDisplayWidth(), h = await video.getDisplayHeight();
    const scale = Math.min(1, 1280 / Math.max(w, h));
    const target = new BufferTarget();
    const output = new Output({ format: new Mp4OutputFormat(), target });
    const job = await Conversion.init({ input, output,
      video: { codec: 'avc', bitrate, width: 2 * Math.round(w * scale / 2),
        height: 2 * Math.round(h * scale / 2), fit: 'contain', forceTranscode: true },
      audio: { codec: 'aac', bitrate: 128000 }
    });
    if (!job.isValid || job.discardedTracks.length) throw new Error('Browser cannot preserve all tracks.');
    job.onProgress = value => progress(Math.floor(value * 100));
    await job.execute();
    if (!target.buffer?.byteLength) throw new Error('No video output.');
    if (target.buffer.byteLength >= file.size) return file;
    const copy = new File([target.buffer], file.name.replace(/\.[^.]+$/, '') + '.mp4', {type: 'video/mp4'});
    const check = read(copy);
    try {
      if (!await check.getPrimaryVideoTrack() || (await check.getAudioTracks()).length !== audio.length ||
          Math.abs(await check.computeDuration() - seconds) > 0.5) throw new Error('Incomplete compressed copy.');
      return copy;
    } finally { check.dispose(); }
  } finally { input.dispose(); }
}
