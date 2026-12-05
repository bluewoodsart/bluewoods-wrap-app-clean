import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import type { PodcastIdea } from './PodcastCentral';
import { planningYearForDate, quarterlySeasons, type Quarter } from './PodcastSeasonPlan';

export type EpisodeDetails = {
  title: string;
  concept: string;
  target_date: string | null;
  season_year: number | null;
  season_quarter: Quarter | null;
};

export default function PodcastEpisodeEditor({ idea, onSave }: { idea: PodcastIdea; onSave: (id: string, values: EpisodeDetails, expectedUpdatedAt: string) => Promise<boolean> }) {
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(idea.title);
  const [concept, setConcept] = useState(idea.concept);
  const [target, setTarget] = useState(idea.target_date ?? '');
  const [quarter, setQuarter] = useState<string>(idea.season_quarter?.toString() ?? '');
  const [seasonYear, setSeasonYear] = useState(String(idea.season_year ?? planningYearForDate()));
  const [openedAt, setOpenedAt] = useState(idea.updated_at);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (editing) return;
    setTitle(idea.title); setConcept(idea.concept); setTarget(idea.target_date ?? '');
    setQuarter(idea.season_quarter?.toString() ?? '');
    setSeasonYear(String(idea.season_year ?? planningYearForDate()));
    setOpenedAt(idea.updated_at);
  }, [idea, editing]);

  return <div className="mt-3 space-y-2">
    {!editing ? <Button type="button" size="sm" variant="outline" onClick={() => { setNotice(''); setError(''); setEditing(true); }}>Edit episode details</Button> :
      <form className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3" onSubmit={async (event) => {
        event.preventDefault();
        const year = Number(seasonYear);
        const q = Number(quarter) as Quarter;
        if (!title.trim() || (quarter && (!Number.isInteger(year) || year < 2020 || year > 2100 || q < 1 || q > 4))) {
          setError('Enter a title and a valid season year.'); return;
        }
        setSaving(true); setError('');
        try {
          const saved = await onSave(idea.id, { title: title.trim(), concept: concept.trim(), target_date: target || null,
            season_year: quarter ? year : null, season_quarter: quarter ? q : null }, openedAt);
          if (!saved) throw new Error();
          setEditing(false); setNotice('Episode details saved. Recordings and exports are unchanged.');
        } catch { setError('Could not save. If the episode changed in another tab, close this editor and reopen it before retrying.'); }
        finally { setSaving(false); }
      }}>
        <label className="block text-sm font-semibold">Episode title<Input value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={120} disabled={saving} /></label>
        <label className="block text-sm font-semibold">Episode notes<Textarea value={concept} onChange={(e) => setConcept(e.target.value)} disabled={saving} /></label>
        <div className="grid gap-2 sm:grid-cols-2">
          <label className="block text-sm font-semibold">Target date<Input type="date" value={target} onChange={(e) => setTarget(e.target.value)} disabled={saving} /></label>
          <label className="block text-sm font-semibold">Season
            <select className="block h-10 w-full rounded-md border border-slate-300 bg-white px-2" value={quarter} onChange={(e) => setQuarter(e.target.value)} disabled={saving}>
              <option value="">Unassigned</option>{quarterlySeasons.map((label, index) => <option value={index + 1} key={label}>Season {index + 1} · {label}</option>)}
            </select>
          </label>
        </div>
        {!!quarter && <label className="block text-sm font-semibold">Season year<Input className="w-28" type="number" min={2020} max={2100} value={seasonYear} onChange={(e) => setSeasonYear(e.target.value)} required disabled={saving} /></label>}
        <div className="flex flex-wrap gap-2">
          <Button size="sm" type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save episode details'}</Button>
          <Button size="sm" type="button" variant="outline" disabled={saving} onClick={() => { setEditing(false); setError(''); }}>Cancel</Button>
        </div>
      </form>}
    {notice && <p role="status" className="text-xs text-emerald-800">{notice}</p>}
    {error && <p role="alert" className="text-xs text-rose-800">{error}</p>}
  </div>;
}
