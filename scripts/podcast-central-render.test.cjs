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
      export { planningYearForDate, quarterlySeasons, defaultEpisodeGoal, buildSeasonSlots } from './src/components/admin/PodcastSeasonPlan';
      export { normalizeTakeMime } from './src/components/admin/PodcastEpisodeTakes';
      export { recordingExtension } from './src/components/admin/PodcastRecordingRoom';
      export { youtubeVideoId } from './src/components/admin/PodcastReleasePrep';
      export const render = (show, permitted, ideas = []) => renderToStaticMarkup(
        <Studio show={show} ideas={ideas} canReviewSubmissions={permitted} onBack={() => {}} onCreatePlannedEpisode={async () => null} onAssignEpisode={async () => false} onSaveEpisode={async () => false} />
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
const { render, youtubeVideoId, recordingExtension, planningYearForDate, quarterlySeasons, defaultEpisodeGoal, buildSeasonSlots } = compiled.exports;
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

test('all shows have a four-quarter season plan with a three-episode starting target', () => {
  const html = render({ key: 'press-play', name: 'Press Play Podcast', owner: 'Press Play' }, true);
  assert.match(html, /Season &amp; episode plan/);
  assert.match(html, /Season 1/);
  assert.match(html, /Season 4/);
  assert.match(html, /0 of 3 planned episodes/);
  assert.match(html, /Recording episode/);
  assert.match(html, /Take name/);
  assert.equal(quarterlySeasons.length, 4);
  assert.equal(defaultEpisodeGoal, 3);
  assert.equal(planningYearForDate(new Date('2026-12-04T23:00:00Z')), 2027);
  assert.equal(planningYearForDate(new Date('2026-08-04T23:00:00Z')), 2026);
});
test('import keeps a WebM test audio file in the explicitly chosen audio track type', () => {
  const { normalizeTakeMime } = compiled.exports;
  assert.deepEqual(normalizeTakeMime('video/webm', 'audio', 'downloaded-test.webm'), { type: 'audio/webm', extension: 'webm' });
  assert.equal(normalizeTakeMime('application/pdf', 'audio', 'not-a-take.pdf'), null);
});

test('owner can edit existing episode details without replacing recorded media', () => {
  const ideas = [{ id: 'fixture', title: 'First episode', concept: 'Notes', status: 'idea' }];
  const html = render(genx, true, ideas);
  assert.match(html, /Edit episode details/);
  assert.match(html, /Named episode recordings/);
  assert.doesNotMatch(render(genx, false, ideas), /Edit episode details/);
});

test('GenX studio includes the exact website banner and a Brand assets section', () => {
  const html = render(genx, true);
  assert.match(html, /href="#podcast-brand-assets"/);
  assert.match(html, /src="\/podcast-brand\/genx-yurstory\/channel-banner\.webp"/);
  assert.match(html, /Download original website banner/);
  assert.match(html, /Upload studio banner/);
  assert.doesNotMatch(render(genx, false), /Upload studio banner/);
});

test('saved slot goal scales without deleting existing episodes', () => {
  const first = { id: 'first', season_slot: 1 };
  const last = { id: 'last', season_slot: 12 };
  assert.equal(buildSeasonSlots(12, [first]).slots.filter((slot) => !slot.episode).length, 11);
  assert.equal(buildSeasonSlots(5, [first]).slots.filter((slot) => !slot.episode).length, 4);
  assert.deepEqual(buildSeasonSlots(5, [first,last]).outside, [{number:12,episode:last}]);
  assert.equal(buildSeasonSlots(12, [first,last]).slots[11].episode, last);
});
test('filled season slots show the four production checks and media link', () => {
  const seasonYear = planningYearForDate();
  const html = render(genx, true, [{id:'filled',title:'Episode detail',status:'idea',season_year:seasonYear,season_quarter:1,season_slot:1}]);
  for (const label of ['Video','Script','Guests','Outreach']) assert.match(html,new RegExp(label+': To do'));
  assert.match(html, /id="podcast-episode-filled"/);
});
