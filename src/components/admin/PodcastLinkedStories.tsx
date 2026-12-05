import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { supabase } from '@/lib/supabase';

type StoryLink = {
  story_id: string;
  story: { title: string | null } | null;
};

export const genxStoryCardId = (storyId: string) => 'genx-story-card-' + storyId;

export function genxStoryIdFromHash(hash: string): string | null {
  return /^#genx-story-card-([a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})$/i.exec(hash)?.[1] ?? null;
}

export default function PodcastLinkedStories({ episodeId, revision = 0 }: { episodeId: string; revision?: number }) {
  const [links, setLinks] = useState<StoryLink[]>([]);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let active = true;
    setState('loading');
    void (async () => {
      try {
        const { data, error } = await supabase.from('bwb_podcast_genx_story_links')
          .select('story_id,story:genx_story_submissions(title)')
          .eq('episode_id', episodeId)
          .order('story_id');
        if (error) throw error;
        if (active) { setLinks((data ?? []) as unknown as StoryLink[]); setState('ready'); }
      } catch {
        if (active) { setLinks([]); setState('error'); }
      }
    })();
    return () => { active = false; };
  }, [episodeId, revision, retry]);

  return <section aria-labelledby={'linked-stories-' + episodeId} className="mt-4 space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-4">
    <h4 id={'linked-stories-' + episodeId} className="font-bold text-slate-950">Linked stories</h4>
    {state === 'loading' && <p role="status" className="text-sm text-slate-600">Loading linked stories…</p>}
    {state === 'error' && <div className="flex flex-wrap items-center gap-2">
      <p role="alert" className="text-sm text-rose-700">Could not load linked stories.</p>
      <Button type="button" variant="outline" size="sm" onClick={() => setRetry((value) => value + 1)}>Retry</Button>
    </div>}
    {state === 'ready' && (links.length ? <ul className="list-disc space-y-1 pl-5">
      {links.map(({ story_id, story }) => <li key={story_id}>
        <a className="break-words text-sm font-semibold text-cyan-800 underline" href={'#' + genxStoryCardId(story_id)}
          onClick={() => {
            if (window.location.hash === '#' + genxStoryCardId(story_id)) {
              window.dispatchEvent(new Event('genx-story-card-open'));
            }
          }}>{story?.title?.trim() || 'Untitled story'}</a>
      </li>)}
    </ul> : <p className="text-sm text-slate-600">Open a submission in the <a className="font-semibold text-cyan-800 underline" href="#podcast-story-submissions">Story Inbox</a> to link it here.</p>)}
    <p className="text-xs text-slate-600">Private references only. Linking does not change permission or publish a story.</p>
  </section>;
}
