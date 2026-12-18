import { useEffect,useState } from 'react';
import { supabase } from '@/lib/supabase';
export default function MomentumExpenseProgress({taskId}:{taskId:string}){
  const [count,setCount]=useState<number|null>(null);
  useEffect(()=>{let active=true;void supabase.from('bwb_monthly_expenses').select('id',{count:'exact',head:true}).eq('task_id',taskId).then(({count,error})=>{if(active&&!error)setCount(count);});return()=>{active=false;};},[taskId]);
  return <p className="text-sm">{count===null?'Open monthly expenses to review progress.':`${count} bills saved for this task. Review the inventory before marking the task complete.`}</p>;
}
