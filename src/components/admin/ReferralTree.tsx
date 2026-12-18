import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { supabase } from '@/lib/supabase';

type Edge = { id:string; customer_name:string; parent_edge_id:string|null; source_rep_id:string|null; source_name:string; introduced_on:string|null; branch_depth:1|2 };
type Contact = { id:string; customer_name:string; quote_ref:string|null };
type View = { edges:Edge[]; reps:Array<{id:string;name:string}> };

export default function ReferralTree(){
  const [view,setView]=useState<View|null>(null);
  const [search,setSearch]=useState('');
  const [matches,setMatches]=useState<Contact[]>([]);
  const [quoteId,setQuoteId]=useState('');
  const [source,setSource]=useState('');
  const [date,setDate]=useState('');
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  const [busy,setBusy]=useState(false);
  const locked=useRef(false);

  useEffect(()=>{
    let active=true;
    void (async()=>{try {
      const {data,error:failure}=await supabase.rpc('get_bwb_referral_tree_v1');
      if(active) {if(failure||!data)setError('Could not load the referral tree.');else setView(data as View);}
    }catch{if(active)setError('Could not load the referral tree.');}})();
    return ()=>{active=false;};
  },[]);

  async function find(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    if(locked.current||search.trim().length<2)return;
    locked.current=true;setBusy(true);setError('');setNotice('');setQuoteId('');setMatches([]);
    try{
      const {data,error:failure}=await supabase.rpc('search_bwb_referral_contacts_v1',{p_query:search.trim()});
      if(failure){setError('Search failed. Try again.');return;}
      const rows=Array.isArray(data)?data as Contact[]:[];
      setMatches(rows);if(!rows.length)setNotice('No matching customer records. Try a name or quote number.');
    }catch{setError('Search failed. Try again.');}
    finally{locked.current=false;setBusy(false);}
  }

  async function save(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    if(!quoteId||!source||locked.current)return;
    locked.current=true;setBusy(true);setError('');setNotice('');
    try{
      const [type,id]=source.split(':');
      const {data,error:failure}=await supabase.rpc('add_bwb_referral_tree_edge_v1',{
        p_quote_id:quoteId,p_rep_id:type==='rep'?id:null,p_parent_edge_id:type==='contact'?id:null,p_introduced_on:date||null
      });
      if(failure||!data){setError(failure?.code==='23505'?'This customer already has an introducer. Nothing was changed.':'Could not save the introduction. Check the customer and introducer.');return;}
      setQuoteId('');setMatches([]);setSearch('');
      const {data:current,error:refreshError}=await supabase.rpc('get_bwb_referral_tree_v1');
      if(current&&!refreshError)setView(current as View);
      setNotice(refreshError?'Introduction recorded. Refresh to see the tree.':'Introduction recorded. No quote, login, or payout changed.');
    }catch{setError('Could not confirm the save. You can retry without duplicating the introduction.');}
    finally{locked.current=false;setBusy(false);}
  }

  const roots=view?.edges.filter(edge=>edge.branch_depth===1)||[];
  return <section className="mb-5 rounded-2xl border border-slate-700 bg-slate-950 p-4 text-slate-50 sm:p-6" aria-label="Referral Tree">
    <p className="text-xs font-bold uppercase tracking-widest text-cyan-300">Owner only</p>
    <h2 className="mt-2 text-2xl font-black">Referral Tree</h2>
    <p className="mt-2 text-sm text-slate-300">See who introduced each customer. This does not assign jobs, give account access, or pay commissions.</p>
    {roots.length>0?<ul className="mt-4 grid gap-3 sm:grid-cols-2">{roots.map(root=><li key={root.id} className="min-w-0 rounded-lg border border-slate-700 bg-slate-900 p-3">
      <p className="break-words font-semibold">{root.source_name} <span aria-label="introduced">→</span> {root.customer_name}</p>
      {root.introduced_on&&<p className="mt-1 text-sm text-slate-300">Introduced {root.introduced_on}</p>}
      {view?.edges.some(child=>child.parent_edge_id===root.id)&&<ul className="mt-2 border-l border-slate-500 pl-3 text-sm">{view.edges.filter(child=>child.parent_edge_id===root.id).map(child=>
        <li key={child.id} className="break-words py-1">{root.customer_name} <span aria-label="introduced">→</span> {child.customer_name}</li>)}</ul>}
    </li>)}</ul>:<p className="mt-3 text-sm text-slate-300">{view?'No introductions recorded yet.':'Loading introductions…'}</p>}
    {view&&<details className="mt-4 rounded border border-slate-700 p-3">
      <summary className="cursor-pointer font-semibold text-cyan-200">Record an introduction</summary>
      <form className="mt-3 flex flex-wrap gap-2" onSubmit={find}>
        <label className="grid min-w-48 flex-1 gap-1 text-sm">Find a customer by name or quote number<input className="min-h-11 rounded border border-slate-500 bg-slate-900 px-2" value={search} onChange={e=>setSearch(e.target.value)} maxLength={120} minLength={2} required /></label>
        <Button type="submit" variant="secondary" className="self-end" disabled={busy}>Find customer</Button>
      </form>
      {matches.length>0&&<form className="mt-3 grid gap-3 sm:grid-cols-2" onSubmit={save}>
        <label className="grid gap-1 text-sm">Existing customer record<select className="min-h-11 rounded border border-slate-500 bg-slate-900 px-2" value={quoteId} required onChange={e=>setQuoteId(e.target.value)}>
          <option value="">Choose a record</option>{matches.map(q=><option key={q.id} value={q.id}>{q.customer_name}{q.quote_ref?' · '+q.quote_ref:''}</option>)}
        </select></label>
        <label className="grid gap-1 text-sm">Introduced by<select className="min-h-11 rounded border border-slate-500 bg-slate-900 px-2" value={source} required onChange={e=>setSource(e.target.value)}>
          <option value="">Choose an introducer</option><optgroup label="Reps">{view.reps.map(rep=><option key={rep.id} value={'rep:'+rep.id}>{rep.name}</option>)}</optgroup>
          {roots.length>0&&<optgroup label="Customers already in the tree">{roots.map(root=><option key={root.id} value={'contact:'+root.id}>{root.customer_name}</option>)}</optgroup>}
        </select></label>
        <label className="grid gap-1 text-sm">Introduction date (optional)<input className="min-h-11 rounded border border-slate-500 bg-slate-900 px-2" type="date" value={date} onChange={e=>setDate(e.target.value)} /></label>
        <Button type="submit" variant="secondary" className="self-end" disabled={busy||!quoteId||!source}>Save introduction</Button>
      </form>}
    </details>}
    {error&&<p role="alert" className="mt-3 text-sm text-red-200">{error}</p>}
    {notice&&<p role="status" className="mt-3 text-sm text-cyan-200">{notice}</p>}
  </section>;
}
