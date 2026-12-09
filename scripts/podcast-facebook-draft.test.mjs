import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildHandler } from '../server/podcast-facebook-draft.mjs';
const id = 'ab5e40dc-2fd4-453b-9127-d75df986eaa7';
const path = `episodes/${id}/11111111-1111-4111-8111-111111111111-example.mp4`;
const body = { ideaId: id, filePath: path, caption: 'Test', mode: 'unpublished_draft' };
const env = {
  SUPABASE_URL: 'https://example.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'fake-server',
  BWB_FACEBOOK_DRAFTS_ENABLED: 'true', BWB_FACEBOOK_PAGE_ID: '42', BWB_FACEBOOK_GRAPH_VERSION: 'v27.0',
  BWB_FACEBOOK_PAGE_TOKEN: 'fake-meta',
};

function fixture({ owner = true, show = true, configuration = env, failure = false, pageName = 'BlueWoods Brands' } = {}) {
  let record = null;
  const calls = [];
  const client = {
    auth: { getUser: async () => ({ data: { user: { id } } }) },
    storage: { from: () => ({ download: async () => ({ data: new Blob([Uint8Array.of(1)], { type: 'video/mp4' }) }) }) },
    from(name) {
      const filters = {};
      const chain = {
        select: () => chain,
        eq: (column, value) => { filters[column] = value; return chain; },
        maybeSingle: async () => ({ data: name === 'admin_users'
          ? owner && filters.role === 'owner_admin' && filters.is_active === true ? { id } : null
          : name === 'bwb_podcast_ideas' ? show && filters.show_key === 'press-play' ? { id } : null : record }),
        insert: async (data) => {
          if (record) return { error: { code: '23505' } };
          record = { ...data, state: 'starting' };
          calls.push('reserve');
          return {};
        },
        update: (data) => {
          chain.single = async () => { record = { ...record, ...data }; calls.push(record.state); return { data: record }; };
          return chain;
        },
      };
      return chain;
    },
  };
  const handle = buildHandler({ env: configuration, connect: () => client, reel: () => ({
    verifyPage: async () => { calls.push('verify'); return { name: pageName }; },
    start: async () => { calls.push('start'); return '45'; },
    upload: async () => { calls.push('upload'); if (failure) throw Error('simulated'); },
    finishDraft: async () => { calls.push('draft'); return { postId: '47' }; },
  }) });
  async function send({ payload = body, method = 'POST', auth = 'Bearer fake-session', stream = false } = {}) {
    const response = { setHeader() {}, status(code) { this.code = code; return this; }, json(data) { return { code: this.code, data }; } };
    const req = { headers: { authorization: auth, 'content-type': 'application/json' }, method, query: payload };
    if (stream) req[Symbol.asyncIterator] = async function* () { yield JSON.stringify(payload); };
    else req.body = payload;
    return handle(req, response);
  }
  return { send, calls };
}

test('draft request reserves before sending, records video ID and cannot duplicate', async () => {
  const f = fixture();
  const r = await f.send({ stream: true });
  assert.equal(r.data.record.state, 'draft_submitted');
  assert.equal(r.data.record.video_id, '45');
  assert.deepEqual(f.calls, ['verify','reserve','start','uploading','upload','finishing','draft','draft_submitted']);
  const again = await f.send();
  assert.equal(again.data.record.video_id, '45');
  assert.equal(f.calls.filter((item) => item === 'draft').length, 1);
});
test('rejects staff, non-Press Play, traversal, publish mode, and wrong Page', async () => {
  assert.equal((await fixture().send({ auth: '' })).code, 401);
  assert.equal((await fixture({ owner: false }).send()).code, 403);
  assert.equal((await fixture({ show: false }).send()).code, 404);
  const f = fixture();
  assert.equal((await f.send({ payload: { ...body, filePath: `episodes/${id}/../secret.mp4` } })).code, 400);
  assert.equal((await f.send({ payload: { ...body, mode: 'publish' } })).code, 400);
  assert.deepEqual(f.calls, []);
  const wrong = fixture({ pageName: 'Another Page' });
  assert.equal((await wrong.send()).code, 503);
  assert.deepEqual(wrong.calls, ['verify']);
});
test('failed uploads remain reviewable by their remote ID and do not retry', async () => {
  const f = fixture({ failure: true });
  assert.equal((await f.send()).code, 502);
  const r = await f.send({ method: 'GET' });
  assert.equal(r.data.record.state, 'needs_review');
  assert.equal(r.data.record.video_id, '45');
  await f.send();
  assert.equal(f.calls.filter((item) => item === 'upload').length, 1);
  assert.ok(!f.calls.includes('draft'));
});
test('feature flag fails closed', async () => {
  const f = fixture({ configuration: { ...env, BWB_FACEBOOK_DRAFTS_ENABLED: '' } });
  assert.equal((await f.send({ method: 'GET' })).data.enabled, false);
  assert.equal((await f.send()).code, 503);
  assert.deepEqual(f.calls, []);
});
