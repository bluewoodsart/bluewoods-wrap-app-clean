import { useEffect, useState, type ReactNode } from 'react';
import { handoff } from './momentumWork';
import { dayKey, type Entry } from './momentumModel';
import { supabase } from '@/lib/supabase';

export default function MomentumHandoff({rows,today,renderRow,expanded}:{rows:Entry[];today:string;renderRow:(row:Entry)=>ReactNode;expanded:boolean}) {
  const report=handoff(rows,today);
  const [expenses,setExpenses]=useState<{id:string;vendor:string;updated_at:string}[]>([]);
  const [requests,setRequests]=useState<{id:string;instruction:string;status:string;result:string|null}[]>([]);
  const [error,setError]=useState('');
  useEffect(()=>{
    let active=true;
    const load=async()=>{
      const bills:typeof expenses=[];
      for(let start=0;;start+=500){
        const {data,error}=await supabase.from('bwb_monthly_expenses').select('id,vendor,updated_at').gte('updated_at',report.yesterday+'T00:00:00Z').lt('updated_at',today+'T12:00:00Z').order('id').range(start,start+499);
        if(error)throw error;
        bills.push(...(data??[]));if(!data||data.length<500)break;
      }
      const open:typeof requests=[];
      for(let start=0;;start+=500){
        const {data,error}=await supabase.from('bwb_momentum_requests').select('id,instruction,status,result').in('status',['queued','working','needs_input','failed']).order('created_at').order('id').range(start,start+499);
        if(error)throw error;
        open.push(...(data??[]));if(!data||data.length<500)break;
      }
      if(active){setExpenses(bills.filter(b=>dayKey(new Date(b.updated_at))===report.yesterday));setRequests(open);}
    };
    void load().catch(()=>{if(active)setError('Expense activity or assistant follow-ups could not be loaded. This recap is incomplete; reload the page to try again.');});
    return()=>{active=false;};
  },[report.yesterday,today]);
  const sections: [string,Entry[]][]=[['Recorded yesterday',report.recorded],['Pick up unfinished work',report.carryover],['Waiting or blocked',report.blocked],['Still needs a date',report.unscheduled],['Still needs a work-area link',report.unlinked]];
  return <section aria-label="Yesterday and today" className="bwb-panel space-y-3 rounded-xl border p-4">
    <h3 className="text-xl font-bold">Yesterday → Pick up today</h3>
    <p className="bwb-muted text-sm">{report.yesterday} · {report.recorded.length} tasks with recorded activity · {report.carryover.length} unfinished carryovers · {report.blocked.length} blocked</p>
    <p className="bwb-muted text-sm">This covers saved Momentum activity, not unrecorded conversations or work in other apps. Older task notes may not have a full edit history.</p>
    {sections.map(([title,items])=><details key={title} open={expanded} className="rounded-lg border p-3"><summary className="cursor-pointer font-semibold">{title} ({items.length})</summary>{items.length?<ul className="mt-3 space-y-3">{items.map(renderRow)}</ul>:<p className="mt-2 text-sm">None recorded.</p>}</details>)}
    {error&&<p role="alert">{error}</p>}
    <details open={expanded} className="rounded-lg border p-3"><summary className="cursor-pointer font-semibold">Bills last updated yesterday ({expenses.length})</summary><ul className="mt-2 space-y-2">{expenses.map(b=><li key={b.id}>{b.vendor}</li>)}</ul></details>
    <details open={expanded} className="rounded-lg border p-3"><summary className="cursor-pointer font-semibold">Assistant follow-ups still open ({requests.length})</summary><ul className="mt-2 space-y-2">{requests.map(r=><li key={r.id}><p className="whitespace-pre-wrap break-words">{r.instruction}</p><p className="text-sm">{r.status.replace(/_/g,' ')}{r.result?': '+r.result:''}</p></li>)}</ul></details>
  </section>;
}
