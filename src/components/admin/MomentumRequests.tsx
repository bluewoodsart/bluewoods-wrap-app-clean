import { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { supabase } from '@/lib/supabase';
import { priorityLabel, type Entry } from './momentumModel';

type Request = {id:string; instruction:string; status:string; result:string|null; created_at:string; task_snapshot:{title?:string}};
const labels:Record<string,string>={queued:'Queued',working:'Working',needs_input:'Needs your input',done:'Done',failed:'Could not finish',cancelled:'Cancelled'};
export default function MomentumRequests({task}:{task:Entry|null}) {
  const [instruction,setInstruction]=useState('');
  const [requests,setRequests]=useState<Request[]>([]);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [message,setMessage]=useState('');
  const [loading,setLoading]=useState(true);
  const requestId=useRef(crypto.randomUUID());
  const flight=useRef(false);
  const reload=useCallback(async()=>{
    const {data,error:err}=await supabase.from('bwb_momentum_requests').select('id,instruction,status,result,created_at,task_snapshot').order('created_at',{ascending:false}).limit(100);
    if(err)throw err;
    setRequests(data??[]);
  },[]);
  useEffect(()=>{
    let active=true;
    const refresh=()=>reload().catch(()=>{if(active)setError('Could not load requests. Use Refresh to try again.');}).finally(()=>{if(active)setLoading(false);});
    void refresh();
    const timer=window.setInterval(()=>void refresh(),30_000);
    return()=>{active=false;window.clearInterval(timer);};
  },[reload]);
  async function send() {
    if(flight.current||!instruction.trim())return;
    flight.current=true;setBusy(true);setError('');setMessage('');
    try {
      const {data:{user},error:authError}=await supabase.auth.getUser();
      if(authError||!user)throw authError??new Error('Sign in required');
      const {error:err}=await supabase.from('bwb_momentum_requests').insert({id:requestId.current,owner_id:user.id,
        task_id:task?.id??null,instruction:instruction.trim(),task_snapshot:task?{title:task.title,details:task.details,goal:task.momentum_goal,project:task.momentum_project,priority:priorityLabel(task),updated_at:task.updated_at}:{}});
      if(err && err.code!=='23505')throw err;
      // Confirm the exact request, including after an ambiguous network failure.
      const {data,error:readError}=await supabase.from('bwb_momentum_requests').select('id').eq('id',requestId.current).single();
      if(readError||!data)throw readError??new Error('Save not confirmed');
      setInstruction('');requestId.current=crypto.randomUUID();setMessage('Request queued. Check its status below.');
      await reload();
    } catch {setError('Could not confirm the request. Your text is kept; Refresh before retrying.');}
    finally{setBusy(false);flight.current=false;}
  }
  async function cancel(id:string){
    if(flight.current)return;
    flight.current=true;setBusy(true);setError('');
    try{
      const {data,error:err}=await supabase.from('bwb_momentum_requests').update({status:'cancelled',updated_at:new Date().toISOString()}).eq('id',id).eq('status','queued').select('id');
      if(err||!data?.length)throw err??new Error('Already picked up');
      await reload();
    }catch{setError('Could not cancel. Refresh to see whether work has already started.');}
    finally{setBusy(false);flight.current=false;}
  }
  return <section aria-label="Assistant requests" className="space-y-4">
    <h3 className="text-xl font-bold">Give the assistant instructions</h3>
    <p>Save task changes first, then send an instruction here. Saving a task alone does not request action.</p>
    <p className="text-sm bwb-muted">Requests are picked up during an assistant check. Queued means saved, not started. Results and questions appear below.</p>
    <form className="bwb-panel space-y-3 rounded-xl border p-4" onSubmit={e=>{e.preventDefault();void send();}}>
      {task&&<p className="font-semibold">For: {task.title}</p>}
      <label className="block text-sm">What should I do?<textarea className="bwb-field w-full rounded-md border p-2" required rows={4} maxLength={8000} disabled={busy} value={instruction} onChange={e=>setInstruction(e.target.value)}/></label>
      <Button disabled={busy||!instruction.trim()} type="submit">{busy?'Saving…':'Send to assistant'}</Button>
    </form>
    {error&&<p role="alert">{error}</p>}{message&&<p role="status">{message}</p>}
    <Button variant="outline" disabled={busy} onClick={()=>{setError('');void reload().catch(()=>setError('Could not refresh requests.'));}}>Refresh requests</Button>
    {loading?<p>Loading requests…</p>:!requests.length?<p>No requests yet.</p>:<ul className="space-y-3">{requests.map(r=><li key={r.id} className="bwb-panel space-y-2 rounded-xl border p-4">
      <p className="font-semibold">{labels[r.status]??r.status} · {new Date(r.created_at).toLocaleString('en-US',{timeZone:'America/New_York'})} ET</p>
      {r.task_snapshot?.title&&<p>{r.task_snapshot.title}</p>}
      <p className="whitespace-pre-wrap">{r.instruction}</p>
      {r.result&&<div><h4 className="font-semibold">Assistant update</h4><p className="whitespace-pre-wrap">{r.result}</p></div>}
      {r.status==='needs_input'&&<Button variant="outline" disabled={busy} onClick={()=>{setInstruction('Follow up to request '+r.id+':\n');setMessage('Add your answer above, then send it to the assistant.');}}>Reply to assistant</Button>}
      {r.status==='queued'&&<Button variant="outline" disabled={busy} onClick={()=>void cancel(r.id)}>Cancel request</Button>}
    </li>)}</ul>}
  </section>;
}
