import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { supabase } from '@/lib/supabase';

type Expense={id:string;vendor:string;amount:number;due_day:number|null;area:'Business'|'Personal';notes:string;task_id:string|null;updated_at:string};
const blank={vendor:'',amount:'',due_day:'',area:'Business' as Expense['area'],notes:''};
const field='bwb-field block w-full rounded-md border p-2 text-sm';
export default function MonthlyExpenses(){
  const [params]=useSearchParams();
  const taskId=params.get('momentumTask');
  const [rows,setRows]=useState<Expense[]>([]);
  const [draft,setDraft]=useState(blank);
  const [editing,setEditing]=useState<Expense|null>(null);
  const [busy,setBusy]=useState(false);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState('');
  const [status,setStatus]=useState('');
  const [taskTitle,setTaskTitle]=useState('');
  const flight=useRef(false);
  const draftId=useRef(crypto.randomUUID());
  const reload=useCallback(async()=>{
    const all:Expense[]=[];
    for(let start=0;;start+=500){
      const {data,error:err}=await supabase.from('bwb_monthly_expenses').select('*').order('vendor').order('id').range(start,start+499);
      if(err)throw err;all.push(...(data??[]));if(!data||data.length<500)break;
    }
    setRows(all);
    if(taskId){
      const {data:task,error:taskError}=await supabase.from('bwb_owner_daily_tasks').select('title').eq('id',taskId).eq('momentum_work_area','expenses').single();
      if(taskError)throw taskError;
      setTaskTitle(task.title);
    }
  },[taskId]);
  useEffect(()=>{setLoading(true);setTaskTitle('');void reload().catch(()=>setError('Could not load expenses or the linked task. Refresh to try again.')).finally(()=>setLoading(false));},[reload]);
  async function save(){
    if(flight.current)return;
    const amount=Number(draft.amount),due=draft.due_day?Number(draft.due_day):null;
    if(!draft.vendor.trim()||!draft.amount.trim()||!Number.isFinite(amount)||amount<0||amount>9999999999.99||(due!==null&&(!Number.isInteger(due)||due<1||due>31))){setError('Enter a bill name, a valid amount, and a due day from 1 to 31 (or leave it blank).');return;}
    if(taskId&&!taskTitle){setError('Open a valid expense task or return to the monthly expense list.');return;}
    flight.current=true;setBusy(true);setError('');setStatus('');
    try{
      const values={vendor:draft.vendor.trim(),amount,due_day:due,area:draft.area,notes:draft.notes.trim(),updated_at:new Date().toISOString()};
      if(editing){
        const {data,error:err}=await supabase.from('bwb_monthly_expenses').update(values).eq('id',editing.id).eq('updated_at',editing.updated_at).select().single();
        if(err||!data)throw err??new Error('Changed elsewhere');
      }else{
        const {error:err}=await supabase.from('bwb_monthly_expenses').insert({...values,id:draftId.current,task_id:taskId});
        if(err&&err.code!=='23505')throw err;
        const {data,error:checkError}=await supabase.from('bwb_monthly_expenses').select('id').eq('id',draftId.current).single();
        if(checkError||!data)throw checkError??new Error('Not confirmed');
      }
      draftId.current=crypto.randomUUID();setDraft(blank);setEditing(null);setStatus('Expense saved.');
      await reload();
    }catch{setError('Could not confirm the save. Your entry is kept if unsaved; refresh before retrying.');}
    finally{flight.current=false;setBusy(false);}
  }
  return <section className="space-y-4" aria-label="Monthly expenses">
    <h2 className="text-2xl font-bold">Monthly expense inventory</h2>
    <p>Enter each recurring bill once. Amounts are monthly estimates in USD; this inventory does not make payments.</p>
    <Button asChild variant="outline"><Link to="/admin?tab=marketing&section=momentum">Back to Momentum</Link></Button>
    {taskTitle&&<p>Working on: {taskTitle} · {rows.filter(r=>r.task_id===taskId).length} bills entered for this task.</p>}
    {error&&<p role="alert">{error} <button className="underline" disabled={busy} onClick={()=>{setError('');void reload().catch(()=>setError('Could not refresh expenses.'));}}>Refresh</button></p>}
    {status&&<p role="status">{status}</p>}
    {loading?<p role="status">Loading expenses…</p>:<>
      <p className="font-semibold">{rows.length} bills · Estimated monthly total: ${rows.reduce((sum,r)=>sum+Number(r.amount),0).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})}</p>
      <form className="bwb-panel rounded-xl border p-4" onSubmit={e=>{e.preventDefault();void save();}}>
        <h3 className="mb-3 font-bold">{editing?'Edit bill':'Add a bill'}</h3>
        <fieldset disabled={busy} className="grid gap-3 sm:grid-cols-2">
          <label>Company / bill<input className={field} required maxLength={240} value={draft.vendor} onChange={e=>setDraft({...draft,vendor:e.target.value})}/></label>
          <label>Monthly amount ($)<input className={field} required type="number" min="0" max="9999999999.99" step="0.01" value={draft.amount} onChange={e=>setDraft({...draft,amount:e.target.value})}/></label>
          <label>Due day (optional)<input className={field} type="number" min="1" max="31" step="1" value={draft.due_day} onChange={e=>setDraft({...draft,due_day:e.target.value})}/></label>
          <label>Area<select className={field} value={draft.area} onChange={e=>setDraft({...draft,area:e.target.value as Expense['area']})}><option>Business</option><option>Personal</option></select></label>
          <label className="sm:col-span-2">Notes<textarea className={field} rows={3} maxLength={4000} value={draft.notes} onChange={e=>setDraft({...draft,notes:e.target.value})}/></label>
          <div className="flex gap-2"><Button type="submit">{busy?'Saving…':'Save bill'}</Button>{editing&&<Button type="button" variant="outline" onClick={()=>{setEditing(null);setDraft(blank);}}>Cancel</Button>}</div>
        </fieldset>
      </form>
      <ul className="space-y-3">{rows.map(row=><li key={row.id} className="bwb-panel rounded-xl border p-4"><h3 className="font-bold">{row.vendor}</h3><p>${Number(row.amount).toFixed(2)} / month · {row.area} · {row.due_day?`Due day ${row.due_day}`:'Due day not entered'}</p><p className="whitespace-pre-wrap break-words">{row.notes}</p><Button disabled={busy} variant="outline" onClick={()=>{setEditing(row);setDraft({vendor:row.vendor,amount:String(row.amount),due_day:row.due_day?String(row.due_day):'',area:row.area,notes:row.notes});}}>Edit bill</Button></li>)}</ul>
    </>}
  </section>;
}
