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
