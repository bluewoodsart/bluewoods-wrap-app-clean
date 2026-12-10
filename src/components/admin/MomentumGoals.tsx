import { useState } from 'react';
import { Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { BwbProgress } from '@/components/bwb/BwbTheme';
import { allowed, categoryTitles, goalGroups, type Area, type Category } from './momentumGoalsModel';
import { isWin,pending,type Entry } from './momentumModel';

export type GoalInput={title:string;area:Area;category:Category;step:string};
const field='bwb-field w-full rounded-md border border-slate-300 bg-white p-2';

export default function MomentumGoals({rows,onSave,busy}: {rows:Entry[];onSave:(g:GoalInput)=>Promise<boolean>;busy:boolean}) {
  const [filter,setFilter]=useState<'All'|Area>('All');
  const [draft,setDraft]=useState<GoalInput|null>(null);
  const grouped=goalGroups(rows);
  return <section aria-label="Momentum goals" className="space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div><h3 className="bwb-heading text-xl font-black">Goals</h3><p className="bwb-muted text-sm text-slate-600">Keep personal goals and business goals in one private place.</p></div>
      <Button size="sm" disabled={busy} onClick={()=>setDraft({title:'',area:filter==='Business'?'Business':'Personal',category:'finance',step:''})}><Plus className="mr-1 h-4 w-4"/>Add goal</Button>
    </div>
    <div role="group" aria-label="Goal area" className="flex flex-wrap gap-2">{(['All','Personal','Business'] as const).map(a=><Button key={a} size="sm" variant={filter===a?'default':'outline'} aria-pressed={filter===a} onClick={()=>setFilter(a)}>{a}</Button>)}</div>
    {draft&&<form className="bwb-elevated rounded-xl border bg-slate-50 p-4 space-y-3" onSubmit={async e=>{e.preventDefault();if(!draft.title.trim())return;if(await onSave(draft)){setFilter(draft.area);setDraft(null);}}}>
      <div className="grid gap-2 sm:grid-cols-2">
        <label className="text-sm">Area<select className={field} value={draft.area} onChange={e=>setDraft({...draft,area:e.target.value as Area,category:'finance'})}><option>Personal</option><option>Business</option></select></label>
        <label className="text-sm">Category<select className={field} value={draft.category} onChange={e=>setDraft({...draft,category:e.target.value as Category})}>{allowed[draft.area].map(k=><option key={k} value={k}>{categoryTitles[k]}</option>)}</select></label>
      </div>
      <label className="block text-sm">Goal name<input required maxLength={150} className={field} value={draft.title} onChange={e=>setDraft({...draft,title:e.target.value})}/></label>
      <label className="block text-sm">First microstep (optional)<input maxLength={240} className={field} value={draft.step} onChange={e=>setDraft({...draft,step:e.target.value})}/></label>
      <p className="bwb-muted text-xs text-slate-600">An optional first step goes to Backlog until you pick a date.</p>
      <div className="flex gap-2"><Button type="submit" disabled={busy}>Save goal</Button><Button type="button" variant="outline" disabled={busy} onClick={()=>setDraft(null)}>Cancel</Button></div>
    </form>}
    {(['Personal','Business'] as const).filter(a=>filter==='All'||a===filter).map(area=>{
      const goals=grouped.filter(g=>g.area===area);
      return <section key={area} aria-label={area+' goals'} className="space-y-3">
        <h4 className="bwb-heading text-lg font-black">{area}</h4>
        {!goals.length&&<p className="bwb-muted text-sm">No goals in this area yet.</p>}
        {allowed[area].map(category=>{
          const list=goals.filter(g=>g.category===category);
          return list.length>0&&<div key={category} className="space-y-2"><h5 className="bwb-eyebrow text-sm font-bold">{categoryTitles[category]}</h5>
            <div className="grid gap-3 sm:grid-cols-2">
              {list.map(g=>{
                const done=g.tasks.filter(r=>isWin(r.momentum_state)).length;
                const open=g.tasks.filter(r=>pending(r.momentum_state)).sort((a,b)=>a.priority-b.priority);
                return <Card key={g.title} className="bwb-panel min-w-0"><CardHeader><CardTitle className="break-words">{g.title}</CardTitle></CardHeader><CardContent className="space-y-2 text-sm">
                  {g.description&&<p className="bwb-muted break-words">{g.description}</p>}
                  {done+open.length>0?<><p><span className="bwb-victory">{done} completed</span> · {open.length} remaining</p><BwbProgress label={g.title} value={done} total={done+open.length}/></>:<p className="bwb-muted">No linked microsteps yet.</p>}
                  {!!open.length&&<ul className="list-disc pl-5">{open.slice(0,4).map(r=><li key={r.id} className="break-words">{r.title}{r.momentum_state==='blocked'?' · Waiting':!r.due_date?' · Backlog':''}</li>)}</ul>}
                </CardContent></Card>;
              })}
            </div></div>;
        })}
      </section>;
    })}
  </section>;
}
