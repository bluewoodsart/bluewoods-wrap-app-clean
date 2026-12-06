import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { PodcastIdea } from './PodcastCentral';
import { buildSeasonSlots, defaultEpisodeGoal, planningYearForDate, quarterlySeasons, type Quarter } from './PodcastSeasonPlan';
import { supabase } from '@/lib/supabase';
import GenXVoterPanel from './GenXVoterPanel';
import GenXFeedPublishing from './GenXFeedPublishing';
import { genxStoryCardId, genxStoryIdFromHash } from './PodcastLinkedStories';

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

const storyFields = 'id,name,email,title,story,allow_contact,subscribe_newsletter,status,created_at,media_path';
type PodcastPlan = {
  ideas: PodcastIdea[];
  showKey: string;
  initialSeasonDate?: string | null;
  revision: number;
  createEpisode: (title: string, year: number, quarter: Quarter, concept: string, targetDate: string | null, slot: number) => Promise<string | null>;
};
type SeasonGoal = { season_year: number; season_quarter: Quarter; episode_goal: number };

function StoryEpisodeLink({ story, plan, onChange }: {
  story: Story;
  plan: PodcastPlan;
  onChange?: () => void;
}) {
  const storyId = story.id;
  const [goals, setGoals] = useState<SeasonGoal[]>([]);
  const firstYear = planningYearForDate();
  const [year, setYear] = useState(Number(plan.initialSeasonDate?.slice(0, 4)) || firstYear);
  const [quarter, setQuarter] = useState<Quarter>(1);
  const [title, setTitle] = useState((story.title ?? '').trim().slice(0, 120) || 'Untitled story');
  const [createdId, setCreatedId] = useState<string | null>(null);
  const [linked, setLinked] = useState<string | null>(null);
  const [choice, setChoice] = useState('');
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [busy, setBusy] = useState(false);
  const linkedEpisode = plan.ideas.find(({ id }) => id === linked);
  useEffect(() => {
    if (linkedEpisode?.season_year && linkedEpisode.season_quarter) {
      setYear(linkedEpisode.season_year);
      setQuarter(linkedEpisode.season_quarter);
    }
  }, [linkedEpisode?.season_year, linkedEpisode?.season_quarter]);
  const [retry, setRetry] = useState(0);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setState('loading');
    void (async () => {
      try {
        const [linkResult, goalResult] = await Promise.all([
          supabase.from('bwb_podcast_genx_story_links').select('episode_id').eq('story_id', storyId).maybeSingle(),
          supabase.from('bwb_podcast_season_plans').select('season_year,season_quarter,episode_goal').eq('show_key', plan.showKey),
        ]);
        if (linkResult.error || goalResult.error) throw new Error('Could not load planning details');
        if (active) {
          const episodeId = linkResult.data?.episode_id ?? null;
          setGoals(goalResult.data ?? []);
          setLinked(episodeId);
          setChoice(episodeId ?? '');
          setState('ready');
        }
      } catch {
        if (active) setState('error');
      }
    })();
    return () => { active = false; };
  }, [storyId, retry, plan.showKey, plan.revision]);

  const years = [...new Set([firstYear - 1, firstYear, firstYear + 1, firstYear + 2, year,
    ...goals.map((goal) => goal.season_year),
    ...plan.ideas.flatMap((idea) => idea.season_year ? [idea.season_year] : []),
  ])].sort((a, b) => a - b);
  const planned = plan.ideas.filter((idea) => idea.season_year === year && idea.season_quarter === quarter)
    .sort((a, b) => (a.created_at ?? '').localeCompare(b.created_at ?? '') || a.id.localeCompare(b.id));
  const goal = goals.find((row) => row.season_year === year && row.season_quarter === quarter);
  const { slots, outside } = buildSeasonSlots(goal?.episode_goal ?? defaultEpisodeGoal, planned);
  const unassigned = plan.ideas.filter((idea) => !idea.season_year || !idea.season_quarter);
  const openSlot = slots.find(({ number, episode }) => !episode && choice === 'slot-' + number);
  const canSaveChoice = openSlot ? Boolean(title.trim())
    : Boolean(choice && (choice === createdId || plan.ideas.some(({ id }) => id === choice)));

  const saveLink = async (requestedId: string | null) => {
    if (busy || state !== 'ready' || (requestedId !== null && !canSaveChoice)) return;
    let episodeId = requestedId;
    setBusy(true); setError(''); setMessage('');
    try {
      if (openSlot && requestedId === choice) {
        episodeId = await plan.createEpisode(title.trim(), year, quarter, '', null, openSlot.number);
        if (!episodeId) throw new Error('create');
        setCreatedId(episodeId);
        setChoice(episodeId);
      }
      const { data, error: saveError } = episodeId
        ? await supabase.from('bwb_podcast_genx_story_links')
          .upsert({ story_id: storyId, episode_id: episodeId }, { onConflict: 'story_id' })
          .select('episode_id').single()
        : await supabase.from('bwb_podcast_genx_story_links')
          .delete().eq('story_id', storyId).eq('episode_id', linked ?? '').select('episode_id').maybeSingle();
      if (saveError || !data) throw new Error('Link not saved');
      setCreatedId(null);
      setLinked(episodeId);
      setChoice(episodeId ?? '');
      setMessage(episodeId ? 'Story linked privately.' : 'Story unlinked from the episode.');
      onChange?.();
    } catch (failure) {
      setError(failure instanceof Error && failure.message === 'create'
        ? 'Could not fill this slot. Refresh the studio to check whether it is still open.'
        : openSlot && episodeId ? 'Episode created. Select Save episode link to finish linking this story.'
        : 'Could not save the episode link. Try again or refresh the link.');
    } finally {
      setBusy(false);
    }
  };

  return <div className="mt-4 space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3">
    <h4 className="font-semibold text-slate-950">Link to GenX episode</h4>
    <p className="text-sm text-slate-600">Choose an episode or fill an open slot. The submission stays private in Story Inbox.</p>
    {state === 'loading' && <p role="status" className="text-sm text-slate-600">Checking episode link…</p>}
    {state === 'error' && <>
      <p role="alert" className="text-sm text-rose-700">Could not load the episode link.</p>
      <Button type="button" size="sm" variant="outline" onClick={() => setRetry((n) => n + 1)}>Retry</Button>
    </>}
    {state === 'ready' && <>
      {linked && <p className="text-sm text-slate-700">Linked to <a href={'#podcast-episode-' + linked}
        className="font-semibold text-cyan-800 underline">{plan.ideas.find(({ id }) => id === linked)?.title || 'episode'}</a>. Set an episode target date in its details. Track guest outreach and recording time in the season checklist.</p>}
      <div className="grid gap-2 sm:grid-cols-2">
        <label className="min-w-0 text-sm font-semibold text-slate-700">
          Plan year
          <select value={year} disabled={busy} onChange={(event) => { setYear(Number(event.target.value)); setChoice(''); }}
            className="mt-1 block w-full rounded-md border border-slate-300 bg-white p-2">
            {years.map((value) => <option key={value}>{value}</option>)}
          </select>
        </label>
        <label className="min-w-0 text-sm font-semibold text-slate-700">
          Season
          <select value={quarter} disabled={busy} onChange={(event) => { setQuarter(Number(event.target.value) as Quarter); setChoice(''); }}
            className="mt-1 block w-full rounded-md border border-slate-300 bg-white p-2">
            {quarterlySeasons.map((months, index) => <option key={months} value={index + 1}>Season {index + 1} · {months}</option>)}
          </select>
        </label>
      </div>
      <label className="block min-w-0 text-sm font-semibold text-slate-700">
        Episode
        <select value={choice} onChange={(event) => setChoice(event.target.value)} disabled={busy}
          className="mt-1 block w-full rounded-md border border-slate-300 bg-white p-2">
          <option value="">Choose an episode</option>
          {[...slots, ...outside].map(({ number, episode }) => (
            <option value={episode?.id ?? 'slot-' + number} key={number}>Episode {number} · {episode?.title ?? 'Open slot'}</option>
          ))}
          {unassigned.length > 0 && <optgroup label="Unassigned episodes">
            {unassigned.map(({ id, title }) => <option key={id} value={id}>{title}</option>)}
          </optgroup>}
          {createdId && !plan.ideas.some(({ id }) => id === createdId) && <option value={createdId}>{title}</option>}
        </select>
      </label>
      {openSlot && <label className="block text-sm font-semibold">Episode name
        <Input value={title} maxLength={120} disabled={busy} onChange={(event) => setTitle(event.target.value)} />
      </label>}
      <Button type="button" size="sm" disabled={!canSaveChoice || choice === linked || busy}
        onClick={() => void saveLink(choice)}>{busy ? 'Saving…' : openSlot ? 'Create episode and link story' : 'Save episode link'}</Button>
      {linked && <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => void saveLink(null)}>Unlink from episode</Button>}
    </>}
    {error && <div className="space-y-1"><p role="alert" className="text-sm text-rose-700">{error}</p>
      <Button type="button" size="sm" variant="outline" onClick={() => { setError(''); setRetry((n) => n + 1); }}>Refresh link</Button>
    </div>}
    {message && <p role="status" className="text-sm text-emerald-700">{message}</p>}
  </div>;
}

export default function GenXStoryInbox({ showVoterPanel = true, podcastPlan, onPodcastLinksChange }: {
  showVoterPanel?: boolean;
  podcastPlan?: PodcastPlan;
  onPodcastLinksChange?: () => void;
} = {}) {
  const [stories, setStories] = useState<Story[]>([]);
  const [page, setPage] = useState(0);
  const [more, setMore] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [expanded, setExpanded] = useState<string | null>(null);
  const [focus, setFocus] = useState<string | null>(null);
  const [focusRequest, setFocusRequest] = useState(0);
  const linkingEnabled = podcastPlan !== undefined;

  useEffect(() => {
    if (!linkingEnabled) return;
    const openLinkedStory = () => {
      const target = genxStoryIdFromHash(window.location.hash);
      setFocus(target);
      if (target) setFocusRequest((n) => n + 1);
    };
    openLinkedStory();
    window.addEventListener('hashchange', openLinkedStory);
    window.addEventListener('genx-story-card-open', openLinkedStory);
    return () => {
      window.removeEventListener('hashchange', openLinkedStory);
      window.removeEventListener('genx-story-card-open', openLinkedStory);
    };
  }, [linkingEnabled]);

  useEffect(() => {
    if (focus && !loading && expanded === focus) {
      document.getElementById(genxStoryCardId(focus))?.scrollIntoView({ block: 'start' });
    }
  }, [focus, loading, expanded]);
  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true); setError(''); setExpanded(null);
      try {
        const query = supabase.from('genx_story_submissions').select(storyFields);
        if (focus) {
          const { data, error: storyError } = await query.eq('id', focus).maybeSingle();
          if (!active) return;
          if (storyError) throw storyError;
          setMore(false);
          setStories(data ? [data as Story] : []);
          setExpanded(data ? focus : null);
          return;
        }
        const { data, error: listError } = await query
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
  }, [page, refresh, focus, focusRequest]);

  const returnToInbox = () => {
    window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search + '#podcast-story-submissions');
    setFocus(null); setPage(0);
  };

  return (
    <section aria-labelledby="genx-inbox-title" className="max-w-4xl space-y-4">
      <div className="rounded-xl bg-slate-950 p-5 text-white sm:p-7">
        <p className="text-sm font-semibold uppercase tracking-widest text-rose-300">GenX YurStory · Owner only</p>
        <h2 id="genx-inbox-title" className="mt-2 text-3xl font-bold">Story Inbox</h2>
        <p className="mt-2 text-slate-200">Read submissions privately. You choose if a separate, cleared version goes to the public feed.</p>
      </div>
      <Button type="button" variant="outline" disabled={loading} onClick={() => { setPage(0); setRefresh((n) => n + 1); }}>Refresh stories</Button>
      {focus && <Button type="button" variant="outline" className="ml-2" onClick={returnToInbox}>Back to all stories</Button>}
      {loading && <p role="status">Loading stories…</p>}
      {!loading && error && <p role="alert" className="text-rose-700">{error}</p>}
      {!loading && !error && !stories.length && <p>{focus ? 'This linked story is no longer available.' : page === 0 ? 'No stories yet.' : 'No more stories.'}</p>}
      {!loading && !error && stories.map((story) => (
        <article key={story.id} id={genxStoryCardId(story.id)} className="scroll-mt-5 rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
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
              <GenXFeedPublishing key={story.id} submissionId={story.id} />
              {podcastPlan && <StoryEpisodeLink story={story} plan={podcastPlan} onChange={onPodcastLinksChange} />}
            </>}
          </div>
        </article>
      ))}
      {!focus && !loading && !error && (page > 0 || more) && <nav aria-label="Story pages" className="flex gap-2">
        <Button type="button" variant="outline" disabled={page === 0} onClick={() => setPage((n) => n - 1)}>Previous</Button>
        <Button type="button" variant="outline" disabled={!more} onClick={() => setPage((n) => n + 1)}>Next</Button>
      </nav>}
      {showVoterPanel && <GenXVoterPanel />}
    </section>
  );
}
