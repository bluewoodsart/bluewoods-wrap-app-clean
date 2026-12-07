const assert = require('node:assert/strict');
const test = require('node:test');
const { buildSync } = require('esbuild');
const built = buildSync({ entryPoints: ['src/components/admin/bingoAudio.ts'], bundle: true,
  platform: 'node', format: 'cjs', write: false }).outputFiles[0].text;
const unit = { exports: {} };
new Function('require', 'module', 'exports', built)(require, unit, unit.exports);
const { bingoClipType, bingoClipMaxBytes, bingoTestWave } = unit.exports;

test('normalizes three supported audio types and enforces the upload limit', () => {
  assert.deepEqual(bingoClipType('test.MP3', 1), { extension: 'mp3', mime: 'audio/mpeg' });
  assert.equal(bingoClipType('test.wav', bingoClipMaxBytes).mime, 'audio/wav');
  assert.equal(bingoClipType('test.m4a', 1024).mime, 'audio/mp4');
  for (const [name, bytes] of [['bad.exe', 1], ['bad.constructor', 1], ['x.wav', 0], ['x.wav', bingoClipMaxBytes + 1]]) {
    assert.throws(() => bingoClipType(name, bytes), /Choose an MP3/);
  }
});

test('generates a short audible, mono PCM sample with a valid WAV header', () => {
  const wav = Buffer.from(bingoTestWave());
  assert.equal(wav.toString('ascii', 0, 4), 'RIFF');
  assert.equal(wav.readUInt32LE(4), wav.length - 8);
  assert.equal(wav.toString('ascii', 8, 12), 'WAVE');
  assert.equal(wav.readUInt16LE(20), 1);
  assert.equal(wav.readUInt16LE(22), 1);
  assert.equal(wav.readUInt32LE(24), 16000);
  assert.equal(wav.readUInt16LE(34), 16);
  assert.equal(wav.readUInt32LE(40), 32000);
  assert.ok(Math.abs(wav.readInt16LE(44 + 2 * 502)) > 500);
});

test('keeps the project backend behind the existing owner tab and leaves the player independent', () => {
  const fs = require('node:fs');
  const admin = fs.readFileSync('src/pages/Admin.tsx', 'utf8');
  assert.match(admin, /adminUser\.role === 'owner_admin' && <TabsContent value="projects"[\s\S]+selectedProject === 'bingobeat'[\s\S]+<BingoBeatLibrary/);
  assert.doesNotMatch(fs.readFileSync('src/pages/MusicBingo.tsx', 'utf8'), /bwb_bingo_song_drafts|bwb-bingo-private-audio/);
});

test('routes browser microphone containers and ignores case, accents and punctuation in guesses', () => {
  const { bingoRecordingExtension, bingoGuessMatches, bingoRecordingMs } = unit.exports;
  assert.equal(bingoRecordingExtension('audio/webm;codecs=opus'), 'webm');
  assert.equal(bingoRecordingExtension('audio/mp4;codecs=mp4a.40.2'), 'm4a');
  assert.equal(bingoRecordingExtension('audio/ogg'), 'ogg');
  assert.equal(bingoRecordingExtension('video/mp4'), null);
  assert.equal(bingoRecordingMs, 15000);
  assert.equal(bingoGuessMatches(' BÉYONCÉ -- Test! ', 'beyonce test'), true);
  assert.equal(bingoGuessMatches('any guess', ''), false);
  assert.equal(bingoGuessMatches('almost', 'almost there'), false);
});
