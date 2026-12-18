import VoiceDictationButton from '@/components/ui/voice-dictation-button';
import { workAreas, type WorkArea } from './momentumWork';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { validDay, quadrantLabels, type Entry } from './momentumModel';

export type TaskInput = { workArea: '' | WorkArea; title: string; details: string; date: string; project: string; note: string; goal: string; band: '' | 'A' | 'B' | 'C'; rank: string; quadrant: string };
export default function MomentumTaskForm({ row, today, busy, onSave, onCancel }: {
  row?: Entry; today: string; busy: boolean;
  onSave: (input: TaskInput) => Promise<boolean>; onCancel?: () => void;
}) {
  const empty = {workArea: '' as const, title:'', details:'', date:today, project:'', note:'', goal:'', band:'' as const, rank:'1', quadrant:''};
  const [input, setInput] = useState<TaskInput>({ workArea: (row?.momentum_work_area ?? '') as TaskInput['workArea'], title: row?.title ?? '', details: row?.details ?? '', date: row?.due_date ?? (row ? '' : today), project: row?.momentum_project ?? '', note: row?.momentum_note ?? '', goal:row?.momentum_goal ?? '', band:row?.momentum_priority_band ?? '', rank:String(row?.momentum_priority_rank ?? 1), quadrant:String(row?.momentum_quadrant ?? '') });
  const [error, setError] = useState('');
  const dictate = (key: 'title'|'goal'|'details'|'project'|'note', text: string) => {
    if (!text.trim()) return;
    setInput(previous => ({...previous, [key]: [previous[key].trimEnd(), text.trim()].filter(Boolean).join(' ')}));
  };
  const field = 'bwb-field w-full rounded-md border p-2 text-sm';
  return <form aria-label={row ? 'Edit Momentum task' : 'Add Momentum task'} className="bwb-panel space-y-3 rounded-xl border p-4" onSubmit={async e => {
    e.preventDefault();
    if (!input.title.trim() || (input.date && !validDay(input.date))) { setError('Enter a task and a valid date, or leave the date blank.'); return; }
    if (input.title.length > 240 || input.goal.length > 240 || input.project.length > 240 || input.details.length > 4000 || input.note.length > 2000) { setError('Your dictated text is kept. Shorten Task, Goal and Project to 240 characters, Details to 4,000 and Progress note to 2,000 before saving.'); return; }
    setError('');
    if (await onSave(input) && !row) setInput(empty);
  }}>
    <h3 className="text-lg font-bold">{row ? 'Edit task' : 'What needs to move forward?'}</h3>
    <fieldset disabled={busy} className="space-y-3">
      <div className="space-y-1"><div className="flex items-center justify-between gap-3"><label htmlFor="momentum-title" className="text-sm">Task</label><VoiceDictationButton compact fieldName="Task" disabled={busy} onTranscript={text=>dictate('title',text)}/></div><input id="momentum-title" className={field} required maxLength={240} value={input.title} onChange={e => setInput({...input,title:e.target.value})}/>
        {input.title.length>240&&<p role="alert" className="text-sm">{input.title.length} / 240 characters. Shorten this text before saving.</p>}
      </div>
      <p className="bwb-muted text-sm">Name the next small action you can take, or tap the microphone and speak. Review the text before saving. Your browser may process speech online.</p>
      <div className="space-y-1"><div className="flex items-center justify-between gap-3"><label htmlFor="momentum-goal" className="text-sm">What goal does this move forward?</label><VoiceDictationButton compact fieldName="What goal does this move forward?" disabled={busy} onTranscript={text=>dictate('goal',text)}/></div><input id="momentum-goal" className={field} maxLength={240} value={input.goal} onChange={e=>setInput({...input,goal:e.target.value})}/>
        {input.goal.length>240&&<p role="alert" className="text-sm">{input.goal.length} / 240 characters. Shorten this text before saving.</p>}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-sm">Priority<select className={field} value={input.band} onChange={e=>setInput({...input,band:e.target.value as TaskInput['band']})}><option value="">Unranked</option><option value="A">A — Vital</option><option value="B">B — Important</option><option value="C">C — Optional</option></select></label>
        <label className="block text-sm">Order within priority<input className={field} type="number" min={1} max={999} step={1} required={!!input.band} disabled={!input.band} value={input.rank} onChange={e=>setInput({...input,rank:e.target.value})}/></label>
      </div>
      <label className="block text-sm">Importance and urgency<select className={field} value={input.quadrant} onChange={e=>setInput({...input,quadrant:e.target.value})}><option value="">Not yet reviewed</option>{Object.entries(quadrantLabels).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>
      <p className="bwb-muted text-sm">A1 comes before A2. A deadline alone does not make a task your top priority. Schedule important work before it becomes urgent.</p>
      <div className="space-y-1"><div className="flex items-center justify-between gap-3"><label htmlFor="momentum-details" className="text-sm">Details</label><VoiceDictationButton compact fieldName="Details" disabled={busy} onTranscript={text=>dictate('details',text)}/></div><textarea id="momentum-details" className={field} rows={3} maxLength={4000} value={input.details} onChange={e => setInput({...input,details:e.target.value})}/>
        {input.details.length>4000&&<p role="alert" className="text-sm">{input.details.length} / 4000 characters. Shorten this text before saving.</p>}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-sm">Date (optional)<input className={field} type="date" value={input.date} onChange={e => setInput({...input,date:e.target.value})}/></label>
        <div className="space-y-1"><div className="flex items-center justify-between gap-3"><label htmlFor="momentum-project" className="text-sm">Project or customer</label><VoiceDictationButton compact fieldName="Project or customer" disabled={busy} onTranscript={text=>dictate('project',text)}/></div><input id="momentum-project" className={field} maxLength={240} value={input.project} onChange={e => setInput({...input,project:e.target.value})}/>
          {input.project.length>240&&<p role="alert" className="text-sm">{input.project.length} / 240 characters. Shorten this text before saving.</p>}
        </div>
      </div>
      <p className="bwb-muted text-sm">Leave the date blank to keep this in Backlog.</p>
      <label className="block text-sm">Where does this work happen?<select className={field} value={input.workArea} onChange={e=>setInput({...input,workArea:e.target.value as TaskInput['workArea']})}><option value="">Not linked yet</option>{Object.entries(workAreas).map(([key,area])=><option key={key} value={key}>{area.label}</option>)}</select></label>
      <p className="bwb-muted text-sm">Choose the workspace to open from this task. Enter the actual work in that workspace.</p>
      <div className="space-y-1"><div className="flex items-center justify-between gap-3"><label htmlFor="momentum-note" className="text-sm">Progress note</label><VoiceDictationButton compact fieldName="Progress note" disabled={busy} onTranscript={text=>dictate('note',text)}/></div><textarea id="momentum-note" className={field} rows={2} maxLength={2000} value={input.note} onChange={e => setInput({...input,note:e.target.value})}/>
        {input.note.length>2000&&<p role="alert" className="text-sm">{input.note.length} / 2000 characters. Shorten this text before saving.</p>}
      </div>
      {error && <p role="alert">{error}</p>}
      <div className="flex gap-2"><Button type="submit">{busy ? 'Saving…' : row ? 'Save changes' : 'Add to Momentum'}</Button>{onCancel && <Button type="button" variant="outline" onClick={onCancel}>Cancel</Button>}</div>
    </fieldset>
  </form>;
}
