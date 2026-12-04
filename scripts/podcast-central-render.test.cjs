const test = require('node:test');
const assert = require('node:assert/strict');
const { buildSync } = require('esbuild');
const path = require('node:path');
const { readFileSync } = require('node:fs');

const entry = buildSync({
  stdin: {
    contents: `
      import React from 'react';
      import { renderToStaticMarkup } from 'react-dom/server';
      import Studio from './src/components/admin/PodcastShowStudio';
      export { recordingExtension } from './src/components/admin/PodcastRecordingRoom';
      export { youtubeVideoId } from './src/components/admin/PodcastReleasePrep';
      export const render = (show, permitted, ideas = []) => renderToStaticMarkup(
        <Studio show={show} ideas={ideas} canReviewSubmissions={permitted} onBack={() => {}} onStartIdea={() => {}} />
      );
    `,
    loader: 'tsx',
    resolveDir: path.resolve(__dirname, '..'),
  },
  jsx: 'automatic',
  define: {
    'import.meta.env.VITE_SUPABASE_URL': JSON.stringify('https://fixture.invalid'),
    'import.meta.env.VITE_SUPABASE_ANON_KEY': JSON.stringify('fixture-key'),
  },
  bundle: true,
  write: false,
  platform: 'node',
  format: 'cjs',
}).outputFiles[0].text;
const compiled = { exports: {} };
new Function('require', 'module', 'exports', entry)(require, compiled, compiled.exports);
const { render, youtubeVideoId, recordingExtension } = compiled.exports;
const genx = {
  key: 'genx-yurstory', name: 'GenX YurStory', owner: 'Blue Woods Brands',
  description: 'Test', youtubeChannel: { handle: '@Genxyurstory', url: 'https://www.youtube.com/@Genxyurstory' }, website: 'https://genxyurstory.com/', intake: { source: 'genx-story-inbox' },
};

test('GenX owner sees the public website and private inbox in one studio', () => {
  const html = render(genx, true);
  assert.match(html, /href="https:\/\/genxyurstory\.com\/"/);
  assert.match(html, /href="#podcast-story-submissions"/);
  assert.match(html, /id="genx-inbox-title"[^>]*>Story Inbox/);
  assert.match(html, /Refresh stories/);
  assert.doesNotMatch(html, /Sample ballot|name="voter-panel"/);
  assert.match(html, /Build next episode/);
  assert.match(html, /href="https:\/\/www.youtube.com\/@Genxyurstory"/);
});

test('a staff viewer does not mount the private inbox', () => {
  const html = render(genx, false);
  assert.match(html, /Open genxyurstory\.com/);
  assert.doesNotMatch(html, /genx-inbox-title|podcast-story-submissions/);
});

test('another show cannot mount the GenX inbox', () => {
  const html = render({ key: 'aw', name: 'A&W', owner: 'BWB', description: '' }, true);
  assert.doesNotMatch(html, /genxyurstory\.com|genx-inbox-title|podcast-story-submissions/);
});

test('the route forwards actual Owner Admin role, not just a signed-in user', () => {
  const selected = readFileSync(path.join(__dirname, '../src/pages/Admin.tsx'), 'utf8');
  assert.match(selected, /canReviewPodcastSubmissions=\{adminUser\.role === 'owner_admin'\}/);
});

test('finished release prep is shown only in owner episode cards', () => {
  const ideas = [{ id: 'fixture', title: 'Test episode', concept: 'Fixture', status: 'idea' }];
  assert.match(render(genx, true, ideas), /Finished video &amp; release/);
  assert.doesNotMatch(render(genx, false, ideas), /Finished video &amp; release/);
});

test('YouTube intake accepts exact supported hosts and canonical video ids only', () => {
  assert.equal(youtubeVideoId('https://www.youtube.com/watch?v=abcdefghijk'), 'abcdefghijk');
  assert.equal(youtubeVideoId('https://youtu.be/abcdefghijk?t=4'), 'abcdefghijk');
  for (const invalid of ['https://youtube.com.example/watch?v=abcdefghijk', 'https://youtube.com@other.example/watch?v=abcdefghijk', 'https://youtu.be/short', 'http://youtu.be/abcdefghijk']) {
    assert.equal(youtubeVideoId(invalid), null);
  }
});

test('the show studio uses a BWB recording room without a Riverside dependency', () => {
  const html = render(genx, true);
  assert.match(html, /BWB Recording Room/);
  assert.match(html, /Record audio/);
  assert.match(html, /Record video/);
  assert.doesNotMatch(html, /riverside/i);
});

test('browser recordings use the correct extension for audio and video', () => {
  assert.equal(recordingExtension('audio/mp4', 'audio'), 'm4a');
  assert.equal(recordingExtension('video/mp4', 'video'), 'mp4');
  assert.equal(recordingExtension('audio/ogg;codecs=opus', 'audio'), 'ogg');
  assert.equal(recordingExtension('video/webm;codecs=vp8,opus', 'video'), 'webm');
});
