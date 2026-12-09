// Server-only transport. No user credentials or storage URLs go to the browser.
const GRAPH = 'https://graph.facebook.com';
const UPLOAD_HOST = 'rupload.facebook.com';
const MAX_BYTES = 50 * 1024 * 1024;
const TIMEOUT_MS = 60_000;

export class FacebookReelError extends Error {
  constructor(stage, status = null, videoId = null) {
    super(`Facebook Reel ${stage} did not complete.`);
    this.name = 'FacebookReelError';
    this.stage = stage;
    this.status = status;
    this.videoId = videoId;
  }
}

export function createFacebookReelClient({ pageId, pageToken, version, request = fetch }) {
  if (!/^\d+$/.test(pageId ?? '') || !/^v\d+\.\d+$/.test(version ?? '') || !pageToken?.trim()) {
    throw new Error('Facebook Page ID, Page token, and Graph API version are required.');
  }
  let verified = false;
  const graphBase = `${GRAPH}/${version}`;
  const authorization = { Authorization: `Bearer ${pageToken}` };
  const checkId = (value) => typeof value === 'string' && /^\d+$/.test(value);
  async function json(stage, url, init, videoId = null) {
    let response;
    try {
      response = await request(url, { ...init, redirect: 'error', signal: AbortSignal.timeout(TIMEOUT_MS) });
      const body = await response.json();
      if (!response.ok || !body || body.error) throw new Error('Facebook rejected request');
      return body;
    } catch {
      // Never propagate raw provider errors, request headers, tokens or response bodies.
      throw new FacebookReelError(stage, response?.status ?? null, videoId);
    }
  }

  async function verifyPage() {
    verified = false;
    const page = await json('verify page', `${graphBase}/me?fields=id,name`, { headers: authorization });
    if (page.id !== pageId) throw new FacebookReelError('page identity mismatch');
    verified = true;
    return { id: page.id, name: typeof page.name === 'string' ? page.name : '' };
  }
  function requirePage() {
    if (!verified) throw new FacebookReelError('verify the configured Page first');
  }

  async function start() {
    requirePage();
    const body = await json('start', `${graphBase}/${pageId}/video_reels`, {
      method: 'POST', headers: authorization, body: new URLSearchParams({ upload_phase: 'start' }),
    });
    if (!checkId(body.video_id)) throw new FacebookReelError('start');
    return body.video_id;
  }

  async function upload(videoId, bytes) {
    requirePage();
    if (!checkId(videoId) || !(bytes instanceof Uint8Array) || bytes.length < 1 || bytes.length > MAX_BYTES) {
      throw new Error('A Facebook video ID and a non-empty export of up to 50 MiB are required.');
    }
    // Build the Meta upload address ourselves. Do not follow redirects or forward tokens to arbitrary URLs.
    const result = await json('upload', `https://${UPLOAD_HOST}/video-upload/${version}/${videoId}`, {
      method: 'POST',
      headers: {
        Authorization: `OAuth ${pageToken}`,
        offset: '0',
        file_size: String(bytes.length),
        'Content-Type': 'application/octet-stream',
      },
      body: bytes,
    }, videoId);
    if (result.success !== true) throw new FacebookReelError('upload', null, videoId);
  }

  async function finishDraft(videoId, { title = '', caption = '' } = {}) {
    requirePage();
    if (!checkId(videoId)) throw new Error('A valid Facebook video ID is required.');
    const result = await json('finish draft', `${graphBase}/${pageId}/video_reels`, {
      method: 'POST',
      headers: authorization,
      body: new URLSearchParams({
        upload_phase: 'finish', video_id: videoId, video_state: 'DRAFT', title, description: caption,
      }),
    }, videoId);
    if (result.success !== true) throw new FacebookReelError('finish draft', null, videoId);
    return { videoId, postId: checkId(result.post_id) ? result.post_id : null, status: 'draft_submitted' };
  }
  return { verifyPage, start, upload, finishDraft };
}
