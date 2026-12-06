import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { supabase } from '@/lib/supabase';

type Post = { id: string; public_title: string; public_body: string; public_media_url: string | null; published: boolean };
type Comment = { id: string; display_name: string; body: string; status: 'pending' | 'approved' | 'hidden' };
const fields = 'id,public_title,public_body,public_media_url,published';

export default function GenXFeedPublishing({ submissionId }: { submissionId: string }) {
  const [post, setPost] = useState<Post | null>(null);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [video, setVideo] = useState('');
  const [cleared, setCleared] = useState(false);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState('');
  const [error, setError] = useState('');
  const [comments, setComments] = useState<Comment[]>([]);
  const [commentsLoaded, setCommentsLoaded] = useState(false);
  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const { data, error: readError } = await supabase.from('genx_feed_stories')
          .select(fields).eq('submission_id', submissionId).maybeSingle();
        if (!active) return;
        if (readError) throw readError;
        const saved = data as Post | null;
        setPost(saved);
        setTitle(saved?.public_title ?? '');
        setBody(saved?.public_body ?? '');
        setVideo(saved?.public_media_url ?? '');
        setReady(true);
      } catch {
        if (active) setError('Public feed settings could not load. Reopen this story and try again.');
      }
    })();
    return () => { active = false; };
  }, [submissionId]);

  async function save(publish: boolean) {
    const useSaved = !publish && post?.published;
    const t = useSaved ? post.public_title : title.trim();
    const b = useSaved ? post.public_body : body.trim();
    const url = useSaved ? post.public_media_url : video.trim() || null;
    if (busy || !ready || !t || !b || (publish && !cleared)) return;
    if (url && !/^https:\/\/(www\.)?(youtube\.com\/(watch\?v=|shorts\/)|youtu\.be\/)[A-Za-z0-9_-]{11}$/.test(url)) {
      setError('Use a plain YouTube watch, Shorts, or youtu.be link with no extra parameters.'); return;
    }
    setBusy(true); setResult(''); setError('');
    try {
      const { data, error: saveError } = await supabase.from('genx_feed_stories').upsert({
        submission_id: submissionId, public_title: t, public_body: b, public_media_url: url, published: publish,
        ...(publish && !post?.published ? { published_at: new Date().toISOString() } : {}),
      }, { onConflict: 'submission_id' }).select(fields).single();
      if (saveError || !data) throw saveError;
      setPost(data as Post); setCleared(false);
      setResult(publish ? 'Published to the GenX homepage.' : useSaved ? 'Story removed from the public feed.' : 'Draft saved privately.');
    } catch { setError('Could not save the story. Please try again.'); }
    finally { setBusy(false); }
  }

  async function loadComments() {
    if (!post || busy) return;
    setBusy(true); setError('');
    try {
      const { data, error: readError } = await supabase.from('genx_feed_comments')
        .select('id,display_name,body,status').eq('story_id', post.id)
        .in('status', ['pending', 'approved']).order('created_at', { ascending: false }).limit(60);
      if (readError) throw readError;
      setComments((data ?? []) as Comment[]); setCommentsLoaded(true);
    } catch { setError('Could not load the comments.'); }
    finally { setBusy(false); }
  }

  async function moderate(id: string, status: 'approved' | 'hidden') {
    if (busy || !post) return;
    setBusy(true); setError('');
    try {
      const { data, error: saveError } = await supabase.from('genx_feed_comments').update({ status })
        .eq('id', id).eq('story_id', post.id).select('id').single();
      if (saveError || !data) throw saveError;
      setComments((rows) => status === 'hidden' ? rows.filter((c) => c.id !== id) : rows.map((c) => c.id === id ? { ...c, status } : c));
    } catch { setError('Could not update that comment.'); }
    finally { setBusy(false); }
  }

  return <section className="mt-4 space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
    <h4 className="font-semibold">Public GenX story feed {post?.published ? '· Published' : '· Not public'}</h4>
    <p className="text-sm text-slate-700">Write a public version you have permission to share. Private submission text, contact details, and recordings are never copied here.</p>
    {!ready && !error && <p role="status">Loading feed settings…</p>}
    {ready && <div className="grid gap-2">
      <label className="text-sm">Public title<input value={title} maxLength={120} onChange={(e) => { setTitle(e.target.value); setCleared(false); }} className="mt-1 block w-full rounded border p-2" /></label>
      <label className="text-sm">Public story or excerpt<textarea value={body} maxLength={1800} rows={4} onChange={(e) => { setBody(e.target.value); setCleared(false); }} className="mt-1 block w-full rounded border p-2" /></label>
      <label className="text-sm">Public YouTube clip (optional)<input type="url" value={video} maxLength={300} onChange={(e) => { setVideo(e.target.value); setCleared(false); }} className="mt-1 block w-full rounded border p-2" /></label>
      <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={cleared} onChange={(e) => setCleared(e.target.checked)} /><span>I have permission to share this exact text and link publicly.</span></label>
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" disabled={busy || !cleared || !title.trim() || !body.trim()} onClick={() => void save(true)}>{post?.published ? 'Update public story' : 'Publish to GenX Feed'}</Button>
        <Button type="button" size="sm" variant="outline" disabled={busy || (!post?.published && (!title.trim() || !body.trim()))} onClick={() => void save(false)}>{post?.published ? 'Unpublish' : 'Save private draft'}</Button>
        {post && <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => void loadComments()}>{commentsLoaded ? 'Refresh comments' : 'Review comments'}</Button>}
      </div>
    </div>}
    {result && <p role="status" className="text-sm text-emerald-800">{result}</p>}
    {error && <p role="alert" className="text-sm text-rose-800">{error}</p>}
    {commentsLoaded && <ul aria-label="Comments and approvals" className="space-y-2">
      {!comments.length && <li className="text-sm">No comments to review.</li>}
      {comments.map((c) => <li key={c.id} className="rounded border bg-white p-2 text-sm">
        <strong className="break-words">{c.display_name}</strong> · {c.status}
        <p className="my-2 whitespace-pre-wrap break-words">{c.body}</p>
        <div className="flex gap-2">
          {c.status === 'pending' && <Button type="button" size="sm" disabled={busy} onClick={() => void moderate(c.id, 'approved')}>Approve</Button>}
          <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => void moderate(c.id, 'hidden')}>Hide</Button>
        </div>
      </li>)}
    </ul>}
  </section>;
}
