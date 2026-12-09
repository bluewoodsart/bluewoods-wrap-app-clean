import { createClient } from '@supabase/supabase-js';
import { createFacebookReelClient } from './facebook-reels.mjs';

const table = 'bwb_podcast_facebook_drafts';
const bucket = 'bwb-podcast-final';
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const mp4 = /^[a-f0-9-]{36}-[a-z0-9_-]{1,80}\.mp4$/i;
const columns = 'state,video_id,post_id,page_id';

async function readDraftPayload(req) {
  if (!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] ?? '')) {
    throw new Error('Expected JSON');
  }
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) return req.body;
  if (typeof req.body === 'string' || Buffer.isBuffer(req.body)) {
    if (Buffer.byteLength(req.body) > 8192) throw new Error('Payload too large');
    return JSON.parse(req.body.toString());
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    const bytes = Buffer.from(chunk);
    size += bytes.length;
    if (size > 8192) throw new Error('Payload too large');
    chunks.push(bytes);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

export function buildHandler({ connect = createClient, reel = createFacebookReelClient, env = process.env } = {}) {
async function handle(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const respond = (status, body) => res.status(status).json(body);
  if (!['GET', 'POST'].includes(req.method)) return respond(405, { error: 'Method not allowed.' });
  const auth = /^Bearer (\S+)$/i.exec(req.headers.authorization ?? '');
  if (!auth) return respond(401, { error: 'Sign in as a BWB owner.' });
  const url = env.SUPABASE_URL || env.VITE_SUPABASE_URL;
  const key = env.SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_SERVICE_KEY;
  if (!url || !key) return respond(503, { error: 'The Facebook draft service is not configured.' });
  const admin = connect(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: user, error: userError } = await admin.auth.getUser(auth[1]);
  if (userError || !user.user?.id) return respond(401, { error: 'Sign in as a BWB owner.' });
  const { data: adminUser, error: adminError } = await admin.from('admin_users').select('id')
    .eq('auth_user_id', user.user.id).eq('is_active', true).eq('role', 'owner_admin').maybeSingle();
  if (adminError || !adminUser) return respond(403, { error: 'Only a BWB owner can create a Facebook draft.' });

  const enabled = env.BWB_FACEBOOK_DRAFTS_ENABLED === 'true' && /^\d+$/.test(env.BWB_FACEBOOK_PAGE_ID ?? '')
    && /^v\d+\.\d+$/.test(env.BWB_FACEBOOK_GRAPH_VERSION ?? '') && Boolean(env.BWB_FACEBOOK_PAGE_TOKEN?.trim());
  let params;
  try { params = req.method === 'POST' ? await readDraftPayload(req) : req.query; }
  catch { return respond(400, { error: 'Use a valid Facebook draft request.' }); }
  const ideaId = params?.ideaId;
  const filePath = params?.filePath;
  if (typeof ideaId !== 'string' || !uuid.test(ideaId) || typeof filePath !== 'string'
    || !filePath.startsWith(`episodes/${ideaId}/`) || !mp4.test(filePath.slice(ideaId.length + 10))) {
    return respond(400, { error: 'Select a finished Press Play MP4.' });
  }
  if (!enabled) return respond(req.method === 'GET' ? 200 : 503, {
    enabled: false, error: 'Facebook Page publishing access is not configured.',
  });
  const { data: episode, error: episodeError } = await admin.from('bwb_podcast_ideas').select('id')
    .eq('id', ideaId).eq('show_key', 'press-play').maybeSingle();
  if (episodeError || !episode) return respond(404, { error: 'Press Play episode not found.' });

  const existing = () => admin.from(table).select(columns).eq('idea_id', ideaId).eq('file_path', filePath).maybeSingle();
  const prior = await existing();
  if (prior.error) return respond(503, { error: 'Draft history is unavailable. Nothing was sent.' });
  if (req.method === 'GET' || prior.data) return respond(200, { enabled: true, record: prior.data });
  const caption = params?.caption;
  if (params?.mode !== 'unpublished_draft' || typeof caption !== 'string' || caption.length > 2200) {
    return respond(400, { error: 'Confirm draft-only transfer and use a caption up to 2,200 characters.' });
  }

  const { data: video, error: videoError } = await admin.storage.from(bucket).download(filePath);
  if (videoError || !video || video.type !== 'video/mp4' || video.size < 1 || video.size > 50 * 1024 * 1024) {
    return respond(400, { error: 'The selected export must be an accessible MP4 up to 50 MiB.' });
  }
  const pageId = env.BWB_FACEBOOK_PAGE_ID;
  const client = reel({
    pageId, pageToken: env.BWB_FACEBOOK_PAGE_TOKEN, version: env.BWB_FACEBOOK_GRAPH_VERSION,
  });
  try {
    const page = await client.verifyPage();
    if (page.name.toLowerCase().replace(/\s+/g, '') !== 'bluewoodsbrands') throw new Error('Wrong Page');
  }
  catch { return respond(503, { error: 'Meta could not verify the configured Page. Nothing was sent.' }); }

  const lock = await admin.from(table).insert({
    idea_id: ideaId, file_path: filePath, page_id: pageId, requested_by: user.user.id,
  });
  if (lock.error?.code === '23505') {
    const duplicate = await existing();
    return respond(duplicate.error ? 503 : 200, { enabled: true, record: duplicate.data });
  }
  if (lock.error) return respond(503, { error: 'Could not reserve this draft. Nothing was sent.' });

  async function save(values) {
    const { data, error } = await admin.from(table).update({ ...values, updated_at: new Date().toISOString() })
      .eq('idea_id', ideaId).eq('file_path', filePath).select(columns).single();
    if (error || !data) throw new Error('Could not save draft state');
    return data;
  }

  let videoId;
  try {
    videoId = await client.start();
    await save({ video_id: videoId, state: 'uploading' });
    await client.upload(videoId, new Uint8Array(await video.arrayBuffer()));
    await save({ state: 'finishing' });
    const result = await client.finishDraft(videoId, { caption });
    const record = await save({ state: 'draft_submitted', post_id: result.postId });
    return respond(200, { enabled: true, record });
  } catch {
    try { await save({ state: 'needs_review', ...(videoId ? { video_id: videoId } : {}) }); } catch { /* reservation still blocks retry */ }
    return respond(502, { error: 'Draft status needs review in Meta Business Suite. It was not retried.' });
  }
}

return async function handler(req, res) {
  try { return await handle(req, res); }
  catch { return res.status(503).json({ error: 'Could not verify draft status. Check status before trying another export.' }); }
};
}

export default buildHandler();
