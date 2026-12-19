const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const JSZip = require('jszip');

const { outputText } = ts.transpileModule(fs.readFileSync('src/lib/quoteUploadZip.ts', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true }
});
function loadArchive(fetch) {
  const mod = { exports: {} };
  new Function('module', 'exports', 'require', 'fetch', outputText)(mod, mod.exports, require, fetch);
  return mod.exports;
}

test('one archive keeps all originals, handles duplicate names, and prevents unsafe ZIP names', async () => {
  const fixtures = [
    { name: 'roof.jpg', url: 'https://example.com/one' },
    { name: 'ROOF.jpg', url: 'https://example.com/two' },
    { name: '../../hood.png', url: 'https://example.com/three' },
    { name: 'C:\\uploads\\CON.pdf', url: 'https://example.com/four' }
  ];
  const progress = [];
  const { buildQuoteUploadsZip, getQuoteUploadsZipName } = loadArchive(async url => new Response(url));
  const archive = await buildQuoteUploadsZip(fixtures, done => progress.push(done));
  const opened = await JSZip.loadAsync(await archive.arrayBuffer());
  const names = ['roof.jpg', 'ROOF (2).jpg', 'hood.png', '_CON.pdf'];
  assert.equal(archive.type, 'application/zip');
  assert.deepEqual(Object.keys(opened.files), names);
  assert.deepEqual(progress, [1, 2, 3, 4]);
  assert.deepEqual(await Promise.all(names.map(name => opened.file(name).async('string'))), fixtures.map(f => f.url));
  assert.equal(getQuoteUploadsZipName('ADMIN-test'), 'ADMIN-test-uploads.zip');
});

test('unavailable source file stops the archive rather than silently omitting it', async () => {
  const { buildQuoteUploadsZip } = loadArchive(async () => new Response(null, { status: 404 }));
  await assert.rejects(buildQuoteUploadsZip([{ name: 'roof.jpg', url: '/one' }], () => {}), /Couldn't download "roof.jpg"/);
});

test('oversized downloads stop before reading the body', async () => {
  const { buildQuoteUploadsZip } = loadArchive(async () => new Response('fixture', {
    headers: { 'Content-Length': String(257 * 1024 * 1024) }
  }));
  await assert.rejects(buildQuoteUploadsZip([{ name: 'big.png', url: '/one' }], () => {}), /256 MB ZIP limit/);
});

test('closing the quote cancels a queued download before fetching', async () => {
  const controller = new AbortController();
  controller.abort();
  const { buildQuoteUploadsZip } = loadArchive(async () => assert.fail('Unexpected fetch'));
  await assert.rejects(buildQuoteUploadsZip([{ name: 'roof.jpg', url: '/one' }], () => {}, controller.signal), { name: 'AbortError' });
});
