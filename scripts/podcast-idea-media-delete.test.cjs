const test = require('node:test');
const assert = require('node:assert/strict');
const { buildSync } = require('esbuild');
const { readFileSync } = require('node:fs');
const path = require('node:path');

const entry = buildSync({
  stdin: {
    contents: `
      import React from 'react';
      import { renderToStaticMarkup } from 'react-dom/server';
      import { PodcastIdeaMediaTile } from './src/components/admin/PodcastIdeaMedia';
      export { removeIdeaMedia } from './src/components/admin/podcastIdeaMediaDelete';
      export const renderTile = (item, canDelete, busy = false) => renderToStaticMarkup(
        <PodcastIdeaMediaTile item={item} canDelete={canDelete} busy={busy} deleting={busy} onDelete={() => {}} />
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
const { renderTile, removeIdeaMedia } = compiled.exports;

const video = { id: 'file1', name: 'clip.mp4', path: 'ideas/episode-1/videos/clip.mp4', kind: 'video', signedUrl: 'https://fixture.invalid/video' };
const photo = { id: 'file2', name: 'photo.png', path: 'ideas/episode-1/photos/photo.png', kind: 'photo', signedUrl: 'https://fixture.invalid/photo' };

test('idea media tiles render in-place previews and separate delete controls only for owner admin', () => {
  for (const item of [video, photo]) {
    const html = renderTile(item, true);
    assert.match(html, /<button[^>]*aria-label="Preview /);
    assert.match(html, /aria-haspopup="dialog"/);
    assert.doesNotMatch(html, /target="_blank"|href="https:\/\/fixture\.invalid\//);
    assert.match(html, /<\/button>.*<button[^>]*aria-label="Delete /);
    assert.doesNotMatch(renderTile(item, false), /aria-label="Delete /);
    assert.match(renderTile(item, true, true), /disabled=""/);
  }
  const mediaSource = readFileSync(path.join(__dirname, '../src/components/admin/PodcastIdeaMedia.tsx'), 'utf8');
  assert.match(mediaSource, /<video[^>]+controls playsInline/);
  assert.match(mediaSource, /<DialogClose asChild>[\s\S]*?Back to podcast/);
  for (const file of ['PodcastCentral.tsx', 'PodcastShowStudio.tsx']) {
    const source = readFileSync(path.join(__dirname, '../src/components/admin', file), 'utf8');
    assert.match(source, /<PodcastIdeaMedia[^>]+canDelete=\{canReviewSubmissions\}/);
  }
});

test('cancel, non-owner, other episode, and invalid folder never remove anything', async () => {
  const calls = [];
  const remove = async (paths) => { calls.push(paths); return { data: [{}], error: null }; };
  assert.equal(await removeIdeaMedia('episode-1', video, true, () => false, remove), false);
  await assert.rejects(removeIdeaMedia('episode-1', video, false, () => true, remove), /owner admin/);
  await assert.rejects(removeIdeaMedia('episode-2', video, true, () => true, remove), /current episode/);
  await assert.rejects(removeIdeaMedia('episode-1', {...video, path: 'ideas/episode-1/photos/clip.mp4'}, true, () => true, remove), /current episode/);
  await assert.rejects(removeIdeaMedia('episode-1', {...video, name: '../other.mp4'}, true, () => true, remove), /Invalid/);
  assert.deepEqual(calls, []);
});

test('only the selected object is removed after explicit confirmation', async () => {
  const calls = [];
  for (const item of [video, photo]) {
    assert.equal(await removeIdeaMedia('episode-1', item, true, (message) => {
      assert.match(message, /Permanently delete/);
      assert.ok(message.includes(item.name));
      assert.match(message, /episode and other media will remain/);
      return true;
    }, async (paths) => { calls.push(paths); return { data: [{}], error: null }; }), true);
  }
  assert.deepEqual(calls, [[video.path], [photo.path]]);
});

test('a failed or unconfirmed removal is not reported as successful', async () => {
  await assert.rejects(removeIdeaMedia('episode-1', video, true, () => true, async () => ({ data: null, error: { message: 'permission denied' } })), /permission denied/);
  await assert.rejects(removeIdeaMedia('episode-1', video, true, () => true, async () => ({ data: [], error: null })), /not confirmed/);
});
