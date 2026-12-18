import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { supabase } from '@/lib/supabase';

const templates = {
  'Wrap & print': { record:'Job', fields:['Vehicle or sign','Dimensions','Artwork','Install date'], stages:['New request','Ready to quote','In production','Complete'] },
  'Home services': { record:'Service call', fields:['Service address','Issue','Appointment','Technician'], stages:['New request','Scheduled','On site','Complete'] },
  'Media & podcast': { record:'Episode', fields:['Season','Guest','Raw media','Release date'], stages:['Intake','Planning','Editing','Ready to publish'] },
  'Other industry': { record:'Work item', fields:['Contact','Work needed','Owner','Due date'], stages:['New','In progress','Waiting','Complete'] }
};
const audiences=['Local customers','Business clients','Audience or guests','Other'];
const plans={'Core':'Contacts, work records, and Next Step','Growth':'Core plus intake links and follow-up tools','Managed':'Growth plus hands-on setup and support'};
type Industry=keyof typeof templates;
type Plan=keyof typeof plans;


type Starter = { id: string; name: string; industry_name: string; template_key: 'wrap_print'|'home_services'|'media_podcast'|'general'; audience: string; plan_preference: Plan };
const industryForTemplate: Record<Starter['template_key'], Industry> = {
  wrap_print: 'Wrap & print', home_services: 'Home services', media_podcast: 'Media & podcast', general: 'Other industry'
};

export default function WorkspaceIntroductionPreview(){
  const [step,setStep]=useState(0);
  const [industry,setIndustry]=useState<Industry>('Wrap & print');
  const [customIndustry,setCustomIndustry]=useState('');
  const industryName=industry==='Other industry' && customIndustry.trim()?customIndustry.trim():industry;
  const [audience,setAudience]=useState(audiences[0]);
  const [plan,setPlan]=useState<Plan>('Core');
  const [role,setRole]=useState('Owner');

  const [name,setName]=useState('');
  const [rows,setRows]=useState<Starter[]>([]);
  const [selected,setSelected]=useState<Starter|null>(null);
  const [loading,setLoading]=useState(true);
  const [saving,setSaving]=useState(false);
  const [loadError,setLoadError]=useState(false);
  const [error,setError]=useState('');
  const savingRef=useRef(false);
  useEffect(()=>{
    let active=true;
    void (async()=>{
      try {
        const {data,error:failure}=await supabase.rpc('list_bwb_workspace_starters_v1');
        if (!active) return;
        if (failure) {setLoadError(true);return;}
        if (Array.isArray(data)) {setRows(data);setSelected(data[0]||null);}
      } catch {if (active) setLoadError(true);}
      finally {if (active) setLoading(false);}
    })();
    return ()=>{active=false;};
  },[]);
  function openSetup(row:Starter|null){
    setSelected(null);setStep(0);setError('');setRole('Owner');
    const builtIn=row&&(['Wrap & print','Home services','Media & podcast'] as string[]).includes(row.industry_name);
    setIndustry(row?(builtIn ? row.industry_name as Industry : 'Other industry'):'Wrap & print');
    setCustomIndustry(row&&!builtIn?row.industry_name:'');
    setName(row?.name||'');setAudience(row?.audience||audiences[0]);setPlan(row?.plan_preference||'Core');
  }
  async function save(){
    if (savingRef.current||name.trim().length<2||industryName.trim().length<2) return;
    savingRef.current=true;setSaving(true);setError('');
    try{
      const {data,error:failure}=await supabase.rpc('save_bwb_workspace_starter_v1',{
        p_name:name.trim(),p_industry:industryName,p_audience:audience,p_plan_preference:plan
      });
      if(failure||!data){setError('Could not save this setup. Yur existing portals are unchanged.');return;}
      const row=data as Starter;
      setRows(prior=>[row,...prior.filter(item=>item.id!==row.id)]);
      setSelected(row);setRole('Owner');
    } catch {setError('Could not save this setup. Try again.');}
    finally {savingRef.current=false;setSaving(false);}
  }
  const t=templates[selected?industryForTemplate[selected.template_key]:industry];
  const labels=['Industry','Who you serve','Plan & preview'];
  const summary=role==='Owner'?'See all workspace work and approve quotes.':role==='Team'?'See only assigned work and the tools enabled for your role.':'See only your own shared requests and updates.';
  return <main className="min-h-screen bg-[#080F20] px-4 py-6 text-[#F1F5F9] sm:px-8">
    <div className="mx-auto max-w-5xl">
      <Link to="/admin" className="text-sm text-cyan-300 underline">Back to BWB</Link>
      <p className="mt-5 text-xs font-bold uppercase tracking-widest text-cyan-300">Blue Woods Brands · Private owner pilot</p>
      <h1 className="mt-2 text-3xl font-black sm:text-4xl">{selected ? selected.name : 'Set up yur workspace'}</h1>
      <p className="mt-2 max-w-2xl text-slate-300">One dashboard for any industry. Start with a template or make it yur own.</p>
      <p className="mt-2 text-sm text-amber-200" role="note">This saves setup only. It does not move orders, invite people, or start billing.</p>

      {loading&&<p className="mt-4 text-sm" role="status">Loading saved setups…</p>}
      {loadError&&<p className="mt-4 text-sm text-red-200" role="alert">Could not load saved setups. Refresh before trying to save.</p>}
      {!!rows.length&&<div className="mt-4 flex flex-wrap items-end gap-2">
        <label className="grid gap-1 text-sm">Saved setups<select value={selected?.id||''} onChange={(e)=>{const match=rows.find(row=>row.id===e.target.value);if(match){setSelected(match);setError('');}}} className="min-h-11 rounded border border-slate-500 bg-slate-950 px-3">
          <option value="" disabled>Select a saved setup</option>{rows.map(row=><option key={row.id} value={row.id}>{row.name}</option>)}
        </select></label><Button variant="secondary" disabled={saving} onClick={()=>openSetup(null)}>New setup</Button>
      </div>}
      {!selected&&<ol className="mt-5 grid grid-cols-3 gap-2">{labels.map((label,index)=><li key={label} aria-current={step===index?'step':undefined} className={'rounded-lg border p-2 text-sm '+(step===index?'border-cyan-300 text-cyan-200':'border-slate-700 text-slate-300')}>{index+1}. {label}</li>)}</ol>}
      <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_0.8fr]">
        <section className="rounded-2xl border border-[#26364C] bg-[#131F33] p-4 sm:p-6">
          {selected?<><h2 className="text-xl font-bold">Starter dashboard</h2>
            <p className="mt-2 text-sm text-slate-300">Saved in BWB. Open this setup again to see these fields. There are no work records in this starter yet.</p>
            <dl className="mt-4 grid gap-2 text-sm sm:grid-cols-2"><div><dt className="text-slate-300">Industry</dt><dd>{selected.industry_name}</dd></div><div><dt className="text-slate-300">Audience</dt><dd>{selected.audience}</dd></div><div><dt className="text-slate-300">Plan preference</dt><dd>{selected.plan_preference} · not activated</dd></div></dl>
            <Button className="mt-5" variant="secondary" onClick={()=>openSetup(selected)}>Edit setup</Button>
          </>:step===0?<><h2 className="text-xl font-bold">What kind of business is it?</h2>
            <label className="mt-4 grid gap-1 text-sm">Workspace name<input className="min-h-11 rounded border border-slate-500 bg-slate-950 px-3" maxLength={80} value={name} onChange={(event)=>setName(event.target.value)} placeholder="Example: My plumbing shop" /></label>
            <div className="mt-4 grid gap-2 sm:grid-cols-2">{(Object.keys(templates) as Industry[]).map(value=><button key={value} type="button" aria-pressed={value===industry} onClick={()=>setIndustry(value)} className={'min-h-12 rounded border p-3 text-left '+(value===industry?'border-cyan-300 bg-slate-900':'border-slate-600')}>{value}</button>)}</div>
            {industry==='Other industry' && <label className="mt-4 grid gap-1 text-sm">Yur industry name<input value={customIndustry} maxLength={80} onChange={(event)=>setCustomIndustry(event.target.value)} className="min-h-11 rounded border border-slate-500 bg-slate-950 px-3" placeholder="Example: Plumbing" /><span className="text-slate-300">Saved as this workspace’s industry, not added to everyone’s list.</span></label>}
          </>:step===1?<><h2 className="text-xl font-bold">Who are we talking to?</h2>
            <div className="mt-4 grid gap-2 sm:grid-cols-2">{audiences.map(value=><button type="button" key={value} aria-pressed={value===audience} onClick={()=>setAudience(value)} className={'min-h-12 rounded border p-3 text-left '+(value===audience?'border-cyan-300 bg-slate-900':'border-slate-600')}>{value}</button>)}</div>
          </>:<><h2 className="text-xl font-bold">Choose a plan preference</h2>
            <div className="mt-4 grid gap-2">{(Object.keys(plans) as Plan[]).map(value=><button type="button" key={value} onClick={()=>setPlan(value)} aria-pressed={value===plan} className={'rounded border p-3 text-left '+(value===plan?'border-cyan-300 bg-slate-900':'border-slate-600')}><strong>{value}</strong><span className="block text-sm text-slate-300">{plans[value]}</span></button>)}</div>
            <p className="mt-3 text-sm text-slate-300">This records a preference only. No tools are activated and no charges are made.</p>
          </>}
          {!selected&&<div className="mt-5 flex flex-wrap gap-2">
            {step>0&&<Button variant="secondary" disabled={saving} onClick={()=>setStep(step-1)}>Back</Button>}
            {step<2?<Button disabled={loading||loadError||(step===0&&(name.trim().length<2||(industry==='Other industry'&&customIndustry.trim().length<2)))} className="bg-cyan-300 text-slate-950 hover:bg-cyan-200" onClick={()=>setStep(step+1)}>Continue</Button>:
            <Button disabled={saving||loadError} onClick={()=>void save()}>{saving?'Saving…':'Save and open dashboard'}</Button>}
          </div>}
          {error&&<p role="alert" className="mt-3 text-sm text-red-200">{error}</p>}
        </section>
        <aside className="rounded-2xl border border-[#26364C] bg-[#14273C] p-4 sm:p-6">
          <p className="text-xs font-bold uppercase tracking-wider text-cyan-300">Same dashboard, different work</p>
          <h2 className="mt-2 text-xl font-bold">{selected?.industry_name||industryName}</h2>
          <p className="text-sm text-slate-300">{selected?.audience||audience} · {selected?.plan_preference||plan} preference</p>
          <label className="mt-3 grid gap-1 text-sm">Preview role<select value={role} onChange={(event)=>setRole(event.target.value)} className="rounded border border-slate-500 bg-slate-950 p-2">
            <option>Owner</option><option>Team</option><option>Customer</option>
          </select></label>
          <p className="mt-2 text-sm text-slate-300">{summary}</p>
          <div className="mt-4 grid gap-3 text-sm">
            <div className="rounded bg-[#080F20] p-3"><strong className="text-cyan-200">Next Step</strong><div>{role==='Customer'?'Review the next request shared with you.':'Add or connect your first '+t.record.toLowerCase()+'.'}</div></div>
            <div className="rounded bg-[#080F20] p-3"><strong className="text-cyan-200">My Work</strong><div>{role==='Customer'?'Your shared items only.':t.stages.join(' → ')}</div></div>
            <div className="rounded bg-[#080F20] p-3"><strong className="text-cyan-200">Details</strong><div>{role==='Customer'?'Shared details and approvals only.':t.fields.join(' · ')}</div></div>
          </div>
        </aside>
      </div>
    </div>
  </main>;
}
