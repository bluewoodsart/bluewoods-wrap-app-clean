const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { buildSync } = require('esbuild');

const root = path.resolve(__dirname, '..');
const bundled = buildSync({
  stdin: {
    contents: `
      import React from 'react';
      import { renderToStaticMarkup } from 'react-dom/server';
      import Release, { PodcastSocialHandoff } from './src/components/admin/PodcastReleasePrep';
      export { podcastEditBrief } from './src/components/admin/PodcastEditPackage';
      export { podcastSocialComposer, validSocialDestinations } from './src/components/admin/PodcastReleasePrep';
      export const renderHandoff = (destinations, readyLink, episodeTitle) =>
        renderToStaticMarkup(<PodcastSocialHandoff {...{ destinations, readyLink, episodeTitle }} />);
      export const renderPendingRelease = () =>
        renderToStaticMarkup(<Release ideaId="fixture" socialDestinations={[{ name: 'X', url: 'https://x.com/show' }]} />);
    `,
    loader: 'tsx', resolveDir: root,
  },
  alias: { '@/components': path.join(root, 'src/components'), '@/lib': path.join(root, 'src/lib') },
  jsx: 'automatic',
  define: {
    'import.meta.env.VITE_SUPABASE_URL': JSON.stringify('https://fixture.invalid'),
    'import.meta.env.VITE_SUPABASE_ANON_KEY': JSON.stringify('fixture-key'),
  },
  bundle: true, write: false, platform: 'node', format: 'cjs',
}).outputFiles[0].text;
const compiled = { exports: {} };
new Function('require', 'module', 'exports', bundled)(require, compiled, compiled.exports);
const { renderHandoff, renderPendingRelease, validSocialDestinations, podcastSocialComposer } = compiled.exports;
const watch = 'https://www.youtube.com/watch?v=abcdefghijk';

test('accepts HTTPS profile links and removes duplicate or unsafe destinations', () => {
  assert.deepEqual(validSocialDestinations([
    { name: ' X ', url: 'https://x.com/show' },
    { name: 'Duplicate', url: 'https://x.com/show' },
    { name: 'Unsafe', url: 'javascript:alert(1)' },
    { name: 'Credentials', url: 'https://x.com@elsewhere.test/show' },
    { name: 'Insecure', url: 'http://example.test/show' },
  ]), [{ name: 'X', url: 'https://x.com/show' }]);
});

test('hand-off only uses precise supported composer hosts and passes a valid encoded caption/link', () => {
  const post = `Episode title & details\n\n${watch}`;
  const x = new URL(podcastSocialComposer('https://x.com/show', post, watch));
  assert.equal(x.href.split('?')[0], 'https://twitter.com/intent/tweet');
  assert.equal(x.searchParams.get('text'), post);
  const bsky = new URL(podcastSocialComposer('https://bsky.app/profile/show.example', post, watch));
  assert.equal(bsky.pathname, '/intent/compose');
  assert.equal(bsky.searchParams.get('text'), post);
  const facebook = new URL(podcastSocialComposer('https://www.facebook.com/show', post, watch));
  assert.equal(facebook.searchParams.get('u'), watch);
  for (const notComposer of ['https://instagram.com/show', 'https://x.com.other.test/show', 'http://x.com/show', 'not-a-link']) {
    assert.equal(podcastSocialComposer(notComposer, post, watch), null);
  }
});

test('a pending release does not offer sharing before media and watch link are saved', () => {
  assert.doesNotMatch(renderPendingRelease(), /Social handoff|Copy share text/);
});

test('a ready release offers profile selection and reusable post text but opens nothing by default', () => {
  const html = renderHandoff([{ name: 'X', url: 'https://x.com/show' }, { name: 'Instagram', url: 'https://instagram.com/show' }], watch, 'Pilot episode');
  assert.equal((html.match(/type="checkbox"/g) ?? []).length, 2);
  assert.match(html, /Watch: Pilot episode/);
  assert.match(html, /Copy share text/);
  assert.match(html, /Nothing posts from BWB/);
  assert.doesNotMatch(html, /twitter\.com\/intent|href="https:\/\/instagram\.com/);
});

test('a show without social configuration can still copy the watch link and post text', () => {
  const html = renderHandoff([], watch);
  assert.match(html, /No social profiles saved/);
  assert.match(html, /Copy watch link/);
  assert.match(html, /Copy share text/);
});

test('shared release panel offers an edit template, not completed clips or an assigned price', () => {
  const html = renderPendingRelease();
  assert.match(html, /Intro &amp; callout edit package/);
  assert.match(html, /Cold open/);
  assert.match(html, /Free resource/);
  assert.match(html, /Paid offer/);
  assert.match(html, /doesn’t create clips or save the choice/);
  assert.match(html, /Confirm the package price separately/);
});

test('editor brief for any episode pairs a real cold open with exactly one offer', () => {
  const { podcastEditBrief } = compiled.exports;
  const free = podcastEditBrief('Before the Internet', 'free');
  const paid = podcastEditBrief('Before the Internet', 'paid');
  for (const brief of [free, paid]) {
    assert.match(brief, /Episode: Before the Internet/);
    assert.match(brief, /real, standout moment from this episode/);
    assert.equal(brief.split('Back (').length, 2);
  }
  assert.match(free, /Back \(Free resource\): .*\[free resource\]/);
  assert.match(paid, /Back \(Paid offer\): .*\[paid offer\]/);
  assert.doesNotMatch(paid, /free resource/);
});
