import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { supabase } from '@/lib/supabase';
import GenXVoterPanel from './GenXVoterPanel';

type Story = {
  id: string; name: string; email: string; title: string; story: string;
  allow_contact: boolean; subscribe_newsletter: boolean;
  status: string; created_at: string; media_path: string | null;
};

const pageSize = 25;
const bucket = 'genx-story-media';
type Playback = { url: string; kind: 'audio' | 'video' };

function StoryRecording({ path }: { path: string }) {
  const [attempt, setAttempt] = useState(0);
  const [playback, setPlayback] = useState<Playback | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!attempt) return;
    let active = true;
    let url: string | undefined;
    const load = async () => {
      try {
        const key = path.replace(/^genx-story-media\//, '');
        if (!key || key.startsWith('/') || /(^|\/)\.\.?($|\/)/.test(key)) {
          throw new Error('Invalid media path');
        }
        const { data, error: downloadError } = await supabase.storage.from(bucket).download(key);
        if (!active) return;
        if (downloadError || !data) throw new Error('Unavailable');
        const kind = data.type.startsWith('audio/') ? 'audio' : data.type.startsWith('video/') ? 'video' : null;
        if (!kind) throw new Error('Unsupported media');
        url = URL.createObjectURL(data);
        setPlayback({ url, kind });
      } catch {
        if (active) setError('This recording couldn’t be opened. Try again or check your Owner Admin session.');
      }
    };
    void load();
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [attempt, path]);

  return (
    <div className="mt-4 space-y-2">
      {playback ? (
        playback.kind === 'audio'
          ? <audio className="w-full" controls preload="metadata" src={playback.url} aria-label="Private story audio" />
          : <video className="w-full max-h-96 rounded-md bg-slate-950" controls playsInline preload="metadata" src={playback.url} aria-label="Private story video" />
      ) : <Button type="button" disabled={attempt > 0 && !error} onClick={() => { setError(''); setAttempt((n) => n + 1); }}>
        {error ? 'Try again' : attempt ? 'Loading private recording…' : 'Open private recording'}
      </Button>}
      {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
    </div>
  );
}

export default function GenXStoryInbox({ showVoterPanel = true }: { showVoterPanel?: boolean } = {}) {
  const [stories, setStories] = useState<Story[]>([]);
  const [page, setPage] = useState(0);
  const [more, setMore] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [expanded, setExpanded] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true); setError(''); setExpanded(null);
      try {
        const { data, error: listError } = await supabase.from('genx_story_submissions')
          .select('id,name,email,title,story,allow_contact,subscribe_newsletter,status,created_at,media_path')
          .order('created_at', { ascending: false }).order('id', { ascending: false })
          .range(page * pageSize, page * pageSize + pageSize);
        if (!active) return;
        if (listError) throw listError;
        setMore((data?.length ?? 0) > pageSize);
        setStories((data ?? []).slice(0, pageSize));
      } catch {
        if (active) { setStories([]); setMore(false); setError('The Story Inbox couldn’t load. Refresh or sign in again as Owner Admin.'); }
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => { active = false; };
  }, [page, refresh]);

  return (
    <section aria-labelledby="genx-inbox-title" className="max-w-4xl space-y-4">
      <div className="rounded-xl bg-slate-950 p-5 text-white sm:p-7">
        <p className="text-sm font-semibold uppercase tracking-widest text-rose-300">GenX YurStory · Owner only</p>
        <h2 id="genx-inbox-title" className="mt-2 text-3xl font-bold">Story Inbox</h2>
        <p className="mt-2 text-slate-200">Read stories and play recordings privately. Nothing is published here.</p>
      </div>
      <Button type="button" variant="outline" disabled={loading} onClick={() => { setPage(0); setRefresh((n) => n + 1); }}>Refresh stories</Button>
      {loading && <p role="status">Loading stories…</p>}
      {!loading && error && <p role="alert" className="text-rose-700">{error}</p>}
      {!loading && !error && !stories.length && <p>{page === 0 ? 'No stories yet.' : 'No more stories.'}</p>}
      {!loading && !error && stories.map((story) => (
        <article key={story.id} className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
          <button type="button" aria-expanded={expanded === story.id} aria-controls={`genx-story-${story.id}`}
            onClick={() => setExpanded(expanded === story.id ? null : story.id)}
            className="w-full rounded text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4">
            <h3 className="break-words text-lg font-bold">{story.title || 'Untitled story'}</h3>
            <p className="break-words text-sm text-slate-600">{story.name} · {new Date(story.created_at).toLocaleString()} · {story.status}{story.media_path ? ' · Recording' : ''}</p>
            <span className="text-sm font-semibold text-blue-700">{expanded === story.id ? 'Hide story' : 'Open story'}</span>
          </button>
          <div id={`genx-story-${story.id}`} hidden={expanded !== story.id}>
            {expanded === story.id && <>
              <p className="mt-3 break-words text-sm text-slate-700">{story.email} · {story.allow_contact ? 'Contact permitted' : 'No contact permission'} · {story.subscribe_newsletter ? 'Requested episode updates' : 'No updates requested'}</p>
              {story.story?.trim() && <p className="mt-4 whitespace-pre-wrap break-words">{story.story}</p>}
              {story.media_path && <StoryRecording path={story.media_path} />}
            </>}
          </div>
        </article>
      ))}
      {!loading && !error && (page > 0 || more) && <nav aria-label="Story pages" className="flex gap-2">
        <Button type="button" variant="outline" disabled={page === 0} onClick={() => setPage((n) => n - 1)}>Previous</Button>
        <Button type="button" variant="outline" disabled={!more} onClick={() => setPage((n) => n + 1)}>Next</Button>
      </nav>}
      {showVoterPanel && <GenXVoterPanel />}
    </section>
  );
}
