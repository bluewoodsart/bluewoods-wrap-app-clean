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
      export const render = (show, permitted) => renderToStaticMarkup(
        <Studio show={show} ideas={[]} canReviewSubmissions={permitted} onBack={() => {}} onStartIdea={() => {}} />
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
const { render } = compiled.exports;
const genx = {
  key: 'genx-yurstory', name: 'GenX YurStory', owner: 'Blue Woods Brands',
  description: 'Test', website: 'https://genxyurstory.com/', intake: { source: 'genx-story-inbox' },
};

test('GenX owner sees the public website and private inbox in one studio', () => {
  const html = render(genx, true);
  assert.match(html, /href="https:\/\/genxyurstory\.com\/"/);
  assert.match(html, /href="#podcast-story-submissions"/);
  assert.match(html, /id="genx-inbox-title"[^>]*>Story Inbox/);
  assert.match(html, /Refresh stories/);
  assert.doesNotMatch(html, /Sample ballot|name="voter-panel"/);
  assert.match(html, /Build next episode/);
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
