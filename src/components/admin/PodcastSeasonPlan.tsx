import { useEffect, useState } from 'react';
import { CalendarDays, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { supabase } from '@/lib/supabase';
import type { PodcastIdea } from './PodcastCentral';
import { podcastSeasonForDate } from './podcastSetup';
import PodcastEpisodePrep, { type PrepStatus } from './PodcastEpisodePrep';

export type Quarter = 1 | 2 | 3 | 4;
export const quarterlySeasons = ['January–March', 'April–June', 'July–September', 'October–December'] as const;
export const defaultEpisodeGoal = 3;

export function buildSeasonSlots<T extends { season_slot?: number | null }>(goal: number, episodes: T[]) {
  const placed = new Map<number, T>();
  const legacy: T[] = [];
  for (const episode of episodes) {
    if (episode.season_slot && !placed.has(episode.season_slot)) placed.set(episode.season_slot, episode);
    else legacy.push(episode);
  }
  let candidate = 1;
  for (const episode of legacy) {
    while (placed.has(candidate)) candidate += 1;
    placed.set(candidate, episode);
  }
  const slots = Array.from({ length: goal }, (_, index) => ({ number: index + 1, episode: placed.get(index + 1) }));
  const outside = [...placed].filter(([index]) => index > goal)
    .sort(([a], [b]) => a - b).map(([number, episode]) => ({ number, episode }));
  return { slots, outside };
}


export function planningYearForDate(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', month: 'numeric', year: 'numeric' }).formatToParts(now);
  const year = Number(parts.find((x) => x.type === 'year')?.value);
  return year + (parts.find((x) => x.type === 'month')?.value === '12' ? 1 : 0);
}

export default function PodcastSeasonPlan({
  showKey, ideas, canPlan, initialSeasonDate, onGoalSaved, onCreate, onAssign, onRecord, composerOpen, onComposerOpenChange,
}: {
  showKey: string; ideas: PodcastIdea[]; canPlan: boolean; initialSeasonDate?: string | null;
  onGoalSaved?: () => void;
  onCreate: (title: string, year: number, quarter: Quarter, concept: string, targetDate: string | null, slot: number) => Promise<string | null>;
  onAssign: (id: string, year: number, quarter: Quarter) => Promise<boolean>;
  onRecord: (id: string) => void;
  composerOpen: boolean;
  onComposerOpenChange: (open: boolean) => void;
}) {
  const firstYear = planningYearForDate();
  const initialSeason = podcastSeasonForDate(initialSeasonDate ?? '');
  const [year, setYear] = useState(initialSeason?.year ?? firstYear);
  const [quarter, setQuarter] = useState<Quarter>(initialSeason?.quarter ?? 1);
  const [starts, setStarts] = useState<Partial<Record<Quarter, string>>>({});
  const [startInput, setStartInput] = useState('');
  const [goals, setGoals] = useState<Partial<Record<Quarter, number>>>({});
  const [goalInput, setGoalInput] = useState(String(defaultEpisodeGoal));
  const [title, setTitle] = useState('');
  const [concept, setConcept] = useState('');
  const [targetDate, setTargetDate] = useState('');
  const [composerError, setComposerError] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [working, setWorking] = useState(false);
  const [loading, setLoading] = useState(false);
  const [unassignedId, setUnassignedId] = useState('');
  const [chosenSlot, setChosenSlot] = useState<number | null>(null);
  const [statuses, setStatuses] = useState<Record<string, PrepStatus>>({});

  useEffect(() => {
    if (!canPlan) return;
    let active = true;
    setGoals({}); setStarts({}); setLoading(true); setError('');
    void (async () => {
      try {
        const { data, error: readError } = await supabase.from('bwb_podcast_season_plans')
          .select('season_quarter,episode_goal,start_date').eq('show_key', showKey).eq('season_year', year);
        if (!active) return;
        if (readError) throw readError;
        setGoals(Object.fromEntries((data ?? []).map((row) => [row.season_quarter, row.episode_goal])));
        setStarts(Object.fromEntries((data ?? []).map((row) => [row.season_quarter, row.start_date ?? ''])));
      } catch {
        if (active) setError('Could not load saved episode targets for this year.');
      } finally { if (active) setLoading(false); }
    })();
    return () => { active = false; };
  }, [canPlan, showKey, year]);

  useEffect(() => { setGoalInput(String(goals[quarter] ?? defaultEpisodeGoal)); setMessage(''); }, [goals, quarter, year]);

  useEffect(() => { setStartInput(starts[quarter] ?? ''); }, [starts, quarter, year]);

  const planned = ideas.filter((idea) => idea.season_year === year && idea.season_quarter === quarter)
    .sort((a, b) => (a.created_at ?? '').localeCompare(b.created_at ?? '') || a.id.localeCompare(b.id));
  const unscheduled = ideas.filter((idea) => !idea.season_year || !idea.season_quarter);
  const goal = goals[quarter] ?? defaultEpisodeGoal;
  const { slots, outside } = buildSeasonSlots(goal, planned);
  const firstOpen = slots.find((slot) => !slot.episode)?.number;
  const activeSlot = chosenSlot && slots.some((slot) => slot.number === chosenSlot && !slot.episode)
    ? chosenSlot : firstOpen;
  const episodeIds = planned.map((episode) => episode.id).sort().join(',');

  useEffect(() => {
    if (!canPlan || !episodeIds) return;
    let active = true;
    void (async () => {
      const { data, error: readError } = await supabase.from('bwb_podcast_episode_prep')
        .select('idea_id,video_done,script_done,guests_done,outreach_done').in('idea_id', episodeIds.split(','));
      if (active && !readError) setStatuses((prev) => ({ ...prev,
        ...Object.fromEntries((data ?? []).map((row) => [row.idea_id, row])),
      }));
    })();
    return () => { active = false; };
  }, [canPlan, episodeIds]);

  function closeComposer() {
    setChosenSlot(null);
    onComposerOpenChange(false);
  }

  function renderEpisode(episode: PodcastIdea, number: number) {
    return <li key={episode.id} className="space-y-2 rounded-lg border border-slate-200 p-2.5 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <span className="min-w-0 flex-1 break-words"><strong>Episode {number}:</strong> {episode.title}</span>
        {canPlan && <Button type="button" size="sm" variant="outline" onClick={() => onRecord(episode.id)}>Select for recording</Button>}
      </div>
      {canPlan && <PodcastEpisodePrep episodeId={episode.id} summary={statuses[episode.id]}
        onSaved={(id, state) => setStatuses((prev) => ({ ...prev, [id]: state }))} />}
    </li>;
  }


  async function saveGoal() {
    const value = Number(goalInput);
    if (!Number.isInteger(value) || value < 1 || value > 100) { setError('Use an episode goal from 1 to 100.'); return; }
    const startSeason = podcastSeasonForDate(startInput);
    if (startInput && (startSeason?.year !== year || startSeason?.quarter !== quarter)) {
      setError('Choose a date inside this season.'); return;
    }
    setWorking(true); setError('');
    try {
      const { error: writeError } = await supabase.from('bwb_podcast_season_plans')
        .upsert({ show_key: showKey, season_year: year, season_quarter: quarter, episode_goal: value, start_date: startInput || null });
      if (writeError) throw writeError;
      setGoals((prev) => ({ ...prev, [quarter]: value }));
      setStarts((prev) => ({ ...prev, [quarter]: startInput }));
      onGoalSaved?.();
    } catch { setError('Could not save the episode goal.'); }
    finally { setWorking(false); }
  }

  return <Card id="podcast-season-plan" className="scroll-mt-5 border-slate-200 shadow-sm">
    <CardHeader><CardTitle className="flex items-center gap-2"><CalendarDays className="h-5 w-5 text-cyan-700" />Season &amp; episode plan</CardTitle></CardHeader>
    <CardContent className="space-y-4">
      <label className="flex flex-wrap items-center gap-2 text-sm font-semibold">
        Plan year
        <select value={year} disabled={working} onChange={(event) => setYear(Number(event.target.value))} className="rounded-md border border-slate-300 bg-white px-2 py-1">
          {[...new Set([firstYear - 1, firstYear, firstYear + 1, firstYear + 2, year])].sort((a,b)=>a-b).map((value) => <option key={value}>{value}</option>)}
        </select>
      </label>
      <div className="flex flex-wrap gap-2" aria-label="Quarterly seasons">{quarterlySeasons.map((_, index) => {
        const value = (index + 1) as Quarter;
        return <Button key={value} type="button" size="sm" variant={quarter === value ? 'default' : 'outline'} aria-pressed={quarter === value} disabled={working} onClick={() => setQuarter(value)}>Season {value}</Button>;
      })}</div>
      <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
        <p className="font-semibold">Season {quarter} · {quarterlySeasons[quarter - 1]} {year}</p>
        <p className="text-sm text-slate-600">{planned.length} of {goal} planned {goal === 1 ? 'episode' : 'episodes'}. No release dates are scheduled automatically.</p>
      </div>
      {canPlan && <div className="flex flex-wrap items-end gap-2">
        <label className="text-sm font-semibold">Episode goal
          <Input className="w-24" inputMode="numeric" type="number" min={1} max={100} value={goalInput} disabled={working || loading} onChange={(event) => setGoalInput(event.target.value)} />
        </label>
        <label className="text-sm font-semibold">Season start (optional)
          <Input type="date" value={startInput} disabled={working || loading} onChange={(e)=>setStartInput(e.target.value)} />
        </label>
        <Button type="button" size="sm" variant="outline" disabled={working || loading || (Number(goalInput) === goal && startInput === (starts[quarter] ?? ''))} onClick={() => void saveGoal()}>Save goal</Button>
      </div>}
      <ol aria-label="Episode slots" className="space-y-2">
        {slots.map(({ number, episode }) => episode ? renderEpisode(episode, number) : <li key={'slot-' + number} className="flex flex-wrap items-center gap-2 rounded-lg border border-dashed border-slate-300 bg-slate-50 p-2.5 text-sm">
          <span className="min-w-0 flex-1"><strong>Episode {number}</strong> <span className="text-slate-600">· Blank slot</span></span>
          {canPlan && <Button type="button" size="sm" variant="outline" onClick={() => {
            setChosenSlot(number); setComposerError(''); onComposerOpenChange(true);
          }}>Fill episode {number}</Button>}
        </li>)}
      </ol>
      {outside.length > 0 && <div className="space-y-2 rounded-lg border border-amber-200 bg-amber-50/50 p-3">
        <p className="text-sm font-semibold">Existing episodes outside the current goal</p>
        <p className="text-xs text-slate-600">Lowering the goal did not remove these episodes or their work.</p>
        <ul className="space-y-2">{outside.map(({ number, episode }) => renderEpisode(episode, number))}</ul>
      </div>}
      {canPlan && <>
        <Button type="button" size="sm" disabled={!firstOpen} onClick={() => { setChosenSlot(null); setComposerError(''); onComposerOpenChange(true); }}><Plus className="mr-1 h-4 w-4" />Add planned episode</Button>
        <Dialog open={composerOpen} onOpenChange={(open) => { if (!working) { setComposerError(''); if (open) onComposerOpenChange(true); else closeComposer(); } }}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Build next episode</DialogTitle>
              <DialogDescription>Season {quarter} · {quarterlySeasons[quarter - 1]} {year}{activeSlot ? ' · Episode ' + activeSlot : ''}. {activeSlot ? 'Save an idea directly to this show’s season plan.' : 'All slots in this season are filled. Increase and save the episode goal to plan another.'}</DialogDescription>
            </DialogHeader>
            <form className="space-y-3" onSubmit={async (event) => {
              event.preventDefault(); if (!title.trim() || working || !activeSlot) return;
              setWorking(true); setComposerError(''); setMessage('');
              try {
                const id = await onCreate(title.trim(), year, quarter, concept.trim(), targetDate || null, activeSlot);
                if (!id) throw new Error();
                setTitle(''); setConcept(''); setTargetDate('');
                setMessage('Episode added to this season.');
                closeComposer();
              } catch { setComposerError('Could not add the episode. This slot may have changed in another tab. Close this form and refresh before trying again.'); }
              finally { setWorking(false); }
            }}>
              <label className="block text-sm font-semibold">Episode name<Input value={title} maxLength={120} required autoFocus placeholder="e.g. Show introduction" onChange={(e) => setTitle(e.target.value)} /></label>
              <label className="block text-sm font-semibold">Episode idea or notes<Textarea value={concept} placeholder="What’s this episode about?" onChange={(e) => setConcept(e.target.value)} /></label>
              <label className="block text-sm font-semibold">Target date (optional)<Input type="date" value={targetDate} onChange={(e) => setTargetDate(e.target.value)} /></label>
              {composerError && <p role="alert" className="text-sm text-rose-800">{composerError}</p>}
              <DialogFooter>
                <Button type="button" variant="outline" disabled={working} onClick={closeComposer}>Cancel</Button>
                <Button type="submit" disabled={working || !title.trim() || !activeSlot}>{working ? 'Saving…' : 'Save to season plan'}</Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </>}
      {canPlan && unscheduled.length > 0 && <div className="flex flex-wrap items-end gap-2">
        <label className="text-sm font-semibold">Existing unassigned episodes
          <select value={unassignedId} onChange={(e) => setUnassignedId(e.target.value)} className="block max-w-full rounded-md border bg-white px-2 py-1">
            <option value="">Choose an episode</option>{unscheduled.map((idea) => <option key={idea.id} value={idea.id}>{idea.title}</option>)}
          </select>
        </label>
        <Button type="button" size="sm" variant="outline" disabled={working || !unassignedId} onClick={async () => {
          setWorking(true); setError('');
          try { if (!(await onAssign(unassignedId, year, quarter))) throw new Error(); setUnassignedId(''); }
          catch { setError('Could not assign that episode.'); }
          finally { setWorking(false); }
        }}>Assign to this season</Button>
      </div>}
      {message && <p role="status" className="text-sm text-emerald-800">{message}</p>}
      {error && <p role="alert" className="text-sm text-rose-800">{error}</p>}
    </CardContent>
  </Card>;
}

