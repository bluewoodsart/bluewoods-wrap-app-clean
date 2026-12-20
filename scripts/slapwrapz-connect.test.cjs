const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const { outputText } = ts.transpileModule(fs.readFileSync('src/lib/slapWrapzConnect.ts', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
});
const lib = { exports: {} };
new Function('module', 'exports', outputText)(lib, lib.exports);
const { normalizeConnectUrl, normalizeConnectPhone, buildConnectVCard, readConnectSettings, connectEditorLinks, connectPublicRows } = lib.exports;

test('public telephone is normalized for device links and vCard', () => {
  assert.equal(normalizeConnectPhone('(770) 669-0861'), '+17706690861');
  assert.equal(normalizeConnectPhone('770-669-0861\r\nNOTE:bad'), null);
  assert.equal(normalizeConnectPhone('tel:+17706690861'), null);
  const card = buildConnectVCard('770-669-0861');
  assert(card.startsWith('BEGIN:VCARD\r\nVERSION:3.0\r\n'));
  assert(card.includes('TEL;TYPE=WORK,VOICE:+17706690861\r\n'));
  assert(card.endsWith('URL:https://www.slapwrapz.com/connect\r\nEND:VCARD\r\n'));
});

test('only HTTPS destination URLs on the matching channel are retained', () => {
  assert.equal(normalizeConnectUrl('youtube', 'https://www.youtube.com/@example'), 'https://www.youtube.com/@example');
  assert.equal(normalizeConnectUrl('whatsapp', 'https://wa.me/17706690861'), 'https://wa.me/17706690861');
  for (const invalid of ['javascript:alert(1)', 'https://www.youtube.com.attacker.example/channel', 'http://www.youtube.com/@example', 'https://foo@youtube.com/@example', 'https://www.youtube.com/', 'https://tiktok.com/@example']) {
    assert.equal(normalizeConnectUrl('youtube', invalid), null, invalid);
  }
});

test('owner link order survives reads, malformed entries are ignored, and blank choices can be added', () => {
  const links = [
    { id: 'youtube', enabled: false, url: 'https://www.youtube.com/@example' },
    { id: 'tiktok', enabled: true, url: 'https://www.tiktok.com/@bluewoodsart' },
    { id: 'tiktok', enabled: true, url: 'https://www.tiktok.com/@duplicate' },
    { id: 'missing-network', enabled: true, url: 'https://example.com/bad' },
  ];
  const out = readConnectSettings({ phone: '7706690861', sms_enabled: true, links });
  assert.deepEqual(out.links, links.slice(0, 2));
  assert.deepEqual(connectEditorLinks(out.links).map(row => row.id), ['youtube','tiktok','facebook','pressplay-tiktok','whatsapp']);
  assert.equal(out.sms_enabled, true);
});

test('migration gives anonymous visitors projection access only and filters disabled links', () => {
  const sql = fs.readFileSync('supabase/migrations/20261220165504_slapwrapz_connect_settings.sql', 'utf8');
  assert.match(sql, /enable row level security/i);
  assert.match(sql, /revoke all on public\.bwb_connect_settings from public, anon, authenticated/i);
  assert.match(sql, /with check \(\(select bwb_private\.is_podcast_owner\(\)\)\)/i);
  assert.match(sql, /where l\.value->'enabled' = 'true'::jsonb/i);
  assert.doesNotMatch(sql, /grant select[^;]* to anon/i);
});


test('the two TikToks stay distinct; Instagram is not a clickable destination', () => {
  const rows = readConnectSettings({
    phone: '+17706690861',
    links: [
      { id: 'tiktok', enabled: true, url: 'https://www.tiktok.com/@bluewoodsart' },
      { id: 'facebook', enabled: true, url: 'https://www.facebook.com/bluewoodsbrands/' },
      { id: 'pressplay-tiktok', enabled: true, url: 'https://www.tiktok.com/@pressplayadvertising' },
      { id: 'instagram', enabled: true, url: 'https://www.instagram.com/should-not-link' },
      { id: 'whatsapp', enabled: true, url: 'https://wa.me/17706690861' },
    ],
  }).links;
  const publicRows = connectPublicRows(rows);
  assert.deepEqual(publicRows.map(row => row.id), ['tiktok','facebook','pressplay-tiktok','instagram-placeholder','whatsapp']);
  assert.equal(publicRows[2].url, 'https://www.tiktok.com/@pressplayadvertising');
  assert.deepEqual(publicRows[3], { id: 'instagram-placeholder' });
  assert.equal(normalizeConnectUrl('pressplay-tiktok', 'https://tiktok.com.evil.example/@pressplayadvertising'), null);
  assert.deepEqual(connectPublicRows([]), [{ id: 'instagram-placeholder' }]);
});
