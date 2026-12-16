import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { validDay, type Entry } from './momentumModel';

export type TaskInput = { title: string; details: string; date: string; project: string; note: string };
export default function MomentumTaskForm({ row, today, busy, onSave, onCancel }: {
  row?: Entry; today: string; busy: boolean;
  onSave: (input: TaskInput) => Promise<boolean>; onCancel?: () => void;
}) {
  const [input, setInput] = useState<TaskInput>({ title: row?.title ?? '', details: row?.details ?? '', date: row?.due_date ?? (row ? '' : today), project: row?.momentum_project ?? '', note: row?.momentum_note ?? '' });
  const [error, setError] = useState('');
  const field = 'bwb-field w-full rounded-md border p-2 text-sm';
  return <form aria-label={row ? 'Edit Momentum task' : 'Add Momentum task'} className="bwb-panel space-y-3 rounded-xl border p-4" onSubmit={async e => {
    e.preventDefault();
    if (!input.title.trim() || (input.date && !validDay(input.date))) { setError('Enter a task and a valid date, or leave the date blank.'); return; }
    setError('');
    if (await onSave(input) && !row) setInput({title:'', details:'', date:today, project:'', note:''});
  }}>
    <h3 className="text-lg font-bold">{row ? 'Edit task' : 'What needs to move forward?'}</h3>
    <fieldset disabled={busy} className="space-y-3">
      <label className="block text-sm">Task<input className={field} required maxLength={240} value={input.title} onChange={e => setInput({...input,title:e.target.value})}/></label>
      <label className="block text-sm">Details<textarea className={field} rows={3} maxLength={4000} value={input.details} onChange={e => setInput({...input,details:e.target.value})}/></label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-sm">Date (optional)<input className={field} type="date" value={input.date} onChange={e => setInput({...input,date:e.target.value})}/></label>
        <label className="block text-sm">Project or customer<input className={field} maxLength={240} value={input.project} onChange={e => setInput({...input,project:e.target.value})}/></label>
      </div>
      <p className="bwb-muted text-sm">Leave the date blank to keep this in Backlog.</p>
      <label className="block text-sm">Progress note<textarea className={field} rows={2} maxLength={2000} value={input.note} onChange={e => setInput({...input,note:e.target.value})}/></label>
      {error && <p role="alert">{error}</p>}
      <div className="flex gap-2"><Button type="submit">{busy ? 'Saving…' : row ? 'Save changes' : 'Add to Momentum'}</Button>{onCancel && <Button type="button" variant="outline" onClick={onCancel}>Cancel</Button>}</div>
    </fieldset>
  </form>;
}
