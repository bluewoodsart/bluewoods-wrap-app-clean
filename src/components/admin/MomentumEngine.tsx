import MomentumExpenseProgress from './MomentumExpenseProgress';
import { linkedWork, workAreas } from './momentumWork';
import MomentumHandoff from './MomentumHandoff';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { BwbThemeToggle } from '@/components/bwb/BwbTheme';
import type { useBwbTheme } from '@/components/bwb/useBwbTheme';
import MomentumGoals, { type GoalInput } from './MomentumGoals';
import { areaOf, allowed, categoryOf, categoryTitles, isBacklog, isGoalRow, type Area } from './momentumGoalsModel';
import MomentumCalendar, { type CalendarItem } from './MomentumCalendar';
import MomentumRequests from './MomentumRequests';
import MomentumTaskForm, { type TaskInput } from './MomentumTaskForm';
import { supabase } from '@/lib/supabase';
import { order, priorityLabel, quadrantLabels, actionable, dayKey, dimensions, groups, isWin, labels, pending, scheduled, shiftDay, skills, validDay, victories, type Entry, type State } from './momentumModel';

const views = ['Today', 'Pick up today', 'Tomorrow', 'Calendar', 'Goals', 'Backlog', 'Weekly Review', 'Assistant Requests', 'Daily Victory Report', 'Skill Forest'] as const;
const recording = '/admin?tab=marketing&section=podcasts&show=press-play#podcast-recording-room';
const dateLabel = (date: string) => date ? new Intl.DateTimeFormat('en-US', { dateStyle: 'full', timeZone: 'UTC' }).format(new Date(date + 'T12:00:00Z')) : '';
const dates = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value);
const field = 'bwb-field w-full min-w-0 rounded-md border border-slate-300 bg-white p-2 text-sm';
const list = (items: Entry[]) => items.length ? <ul className="list-disc space-y-1 pl-5 text-sm">{items.map(r => <li key={r.id}>{r.title}{r.momentum_note ? ': ' + r.momentum_note : ''}</li>)}</ul> : <p className="text-sm bwb-muted text-slate-500">None recorded.</p>;

export default function MomentumEngine({appearance}:{appearance:ReturnType<typeof useBwbTheme>}) {
  const [now, setNow] = useState(dayKey);
  useEffect(() => { const t = window.setInterval(() => setNow(dayKey()), 30_000); return () => window.clearInterval(t); }, []);
  const tomorrow = shiftDay(now, 1);
  const [params, setParams] = useSearchParams();
  const [view, setView] = useState<typeof views[number]>(params.get('view') === 'handoff' ? 'Pick up today' : params.get('view') === 'assistant-requests' ? 'Assistant Requests' : params.get('view') === 'weekly-review' ? 'Weekly Review' : params.get('view') === 'calendar' ? 'Calendar' : params.get('view') === 'goals' ? 'Goals' : params.get('view') === 'backlog' ? 'Backlog' : 'Today');
  const calendarDate = params.get('date');
  const [selected, setSelected] = useState(validDay(calendarDate) ? calendarDate : now);
  function setCalendarDate(date: string) {
    setSelected(date);
    setParams(prev => { const next = new URLSearchParams(prev); next.set('view', 'calendar'); next.set('date', date); return next; }, {replace:true});
  }
  function changeView(v: typeof views[number]) {
    setView(v); setEdit(null); setTaskEdit(null);
    if (v === 'Pick up today') setParams(prev=>{const p=new URLSearchParams(prev);p.set('view','handoff');p.delete('date');return p;},{replace:true});
    else if (v === 'Calendar') setCalendarDate(selected);
    else if (v === 'Backlog' || v === 'Goals' || v === 'Weekly Review' || v === 'Assistant Requests') setParams(prev=>{const p=new URLSearchParams(prev);p.set('view',v.toLowerCase().replace(/ /g,'-'));p.delete('date');return p;},{replace:true});
    else if (params.has('view')) setParams(prev => {const next=new URLSearchParams(prev);next.delete('view');next.delete('date');return next;},{replace:true});
  }
  const [backlogFilter,setBacklogFilter]=useState<'All'|Area>('All');
  const [dimension, setDimension] = useState<keyof typeof dimensions>('Project');
  const [rows, setRows] = useState<Entry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const flight = useRef(false);
  const [taskEdit, setTaskEdit] = useState<Entry | null>(null);
  const [edit, setEdit] = useState<{ row: Entry; action: 'deferred' | 'blocked' | 'split' | 'answer' | 'schedule'; text: string; date: string } | null>(null);

  const [requestTask,setRequestTask] = useState<Entry|null>(null);

  const reload = useCallback(async () => {
    const all: Entry[] = [];
    for (let start=0;;start+=500) {
      const { data, error: err } = await supabase.from('bwb_owner_daily_tasks').select('momentum_work_area,momentum_priority_band,momentum_priority_rank,momentum_quadrant,id,title,category,details,due_date,completed_at,updated_at,priority,momentum_state,momentum_kind,momentum_parent,momentum_project,momentum_department,momentum_role,momentum_function,momentum_goal,momentum_skill,momentum_person,momentum_note,momentum_answer,momentum_history').not('momentum_owner','is',null).order('due_date').order('id').range(start,start+499);
      if (err) throw err;
      all.push(...(data ?? []) as Entry[]);
      if (!data || data.length < 500) break;
    }
    setRows(all);
  }, []);
  useEffect(() => {
    reload().catch(() => setError('Could not load Momentum. Use Refresh to try again.')).finally(() => setLoading(false));
  }, [reload]);

  async function save(row: Entry, changes: Partial<Entry>, children?: string[]) {
    if (flight.current) return;
    flight.current = true; setBusy(true); setError(''); setStatus('');
    try {
      if (children) {
        const { error: err } = await supabase.rpc('bwb_momentum_split', { task_id: row.id, previous_update: row.updated_at, titles: children });
        if (err) throw err;
        await reload();
      } else {
        const { data, error: err } = await supabase.from('bwb_owner_daily_tasks').update(changes).eq('id', row.id).eq('updated_at', row.updated_at).select().maybeSingle();
        if (err || !data) throw err ?? new Error('Task changed in another tab.');
        setRows(prev => prev.map(item => item.id === row.id ? data as Entry : item));
      }
      setEdit(null); setStatus('Saved.');
    } catch { setError('Could not confirm the save. Refresh before trying again.'); }
    finally { setBusy(false); flight.current = false; }
  }

  async function addCalendarItem(item: CalendarItem) {
    if (flight.current || !validDay(item.date) || !item.title.trim()) return false;
    flight.current = true; setBusy(true); setError(''); setStatus('');
    try {
      const { data: {user}, error: userError } = await supabase.auth.getUser();
      if (userError || !user) throw userError ?? new Error('Owner session required');
      const {data,error:insertError}=await supabase.from('bwb_owner_daily_tasks').insert({
        title:item.title.trim(),due_date:item.date,details:item.details.trim() || null,category:item.type === 'appointment' ? 'appointment' : 'momentum',
        context:item.type==='appointment'?'errands':'anywhere',momentum_key:'calendar:'+crypto.randomUUID(),momentum_owner:user.id,
        momentum_project:item.type==='appointment'?'Personal calendar':'Calendar',momentum_function:item.type==='appointment'?'Appointment':'Planning',
        momentum_person:'Owner',momentum_role:'Owner',
      }).select().single();
      if(insertError || !data)throw insertError ?? new Error('Calendar save could not be confirmed');
      setRows(prev=>[...prev,data as Entry]); setStatus('Saved to calendar.'); return true;
    } catch { setError('Could not confirm the calendar save. Refresh to check before retrying.'); return false; }
    finally {setBusy(false);flight.current=false;}
  }

  async function saveTask(input: TaskInput, row?: Entry) {
    if (input.workArea && !Object.prototype.hasOwnProperty.call(workAreas, input.workArea)) return false;
    if (flight.current || !input.title.trim() || (input.date && !validDay(input.date))) return false;
    if ((input.band && (!['A','B','C'].includes(input.band) || !Number.isInteger(Number(input.rank)) || Number(input.rank) < 1 || Number(input.rank) > 999)) || (input.quadrant && !['1','2','3','4'].includes(input.quadrant))) {setError('Choose a valid priority order and importance/urgency choice.'); return false;}
    flight.current = true; setBusy(true); setError(''); setStatus('');
    try {
      const changes = {
        momentum_work_area: input.workArea || null,
        momentum_goal: input.goal.trim(),
        momentum_priority_band: input.band || null, momentum_priority_rank: input.band ? Number(input.rank) : null,
        momentum_quadrant: input.quadrant ? Number(input.quadrant) : null,
        title: input.title.trim(), details: input.details.trim() || null,
        due_date: input.date || null, momentum_project: input.project.trim() || 'General',
        momentum_note: input.note.trim() || null,
        category: !input.date ? (row?.category.startsWith('backlog:') ? row.category : 'backlog:' + (row ? categoryOf(row) : 'other')) : row?.category ?? 'momentum',
      };
      let saved: Entry;
      if (row) {
        const {data,error:err} = await supabase.from('bwb_owner_daily_tasks').update(changes).eq('id',row.id).eq('updated_at',row.updated_at).select().maybeSingle();
        if (err || !data) throw err ?? new Error('Task changed in another tab');
        saved = data as Entry;
        setRows(previous => previous.map(item => item.id === row.id ? saved : item));
      } else {
        const {data:{user},error:userError} = await supabase.auth.getUser();
        if (userError || !user) throw userError ?? new Error('Owner session required');
        const {data,error:err} = await supabase.from('bwb_owner_daily_tasks').insert({...changes,
          momentum_owner:user.id, momentum_key:'capture:'+crypto.randomUUID(),
          momentum_department:'Business', momentum_person:'Owner', momentum_role:'Owner', context:'anywhere',
        }).select().single();
        if (err || !data) throw err ?? new Error('Save not confirmed');
        saved = data as Entry;
        setRows(previous => [...previous,saved]);
      }
      setTaskEdit(null);
      setStatus(row ? 'Task updated.' : input.date ? 'Added to Momentum for ' + input.date + '.' : 'Added to Backlog.');
      return true;
    } catch { setError('Could not confirm the save. Your text is kept here. Refresh before trying again.'); return false; }
    finally { setBusy(false); flight.current = false; }
  }

  async function addGoal(goal:GoalInput) {
    const title=goal.title.trim();
    if(flight.current||!title||!allowed[goal.area].includes(goal.category))return false;
    if(rows.some(r=>isGoalRow(r)&&r.momentum_department===goal.area&&categoryOf(r)===goal.category&&r.momentum_goal.toLowerCase()===title.toLowerCase())){setError('That goal is already in this category.');return false;}
    flight.current=true;setBusy(true);setError('');setStatus('');
    try {
      const {data:{user},error:userError}=await supabase.auth.getUser();
      if(userError||!user) throw userError??new Error('Owner session required');
      const core={momentum_owner:user.id,momentum_person:'Owner',momentum_role:'Owner',momentum_goal:title,momentum_department:goal.area,momentum_project:goal.area==='Personal'?'Personal goals':'Business goals'};
      const key='goal:'+goal.area+':'+goal.category+':'+title.toLowerCase();
      const values=[{...core,title,momentum_key:key,category:'goal:'+goal.category}];
      if(goal.step.trim())values.push({...core,title:goal.step.trim(),momentum_key:'first:'+key,category:'backlog:'+goal.category});
      const {data,error:err}=await supabase.from('bwb_owner_daily_tasks').insert(values).select();
      if(err||!data?.length)throw err??new Error('Goal save could not be confirmed');
      setRows(prev=>[...prev,...data as Entry[]]);setStatus('Goal saved.');return true;
    }catch{setError('Could not confirm the goal save. Refresh before trying again.');return false;}
    finally{setBusy(false);flight.current=false;}
  }

  const onEdit = (row: Entry, action: NonNullable<typeof edit>['action']) => {
    setEdit({ row, action, text: action === 'answer' ? row.momentum_answer ?? '' : '', date: action === 'schedule' ? now : shiftDay(row.due_date && row.due_date > now ? row.due_date : now, 1) });
  };
  const actions = (row: Entry, prominent = false) => {
    const done = row.momentum_kind === 'task' && pending(row.momentum_state);
    const destination = linkedWork(row);
    return <div className="flex flex-wrap gap-2">
      {row.momentum_work_area==='expenses' && <div className="w-full"><MomentumExpenseProgress taskId={row.id}/></div>}
      {destination && <Button size="sm" asChild><Link to={destination.href + '&momentumTask=' + encodeURIComponent(row.id)}>Open {destination.label.toLowerCase()}</Link></Button>}
      <Button size="sm" variant="outline" disabled={busy} onClick={() => {setEdit(null); setTaskEdit(row);}}>Edit task</Button>
      <Button size="sm" variant="outline" disabled={busy} onClick={() => {setRequestTask(row);changeView('Assistant Requests');}}>Ask assistant</Button>
      {row.momentum_kind === 'exercise' && <><Button size="sm" disabled={busy} onClick={() => onEdit(row,'answer')}>{row.momentum_answer ? 'Edit written answer' : 'Write answer'}</Button><Button size="sm" variant="outline" asChild><Link to={recording}>Record in Press Play</Link></Button></>}
      {done && <>
        <Button size={prominent ? 'default' : 'sm'} disabled={busy} onClick={() => void save(row, {momentum_state: 'completed'})}>{prominent ? 'Complete Next MicroStep' : 'Complete'}</Button>
        <Button size="sm" variant="outline" disabled={busy} onClick={() => void save(row, {momentum_state: 'already_completed'})}>Already completed</Button>
      </>}
      {pending(row.momentum_state) && <>
        <Button size="sm" variant="outline" disabled={busy} onClick={() => void save(row, {momentum_state: 'not_needed'})}>Not needed</Button>
        <Button size="sm" variant="outline" disabled={busy} onClick={() => onEdit(row,row.due_date ? 'deferred' : 'schedule')}>{row.due_date ? 'Defer' : 'Schedule'}</Button>
        {row.momentum_state === 'blocked' ? <Button size="sm" variant="outline" disabled={busy} onClick={() => void save(row,{momentum_state:'open',momentum_note:null})}>Unblock</Button> : <Button size="sm" variant="outline" disabled={busy} onClick={() => onEdit(row,'blocked')}>Blocked</Button>}
        {row.momentum_kind === 'task' && <Button size="sm" variant="outline" disabled={busy} onClick={() => onEdit(row,'split')}>Break into smaller steps</Button>}
      </>}
    </div>;
  };
  const day = view === 'Tomorrow' ? tomorrow : view === 'Calendar' || view === 'Daily Victory Report' ? selected : now;
  const taskRows=rows.filter(r=>!isGoalRow(r));
  const backlog=taskRows.filter(r=>isBacklog(r)&&pending(r.momentum_state)&&(backlogFilter==='All'||areaOf(r)===backlogFilter)).sort(order);
  const visible = scheduled(taskRows, day, view === 'Today');
  const next = visible.filter(r => r.momentum_kind === 'task' && actionable(r.momentum_state))[0];
  const wins = victories(taskRows, day);
  const deferred = taskRows.filter(r => r.momentum_history.some(h => h.state === 'deferred' && (h.from_date === day || (!h.from_date && dayKey(new Date(h.at)) === day))));
  const renderRow = (row: Entry) => <li key={row.id} data-bwb-outcome={isWin(row.momentum_state) ? 'victory' : row.momentum_state} className="bwb-row min-w-0 space-y-2 rounded-xl border border-slate-200 p-3">
    <p className="bwb-status-label text-xs font-semibold bwb-muted text-slate-600">{row.momentum_project} · {labels[row.momentum_state]}{row.momentum_parent ? ' · Smaller step' : ''}{row.due_date && row.due_date < now && pending(row.momentum_state) ? ' · Carryover' : ''}</p>
    <h3 className="break-words font-bold">{priorityLabel(row)} · {row.title}</h3>
    {row.momentum_goal && <p className="text-sm">Goal: {row.momentum_goal}</p>}
    {row.momentum_quadrant && <p className="text-sm">{quadrantLabels[row.momentum_quadrant]}</p>}
    {row.details && <p className="whitespace-pre-wrap break-words text-sm bwb-muted text-slate-600">{row.details}</p>}
    {row.momentum_note && <p className="break-words text-sm bwb-muted text-slate-600">{row.momentum_note}</p>}
    {row.momentum_answer && <p className="whitespace-pre-wrap break-words text-sm">{row.momentum_answer}</p>}
    {actions(row)}
  </li>;
  const equipment = visible.filter(r => r.category === 'equipment');
  return <section className="min-w-0 space-y-5" aria-label="Momentum">
    <header className="flex flex-wrap items-start justify-between gap-4"><div><p className="bwb-eyebrow text-xs font-bold uppercase tracking-widest text-cyan-700">Owner Command Center</p><h2 className="bwb-heading text-3xl font-black">Momentum</h2><p className="text-sm bwb-muted text-slate-600">One actionable step at a time. Dates use Eastern time.</p></div><BwbThemeToggle {...appearance}/></header>
    <nav aria-label="Momentum views" className="flex flex-wrap gap-2">{views.map(v => <Button key={v} type="button" size="sm" variant={view === v ? 'default' : 'outline'} aria-pressed={view === v} onClick={() => {setRequestTask(null);changeView(v);}}>{v}</Button>)}</nav>
    {error && <p role="alert" className="bwb-error text-sm text-rose-800">{error} <button type="button" className="underline" onClick={() => {setError(''); void reload().catch(() => setError('Could not refresh Momentum.'));}}>Refresh</button></p>}
    {status && <p role="status" className="bwb-victory text-sm font-semibold text-emerald-800">{status}</p>}
    {loading ? <p role="status">Loading Momentum…</p> : <>
      {(view === 'Today' || view === 'Pick up today') && <MomentumHandoff rows={rows.filter(r=>!isGoalRow(r))} today={now} renderRow={renderRow} expanded={view==='Pick up today'}/>}
      {view === 'Assistant Requests' && <MomentumRequests key={requestTask?.id??'general'} task={requestTask}/>}
      {view !== 'Assistant Requests' && (taskEdit ? <MomentumTaskForm key={taskEdit.id} row={taskEdit} today={now} busy={busy} onSave={input => saveTask(input,taskEdit)} onCancel={() => setTaskEdit(null)}/> : <MomentumTaskForm today={now} busy={busy} onSave={input => saveTask(input)}/>)}
      {['Today','Tomorrow','Daily Victory Report'].includes(view) && <div className="flex flex-wrap items-center gap-2"><p className="font-semibold">{dateLabel(day)}</p>{view === 'Daily Victory Report' && <label className="text-sm">Choose date <input className="bwb-field rounded border p-1" type="date" value={selected} onChange={e => dates(e.target.value) && setSelected(e.target.value)} /></label>}</div>}
      {view === 'Today' && <Card className="bwb-elevated bwb-emphasis border-cyan-300 bg-cyan-50"><CardHeader><p className="text-xs font-black uppercase tracking-widest bwb-eyebrow text-cyan-800">Your next microstep</p><CardTitle>{next ? priorityLabel(next) + ' · ' + next.title : 'No actionable steps due today'}</CardTitle></CardHeader><CardContent>{next?.momentum_goal && <p className="mb-3 text-sm">Goal: {next.momentum_goal}</p>}{next && actions(next,true)}</CardContent></Card>}
      {edit && <form className="bwb-elevated space-y-3 rounded-lg border bg-slate-50 p-4" onSubmit={e => {
        e.preventDefault();
        const value = edit.text.trim();
        if (edit.action === 'split') { const children = [...new Set(value.split('\n').map(s => s.trim()).filter(Boolean))]; if (children.length < 2 || children.length > 8 || children.some(s => s.length > 240)) {setError('Enter 2 to 8 different steps, one per line, up to 240 characters each.');return;} void save(edit.row,{},children); }
        else if (edit.action === 'deferred') { if (!validDay(edit.date) || (edit.row.due_date && edit.date <= edit.row.due_date) || edit.date < now) {setError('Choose a later date.');return;} void save(edit.row,{momentum_state:'deferred',due_date:edit.date,momentum_note:value||null}); }
        else if(edit.action==='schedule'){if(!validDay(edit.date)||edit.date<now){setError('Choose today or a later date.');return;}void save(edit.row,{due_date:edit.date,momentum_state:edit.row.momentum_state==='blocked'?'blocked':'open'});}
        else if (edit.action === 'answer') void save(edit.row,{momentum_answer:value,momentum_state:'completed'});
        else void save(edit.row,{momentum_state:'blocked',momentum_note:value||null});
      }}>
        <h3 className="font-bold">{edit.row.title}</h3>
        {(edit.action === 'deferred' || edit.action === 'schedule') && <label className="block text-sm">New date<input required className={field} type="date" min={edit.row.due_date ? shiftDay(edit.row.due_date,1) : now} value={edit.date} onChange={e => setEdit({...edit,date:e.target.value})}/></label>}
        {edit.action!=='schedule'&&<label className="block text-sm">{edit.action === 'split' ? 'Smaller steps, one per line' : edit.action === 'answer' ? 'Your answer' : edit.action === 'blocked' ? 'What is blocking this?' : 'Reason (optional)'}
          <textarea className={field} required={edit.action !== 'deferred'} maxLength={edit.action === 'answer' ? 4000 : 2000} rows={3} value={edit.text} onChange={e => setEdit({...edit,text:e.target.value})}/></label>}
        <div className="flex gap-2"><Button type="submit" disabled={busy}>Save</Button><Button type="button" variant="outline" disabled={busy} onClick={() => setEdit(null)}>Cancel</Button></div>
      </form>}
      {view === 'Calendar' && <MomentumCalendar rows={taskRows} today={now} date={selected} selectDate={setCalendarDate} renderRow={renderRow} addItem={addCalendarItem} busy={busy}/>}
      {['Today','Tomorrow'].includes(view) && <>
        {!!equipment.length && <Card className="bwb-elevated border-amber-300 bg-amber-50"><CardHeader><CardTitle>Equipment before leaving</CardTitle></CardHeader><CardContent><ul className="space-y-2">{equipment.map(renderRow)}</ul></CardContent></Card>}
        <h3 className="text-lg font-bold">Steps and exercises</h3>
        {visible.length ? <ul className="space-y-2">{visible.filter(r => r.category !== 'equipment').map(renderRow)}</ul> : <p className="text-sm bwb-muted text-slate-600">No steps scheduled for this date.</p>}
      </>}
      {view === 'Weekly Review' && <section aria-label="Weekly priority review" className="space-y-4">
        <h3 className="text-xl font-bold">First things first</h3>
        <p>Review your goals, choose the next small steps, and give important work a date. Your A1 is a deliberate choice, not simply the oldest deadline.</p>
        <p className="text-sm">Review all unfinished work below. Use Edit task to set a goal, A/B/C rank, and a date for the coming week. Equal ranks use existing priority and date as tie-breakers.</p>
        <div className="grid gap-4 md:grid-cols-2">{Object.entries(quadrantLabels).map(([q,label])=><Card key={q} className="bwb-panel"><CardHeader><CardTitle>{label}</CardTitle></CardHeader><CardContent>
          <p className="mb-3 text-sm">{q==='1'?'Handle genuine deadlines and pressing problems.':q==='2'?'Protect time for planning, relationships, health, and building your future.':q==='3'?'Question the interruption; consider handing it off later.':'Consider removing work that does not serve your goals.'}</p>
          <ul className="space-y-2">{taskRows.filter(r=>pending(r.momentum_state)&&r.momentum_quadrant===Number(q)).sort(order).map(renderRow)}</ul>
          {!taskRows.some(r=>pending(r.momentum_state)&&r.momentum_quadrant===Number(q))&&<p className="text-sm">No work classified here.</p>}
        </CardContent></Card>)}</div>
        <h4 className="font-bold">Not yet reviewed</h4>
        <ul className="space-y-2">{taskRows.filter(r=>pending(r.momentum_state)&&!r.momentum_quadrant).sort(order).map(renderRow)}</ul>
      </section>}
      {view === 'Goals' && <MomentumGoals rows={rows} onSave={addGoal} busy={busy}/>}
      {view === 'Backlog' && <section aria-label="Catch-up backlog" className="space-y-4">
        <div><h3 className="bwb-heading text-xl font-black">Catch-up backlog</h3><p className="bwb-muted text-sm text-slate-600">These steps are unscheduled. Pick one and choose a date when you’re ready.</p></div>
        <div role="group" aria-label="Backlog area" className="flex flex-wrap gap-2">
          {(['All','Personal','Business'] as const).map(a=><Button variant={a===backlogFilter?'default':'outline'} size="sm" key={a} aria-pressed={a===backlogFilter} onClick={()=>setBacklogFilter(a)}>{a}</Button>)}
        </div>
        <p className="bwb-muted text-sm">{backlog.length} unscheduled · {backlog.filter(r=>r.momentum_state==='blocked').length} waiting or on hold</p>
        {(['Personal','Business'] as const).filter(a=>backlogFilter==='All'||backlogFilter===a).map(area=><section key={area} aria-label={area+' backlog'} className="space-y-2">
          <h4 className="bwb-heading text-lg font-bold">{area}</h4>
          {allowed[area].map(cat=>{
            const items=backlog.filter(r=>areaOf(r)===area&&categoryOf(r)===cat);
            return items.length>0&&<details className="bwb-panel rounded-xl border p-3" key={cat} open={items.some(r=>r.priority===1)}><summary className="cursor-pointer font-semibold">{categoryTitles[cat]} ({items.length})</summary><ul className="mt-2 space-y-2">{items.map(renderRow)}</ul></details>;
          })}
          {!backlog.some(r=>areaOf(r)===area)&&<p className="bwb-muted text-sm">Nothing here yet.</p>}
        </section>)}
      </section>}
      {view === 'Daily Victory Report' && <div className="space-y-4">
        <label className="text-sm">Group victories by <select className={field} value={dimension} onChange={e => setDimension(e.target.value as keyof typeof dimensions)}>{Object.keys(dimensions).map(key=><option key={key}>{key}</option>)}</select></label>
        <h3 className="bwb-achievement text-xl font-bold">{wins.length} {wins.length === 1 ? 'victory' : 'victories'}</h3>
        {groups(wins,dimension).map(([k,items])=><div key={k}><h4 className="font-bold">{k}</h4>{list(items)}</div>)}
        <h3 className="font-bold">Lessons learned</h3>{wins.some(r=>r.momentum_answer) ? <ul className="list-disc pl-5 text-sm">{wins.filter(r=>r.momentum_answer).map(r=><li key={r.id}>{r.momentum_answer}</li>)}</ul> : <p className="text-sm bwb-muted text-slate-500">None recorded.</p>}
        <h3 className="font-bold">Problems solved</h3>{list(wins.filter(r=>r.momentum_skill==='Problem-solving'))}
        <h3 className="font-bold">Deferred activities</h3>{list(deferred)}
        <h3 className="font-bold">Blockers</h3>{list(visible.filter(r=>r.momentum_state==='blocked'))}
        <h3 className="font-bold">Next day’s priorities</h3>{list(scheduled(taskRows,shiftDay(day,1)).filter(r=>pending(r.momentum_state)))}
      </div>}
      {view === 'Skill Forest' && <div className="grid gap-3 sm:grid-cols-2">{skills.map(skill => <Card className="bwb-panel" key={skill}><CardHeader><CardTitle>{skill}</CardTitle></CardHeader><CardContent><p className="mb-2 text-xs bwb-muted text-slate-600">Completed work is evidence, not a mastery rating.</p>{list(taskRows.filter(r=>r.momentum_skill===skill && isWin(r.momentum_state) && r.momentum_kind==='task'))}</CardContent></Card>)}</div>}
    </>}
  </section>;
}
