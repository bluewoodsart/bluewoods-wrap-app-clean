const test = require('node:test');
const assert = require('node:assert/strict');
const { buildSync } = require('esbuild');
const path = require('node:path');
const compiled = { exports: {} };
const bundle = buildSync({
  stdin: {
    contents: "export * from './src/lib/authSession'; export { clearClientAuthStorage } from './src/lib/repTracking';",
    resolveDir: path.resolve(__dirname, '..'),
  },
  bundle: true, format: 'cjs', platform: 'node', write: false,
}).outputFiles[0].text;
new Function('module', 'exports', bundle)(compiled, compiled.exports);
const { BWB_AUTH_STORAGE_KEY, withAuthTimeout, clearClientAuthStorage } = compiled.exports;

test('a stuck session check times out, and the result can no longer redirect', async () => {
  let finish;
  const pending = new Promise((resolve) => { finish = resolve; });
  let redirected = false;
  await assert.rejects(withAuthTimeout(pending, 12, 'Session check timed out.').then(() => { redirected = true; }), /timed out/);
  finish('late session');
  await pending;
  assert.equal(redirected, false);
});

test('normal sessions are returned and auth errors propagate', async () => {
  assert.equal(await withAuthTimeout(Promise.resolve('session'), 100, 'timeout'), 'session');
  await assert.rejects(withAuthTimeout(Promise.reject(new Error('auth error')), 100, 'timeout'), /auth error/);
});

test('explicit session reset clears the current auth key but preserves unrelated workspace storage', () => {
  class Storage {
    values = new Map([[BWB_AUTH_STORAGE_KEY, 'session'], [BWB_AUTH_STORAGE_KEY + '-code-verifier', 'value'], ['unrelated-draft', 'keep']]);
    get length() { return this.values.size; }
    key(i) { return [...this.values.keys()][i]; }
    removeItem(key) { this.values.delete(key); }
  }
  global.window = { localStorage: new Storage(), sessionStorage: new Storage() };
  try {
    clearClientAuthStorage();
    for (const storage of [window.localStorage, window.sessionStorage]) {
      assert.deepEqual([...storage.values], [['unrelated-draft', 'keep']]);
    }
  } finally { delete global.window; }
});
