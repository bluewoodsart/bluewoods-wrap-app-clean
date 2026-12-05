import { useEffect, useState } from 'react';
import { CalendarDays, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { supabase } from '@/lib/supabase';
import type { PodcastIdea } from './PodcastCentral';

export type Quarter = 1 | 2 | 3 | 4;
export const quarterlySeasons = ['January–March', 'April–June', 'July–September', 'October–December'] as const;
export const defaultEpisodeGoal = 3;

export function planningYearForDate(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', month: 'numeric', year: 'numeric' }).formatToParts(now);
  const year = Number(parts.find((x) => x.type === 'year')?.value);
  return year + (parts.find((x) => x.type === 'month')?.value === '12' ? 1 : 0);
}

export default function PodcastSeasonPlan({
  showKey, ideas, canPlan, onCreate, onAssign, onRecord, composerOpen, onComposerOpenChange,
}: {
  showKey: string; ideas: PodcastIdea[]; canPlan: boolean;
  onCreate: (title: string, year: number, quarter: Quarter, concept: string, targetDate: string | null) => Promise<string | null>;
  onAssign: (id: string, year: number, quarter: Quarter) => Promise<boolean>;
  onRecord: (id: string) => void;
  composerOpen: boolean;
  onComposerOpenChange: (open: boolean) => void;
}) {
  const firstYear = planningYearForDate();
  const [year, setYear] = useState(firstYear);
  const [quarter, setQuarter] = useState<Quarter>(1);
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

  useEffect(() => {
    if (!canPlan) return;
    let active = true;
    setGoals({}); setLoading(true); setError('');
    void (async () => {
      try {
        const { data, error: readError } = await supabase.from('bwb_podcast_season_plans')
          .select('season_quarter,episode_goal').eq('show_key', showKey).eq('season_year', year);
        if (!active) return;
        if (readError) throw readError;
        setGoals(Object.fromEntries((data ?? []).map((row) => [row.season_quarter, row.episode_goal])));
      } catch {
        if (active) setError('Could not load saved episode targets for this year.');
      } finally { if (active) setLoading(false); }
    })();
    return () => { active = false; };
  }, [canPlan, showKey, year]);

  useEffect(() => { setGoalInput(String(goals[quarter] ?? defaultEpisodeGoal)); setMessage(''); }, [goals, quarter, year]);

  const planned = ideas.filter((idea) => idea.season_year === year && idea.season_quarter === quarter)
    .sort((a, b) => (a.created_at ?? '').localeCompare(b.created_at ?? '') || a.id.localeCompare(b.id));
  const unscheduled = ideas.filter((idea) => !idea.season_year || !idea.season_quarter);
  const goal = goals[quarter] ?? defaultEpisodeGoal;

  async function saveGoal() {
    const value = Number(goalInput);
    if (!Number.isInteger(value) || value < 1 || value > 30) { setError('Use an episode goal from 1 to 30.'); return; }
    setWorking(true); setError('');
    try {
      const { error: writeError } = await supabase.from('bwb_podcast_season_plans')
        .upsert({ show_key: showKey, season_year: year, season_quarter: quarter, episode_goal: value });
      if (writeError) throw writeError;
      setGoals((prev) => ({ ...prev, [quarter]: value }));
    } catch { setError('Could not save the episode goal.'); }
    finally { setWorking(false); }
  }

  return <Card id="podcast-season-plan" className="scroll-mt-5 border-slate-200 shadow-sm">
    <CardHeader><CardTitle className="flex items-center gap-2"><CalendarDays className="h-5 w-5 text-cyan-700" />Season &amp; episode plan</CardTitle></CardHeader>
    <CardContent className="space-y-4">
      <label className="flex flex-wrap items-center gap-2 text-sm font-semibold">
        Plan year
        <select value={year} disabled={working} onChange={(event) => setYear(Number(event.target.value))} className="rounded-md border border-slate-300 bg-white px-2 py-1">
          {[firstYear - 1, firstYear, firstYear + 1, firstYear + 2].map((value) => <option key={value}>{value}</option>)}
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
          <Input className="w-24" inputMode="numeric" type="number" min={1} max={30} value={goalInput} disabled={working || loading} onChange={(event) => setGoalInput(event.target.value)} />
        </label>
        <Button type="button" size="sm" variant="outline" disabled={working || loading || Number(goalInput) === goal} onClick={() => void saveGoal()}>Save goal</Button>
      </div>}
      {planned.length ? <ul className="space-y-2">{planned.map((idea, index) => <li key={idea.id} className="flex flex-wrap items-center gap-2 rounded border border-slate-200 p-2 text-sm">
        <span className="min-w-0 flex-1 break-words"><strong>Episode {index + 1}:</strong> {idea.title}</span>
        {canPlan && <Button type="button" size="sm" variant="outline" onClick={() => onRecord(idea.id)}>Select for recording</Button>}
      </li>)}</ul> : <p className="text-sm text-slate-600">No episodes in this season yet.</p>}
      {canPlan && <>
        <Button type="button" size="sm" onClick={() => { setComposerError(''); onComposerOpenChange(true); }}><Plus className="mr-1 h-4 w-4" />Add planned episode</Button>
        <Dialog open={composerOpen} onOpenChange={(open) => { if (!working) { setComposerError(''); onComposerOpenChange(open); } }}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Build next episode</DialogTitle>
              <DialogDescription>Season {quarter} · {quarterlySeasons[quarter - 1]} {year}. Save an idea directly to this show’s season plan.</DialogDescription>
            </DialogHeader>
            <form className="space-y-3" onSubmit={async (event) => {
              event.preventDefault(); if (!title.trim() || working) return;
              setWorking(true); setComposerError(''); setMessage('');
              try {
                const id = await onCreate(title.trim(), year, quarter, concept.trim(), targetDate || null);
                if (!id) throw new Error();
                setTitle(''); setConcept(''); setTargetDate('');
                setMessage('Episode added to this season.');
                onComposerOpenChange(false);
              } catch { setComposerError('Could not add the episode. Please try again.'); }
              finally { setWorking(false); }
            }}>
              <label className="block text-sm font-semibold">Episode name<Input value={title} maxLength={120} required autoFocus placeholder="e.g. Show introduction" onChange={(e) => setTitle(e.target.value)} /></label>
              <label className="block text-sm font-semibold">Episode idea or notes<Textarea value={concept} placeholder="What’s this episode about?" onChange={(e) => setConcept(e.target.value)} /></label>
              <label className="block text-sm font-semibold">Target date (optional)<Input type="date" value={targetDate} onChange={(e) => setTargetDate(e.target.value)} /></label>
              {composerError && <p role="alert" className="text-sm text-rose-800">{composerError}</p>}
              <DialogFooter>
                <Button type="button" variant="outline" disabled={working} onClick={() => onComposerOpenChange(false)}>Cancel</Button>
                <Button type="submit" disabled={working || !title.trim()}>{working ? 'Saving…' : 'Save to season plan'}</Button>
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

