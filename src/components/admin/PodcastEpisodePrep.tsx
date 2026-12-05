import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { supabase } from '@/lib/supabase';

export const prepFields = [
  { title: 'Video', notes: 'video_notes', done: 'video_done', max: 4000, placeholder: 'Footage needed, editor notes, or video link' },
  { title: 'Script', notes: 'script_notes', done: 'script_done', max: 30000, placeholder: 'Write or paste the script, or note where it lives' },
  { title: 'Guests', notes: 'guest_names', done: 'guests_done', max: 4000, placeholder: 'Who’s involved, who’s invited, and who’s confirmed' },
  { title: 'Outreach', notes: 'outreach_notes', done: 'outreach_done', max: 8000, placeholder: 'Proposed or confirmed recording time (with time zone), replies, and next follow-up' },
] as const;

type DoneKey = typeof prepFields[number]['done'];
type NotesKey = typeof prepFields[number]['notes'];
type Prep = Record<DoneKey, boolean> & Record<NotesKey, string>;
export type PrepStatus = Partial<Record<DoneKey, boolean>>;
const blank: Prep = { video_notes: '', script_notes: '', guest_names: '', outreach_notes: '',
  video_done: false, script_done: false, guests_done: false, outreach_done: false };

export default function PodcastEpisodePrep({ episodeId, summary, onSaved }: {
  episodeId: string; summary?: PrepStatus; onSaved: (id: string, status: PrepStatus) => void;
}) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [draft, setDraft] = useState<Prep>(blank);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (!open) return;
    let active = true;
    setError(''); setNotice(''); setLoading(true);
    void (async () => {
      try {
        const { data, error: readError } = await supabase.from('bwb_podcast_episode_prep')
          .select('video_notes,script_notes,guest_names,outreach_notes,video_done,script_done,guests_done,outreach_done')
          .eq('idea_id', episodeId).maybeSingle();
        if (readError) throw readError;
        if (active) setDraft({ ...blank, ...(data as Prep | null) });
      } catch { if (active) setError('Could not load the checklist. Close and reopen to retry.'); }
      finally { if (active) setLoading(false); }
    })();
    return () => { active = false; };
  }, [open, episodeId]);

  return <div className="min-w-0 flex-1 space-y-2">
    <div className="flex flex-wrap gap-1.5" aria-label="Episode readiness">
      {prepFields.map(({ title, done }) => <span key={done} className={summary?.[done]
        ? 'rounded-full bg-emerald-100 px-2 py-1 text-xs font-semibold text-emerald-900'
        : 'rounded-full bg-slate-100 px-2 py-1 text-xs text-slate-700'}>{title}: {summary?.[done] ? 'Done' : 'To do'}</span>)}
      <Button variant="ghost" size="sm" type="button" aria-expanded={open} onClick={() => setOpen((value) => !value)} disabled={saving}>{open ? 'Hide checklist' : 'Open checklist'}</Button>
    </div>
    {open && <div className="space-y-3 rounded-lg border border-slate-200 p-3">
      <p className="text-xs text-slate-600">Private planning only. Saving does not send invitations or messages.</p>
      <Button asChild type="button" size="sm" variant="outline"><a href={'#podcast-episode-' + episodeId}>Open episode media and uploads</a></Button>
      {loading ? <p role="status" className="text-sm">Loading checklist…</p> : !error?.startsWith('Could not load') && <>
        {prepFields.map(({ title, notes, done, max, placeholder }) => <div key={done} className="space-y-1">
          <label className="block text-sm font-semibold">{title} notes<Textarea rows={2} placeholder={placeholder} maxLength={max}
            value={draft[notes]} disabled={saving} onChange={(event) => setDraft({ ...draft, [notes]: event.target.value })} /></label>
          <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={draft[done]} disabled={saving} onChange={(event) => setDraft({ ...draft, [done]: event.target.checked })} />{title} complete</label>
        </div>)}
        <Button type="button" size="sm" disabled={saving} onClick={async () => {
          setSaving(true); setError(''); setNotice('');
          try {
            const { error: writeError } = await supabase.from('bwb_podcast_episode_prep').upsert({ idea_id: episodeId, ...draft });
            if (writeError) throw writeError;
            onSaved(episodeId, draft);
            setNotice('Checklist saved.');
          } catch { setError('Could not save the checklist.'); }
          finally { setSaving(false); }
        }}>{saving ? 'Saving…' : 'Save checklist'}</Button>
      </>}
      {notice && <p role="status" className="text-sm text-emerald-800">{notice}</p>}
      {error && <p role="alert" className="text-sm text-rose-800">{error}</p>}
    </div>}
  </div>;
}
