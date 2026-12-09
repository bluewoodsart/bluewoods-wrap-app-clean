import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFacebookReelClient, FacebookReelError } from '../server/facebook-reels.mjs';

function fixture(replies) {
  const calls = [];
  const client = createFacebookReelClient({
    pageId: '123', pageToken: 'private-test-token', version: 'v27.0',
    request: async (url, init) => {
      calls.push({ url, init });
      return Response.json(replies.shift());
    },
  });
  return { calls, client };
}
test('uses the configured Page and transfers bytes as an unpublished draft only', async () => {
  const { calls, client } = fixture([
    { id: '123', name: 'Example Page' },
    { video_id: '456', upload_url: 'https://untrusted.example/ignore' },
    { success: true }, { success: true, post_id: '789' },
  ]);
  assert.deepEqual(await client.verifyPage(), { id: '123', name: 'Example Page' });
  const id = await client.start();
  await client.upload(id, Uint8Array.of(1, 2));
  assert.deepEqual(await client.finishDraft(id, { caption: 'Test clip' }), {
    videoId: '456', postId: '789', status: 'draft_submitted',
  });
  assert.equal(calls[2].url, 'https://rupload.facebook.com/video-upload/v27.0/456');
  assert.equal(calls[2].init.headers.file_size, '2');
  assert.equal(calls[3].init.body.get('video_state'), 'DRAFT');
  assert.equal(calls[3].init.body.get('description'), 'Test clip');
  assert.ok(calls.every(({ url, init }) => init.redirect === 'error' && !url.includes('private-test-token')));
});
test('blocks a mismatched Page and any upload before Page verification', async () => {
  const { calls, client } = fixture([{ id: '999', name: 'Wrong Page' }]);
  await assert.rejects(client.verifyPage(), /page identity mismatch/);
  await assert.rejects(client.start(), /verify the configured Page first/);
  assert.equal(calls.length, 1);
});
test('redacts provider errors and reports the remote ID for reconciliation', async () => {
  const { calls, client } = fixture([{ id: '123' }, { error: { message: 'private-test-token' } }]);
  await client.verifyPage();
  await assert.rejects(client.upload('456', new Uint8Array()), /non-empty/);
  await assert.rejects(client.upload('456', Uint8Array.of(1)), (error) =>
    error instanceof FacebookReelError && error.videoId === '456' && !error.message.includes('private-test-token'));
  assert.equal(calls.length, 2);
});
