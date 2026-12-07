const clipTypes = {
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  m4a: 'audio/mp4',
  webm: 'audio/webm',
  ogg: 'audio/ogg',
} as const;

export const bingoClipMaxBytes = 25 * 1024 * 1024;
export const bingoPrivateBucket = 'bwb-bingo-private-audio';

export function bingoClipType(name: string, bytes: number) {
  const extension = name.split('.').pop()?.toLowerCase() ?? '';
  if (!Object.prototype.hasOwnProperty.call(clipTypes, extension) || bytes <= 0 || bytes > bingoClipMaxBytes) {
    throw new Error('Choose an MP3, WAV, M4A, WebM, or Ogg audio clip up to 25 MB.');
  }
  return { extension, mime: clipTypes[extension as keyof typeof clipTypes] };
}

export function bingoTestWave() {
  const rate = 16000;
  const frames = rate;
  const bytes = new ArrayBuffer(44 + frames * 2);
  const w = new DataView(bytes);
  const text = (offset: number, value: string) => {
    for (let i = 0; i < value.length; i++) w.setUint8(offset + i, value.charCodeAt(i));
  };
  text(0, 'RIFF'); w.setUint32(4, bytes.byteLength - 8, true);
  text(8, 'WAVE'); text(12, 'fmt '); w.setUint32(16, 16, true);
  w.setUint16(20, 1, true); w.setUint16(22, 1, true);
  w.setUint32(24, rate, true); w.setUint32(28, rate * 2, true);
  w.setUint16(32, 2, true); w.setUint16(34, 16, true);
  text(36, 'data'); w.setUint32(40, frames * 2, true);
  for (let i = 0; i < frames; i++) {
    const fade = Math.min(1, i / 300, (frames - i - 1) / 300);
    w.setInt16(44 + i * 2, Math.round(2800 * fade * Math.sin(2 * Math.PI * 440 * i / rate)), true);
  }
  return bytes;
}

export function bingoGuessMatches(guess: string, answer: string) {
  const simplify = (text: string) => text.normalize('NFKD').toLowerCase()
    .replace(/\p{M}/gu, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  const normalized = simplify(answer);
  return !!normalized && simplify(guess) === normalized;
}

export const bingoRecordingMs = 15_000;
export const bingoRecordingMimeTypes = [
  'audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus',
];
export function bingoRecordingExtension(mimeType: string) {
  const mime = mimeType.toLowerCase().split(';')[0].trim();
  return mime === 'audio/webm' ? 'webm' : mime === 'audio/mp4' ? 'm4a' : mime === 'audio/ogg' ? 'ogg' : null;
}
