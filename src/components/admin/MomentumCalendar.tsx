import { useMemo, useState, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { calendarDays, monthShift, pending, shiftDay, validDay, type Entry } from './momentumModel';

const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const format = (day: string, variant: 'day' | 'month' | 'short') => new Intl.DateTimeFormat('en-US', {
  timeZone: 'UTC', ...(variant === 'day' ? {dateStyle:'full'} : variant === 'month' ? {month:'long',year:'numeric'} : {month:'short',day:'numeric'}),
}).format(new Date(day + 'T12:00:00Z'));
const inputStyle = 'bwb-field block w-full min-w-0 rounded-md border border-slate-300 bg-white p-2';

export interface CalendarItem { title: string; date: string; details: string; type: 'task' | 'appointment' }
interface Props {
  rows: Entry[]; today: string; date: string; selectDate: (date: string) => void;
  renderRow: (row: Entry) => ReactNode; addItem: (item: CalendarItem) => Promise<boolean>; busy: boolean;
}

export default function MomentumCalendar({rows,today,date,selectDate,renderRow,addItem,busy}: Props) {
  const [mode,setMode]=useState<'week'|'month'>('week');
  const [draft,setDraft]=useState<CalendarItem | null>(null);
  const days = calendarDays(date,mode);
  const index = useMemo(() => {
    const grouped = new Map<string,Entry[]>();
    for(const row of rows) {
      if (!row.due_date) continue;
      const day = grouped.get(row.due_date) ?? [];
      day.push(row);
      grouped.set(row.due_date, day);
    }
    return grouped;
  },[rows]);
  const list=index.get(date) ?? [];
  const appointments=list.filter(r=>r.category==='appointment' && pending(r.momentum_state));
  const work=list.filter(r=>r.category!=='appointment' && pending(r.momentum_state));
  const closed=list.filter(r=>!pending(r.momentum_state));
  function move(direction: number) { selectDate(mode==='week' ? shiftDay(date,direction*7) : monthShift(date,direction)); }
  function dayLabel(day: string, tasks: Entry[], events: Entry[]) {
    return [format(day,'day'), tasks.length ? tasks.length + ' open steps' : '', events.length ? events.length + ' appointments' : ''].filter(Boolean).join(', ');
  }
  return <section aria-label="BWB Calendar" className="min-w-0 space-y-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h3 className="bwb-heading text-xl font-black">Calendar</h3><p className="text-sm bwb-muted text-slate-600">Appointments and microsteps, together in BWB.</p></div>
      <Button size="sm" type="button" disabled={busy} onClick={()=>setDraft({title:'',date,details:'',type:'task'})}><Plus className="mr-1 h-4 w-4"/>Add to calendar</Button>
    </div>
    <div className="bwb-panel space-y-3 rounded-xl border border-slate-200 p-2 sm:p-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button size="icon" variant="outline" type="button" aria-label={'Previous '+mode} onClick={()=>move(-1)}><ChevronLeft className="h-4 w-4"/></Button>
        <Button size="icon" variant="outline" type="button" aria-label={'Next '+mode} onClick={()=>move(1)}><ChevronRight className="h-4 w-4"/></Button>
        <Button variant="outline" size="sm" type="button" onClick={()=>selectDate(today)}>Go to today</Button>
        <div className="ml-auto flex gap-1" aria-label="Calendar range">
          <Button size="sm" type="button" variant={mode==='week'?'default':'ghost'} aria-pressed={mode==='week'} onClick={()=>setMode('week')}>Week</Button>
          <Button size="sm" type="button" variant={mode==='month'?'default':'ghost'} aria-pressed={mode==='month'} onClick={()=>setMode('month')}>Month</Button>
        </div>
      </div>
      <h4 className="font-bold">{mode==='week' ? format(days[0],'short') + ' to ' + format(days[6],'short') + ', ' + days[6].slice(0,4) : format(date,'month')}</h4>
      <div className="bwb-panel grid grid-cols-7 overflow-hidden rounded-lg border border-slate-200" aria-label={mode==='week' ? 'Week days' : 'Month days'}>
        {weekdays.map(d=><div key={d} className="bwb-elevated bg-slate-100 py-2 text-center text-[10px] font-bold bwb-muted text-slate-600 sm:text-xs">{d}</div>)}
        {days.map(day=>{
          const entries=index.get(day)??[];
          const events=entries.filter(r=>r.category==='appointment'&&pending(r.momentum_state));
          const tasks=entries.filter(r=>r.category!=='appointment'&&pending(r.momentum_state));
          const previews=[...events,...tasks];
          const unrelated=mode==='month'&&day.slice(0,7)!==date.slice(0,7);
          return <button type="button" key={day} aria-label={dayLabel(day,tasks,events)} aria-pressed={day===date} aria-current={day===today?'date':undefined}
            data-outside={unrelated} onClick={()=>selectDate(day)} className={'bwb-calendar-day min-w-0 border-r border-t border-slate-200 p-1 text-left focus-visible:z-10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-600 md:p-2 ' +
              (day===date?'bg-violet-100 text-violet-950 ':unrelated?'bg-slate-50 text-slate-500 ':'bg-white text-slate-900 hover:bg-slate-50 ') +
              (mode==='week'?'min-h-16 md:min-h-28':'min-h-12 md:min-h-20')}>
            <span className={'bwb-calendar-number block text-center text-xs font-bold md:text-left '+(day===today?'text-violet-800':'')}>{Number(day.slice(-2))}</span>
            {(tasks.length>0||events.length>0)&&<span className="mt-1 flex justify-center gap-0.5 text-[9px] md:hidden">
              {events.length>0&&<span data-kind="appointment" className="bwb-calendar-pill rounded bg-violet-200 px-0.5 font-bold text-violet-950">{events.length}</span>}
              {tasks.length>0&&<span className="bwb-calendar-pill rounded bg-cyan-100 px-0.5 font-bold text-cyan-950">{tasks.length}</span>}
            </span>}
            <span className="mt-1 hidden space-y-1 md:block">
              {previews.slice(0,mode==='week'?2:1).map(e=><span key={e.id} title={e.title} data-kind={e.category} className={'bwb-calendar-pill block truncate rounded px-1 py-0.5 text-[10px] '+(e.category==='appointment'?'bg-violet-200 text-violet-950':'bg-cyan-50 text-cyan-950')}>{e.title}</span>)}
              {previews.length>(mode==='week'?2:1)&&<span className="block text-[10px] bwb-muted text-slate-600">+{previews.length-(mode==='week'?2:1)} more</span>}
            </span>
          </button>;
        })}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs bwb-muted text-slate-600"><span className="bwb-appointment-label font-bold text-violet-800">Purple:</span> appointments · <span className="bwb-eyebrow font-bold text-cyan-800">Blue:</span> open steps</p>
        <label className="flex items-center gap-2 text-xs">Jump to <input type="date" className="bwb-field min-w-0 rounded border p-1 text-sm" value={date} onChange={e=>validDay(e.target.value)&&selectDate(e.target.value)}/></label>
      </div>
    </div>
    {draft&&<form className="bwb-elevated space-y-3 rounded-xl border border-violet-200 bg-violet-50 p-4" onSubmit={async e=>{
      e.preventDefault(); if(!validDay(draft.date)||!draft.title.trim())return;
      if(await addItem(draft)){selectDate(draft.date);setDraft(null);}
    }}>
      <h4 className="font-bold">Add to calendar</h4>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-sm">Type<select className={inputStyle} value={draft.type} onChange={e=>setDraft({...draft,type:e.target.value as CalendarItem['type']})}><option value="task">Microstep</option><option value="appointment">Appointment</option></select></label>
        <label className="text-sm">Date<input required type="date" className={inputStyle} value={draft.date} onChange={e=>setDraft({...draft,date:e.target.value})}/></label>
      </div>
      <label className="block text-sm">Title<input autoFocus required maxLength={240} className={inputStyle} value={draft.title} onChange={e=>setDraft({...draft,title:e.target.value})}/></label>
      <label className="block text-sm">Details (optional)<textarea maxLength={2000} className={inputStyle} value={draft.details} onChange={e=>setDraft({...draft,details:e.target.value})}/></label>
      <div className="flex gap-2"><Button type="submit" disabled={busy}>Save to calendar</Button><Button type="button" variant="outline" disabled={busy} onClick={()=>setDraft(null)}>Cancel</Button></div>
    </form>}
    <div className="space-y-4">
      <h4 className="text-lg font-black">{format(date,'day')}</h4>
      {appointments.length>0&&<div className="space-y-2"><h5 className="bwb-appointment-label font-bold text-violet-800">Appointments</h5><ul className="space-y-2">{appointments.map(renderRow)}</ul></div>}
      {work.length>0&&<div className="space-y-2"><h5 className="bwb-eyebrow font-bold text-cyan-900">Open microsteps</h5><ul className="space-y-2">{work.map(renderRow)}</ul></div>}
      {!appointments.length&&!work.length&&<p className="text-sm bwb-muted text-slate-600">No appointments or open steps on this date.</p>}
      {closed.length>0&&<details className="bwb-panel rounded-xl border p-3"><summary className="cursor-pointer font-semibold">Finished and other closed items ({closed.length})</summary><ul className="mt-2 space-y-2">{closed.map(renderRow)}</ul></details>}
    </div>
  </section>;
}
