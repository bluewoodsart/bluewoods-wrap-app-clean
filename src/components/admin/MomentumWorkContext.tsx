import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '@/lib/supabase';

export default function MomentumWorkContext({taskId}:{taskId:string}) {
  const [task,setTask]=useState<{title:string;details:string|null}|null>(null);
  const [error,setError]=useState(false);
  useEffect(()=>{let active=true;setTask(null);setError(false);void supabase.from('bwb_owner_daily_tasks').select('title,details').eq('id',taskId).single().then(({data,error})=>{if(active){setTask(data);setError(!!error);}});return()=>{active=false;};},[taskId]);
  return <aside className="mb-4 rounded-xl border border-cyan-300 bg-slate-950 p-4 text-white" aria-label="Linked Momentum task">
    <p className="font-semibold">{error?'Could not load the linked task.':task?.title??'Loading linked task…'}</p>
    {task?.details&&<p className="mt-2 whitespace-pre-wrap break-words text-sm">{task.details}</p>}
    <Link className="mt-2 inline-block underline" to="/admin?tab=marketing&section=momentum">Return to Momentum to record progress</Link>
  </aside>;
}
