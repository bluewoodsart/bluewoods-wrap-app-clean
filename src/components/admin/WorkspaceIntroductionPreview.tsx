import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';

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

export default function WorkspaceIntroductionPreview(){
  const [step,setStep]=useState(0);
  const [industry,setIndustry]=useState<Industry>('Wrap & print');
  const [customIndustry,setCustomIndustry]=useState('');
  const industryName=industry==='Other industry' && customIndustry.trim()?customIndustry.trim():industry;
  const [audience,setAudience]=useState(audiences[0]);
  const [plan,setPlan]=useState<Plan>('Core');
  const [role,setRole]=useState('Owner');
  const t=templates[industry];
  const labels=['Industry','Who you serve','Plan & preview'];
  const summary=role==='Owner'?'See all workspace work and approve quotes.':role==='Team'?'See only assigned work and the tools enabled for your role.':'See only your own shared requests and updates.';
  return <main className="min-h-screen bg-[#080F20] px-4 py-6 text-[#F1F5F9] sm:px-8">
    <div className="mx-auto max-w-5xl">
      <Link to="/admin" className="text-sm text-cyan-300 underline">Back to BWB</Link>
      <p className="mt-5 text-xs font-bold uppercase tracking-widest text-cyan-300">Blue Woods Brands · Owner preview</p>
      <h1 className="mt-2 text-3xl font-black sm:text-4xl">Set up yur workspace</h1>
      <p className="mt-2 max-w-2xl text-slate-300">One dashboard for any industry. Start with a template or make it yur own.</p>
      <p className="mt-2 text-sm text-amber-200" role="note">Preview only. No records, access, or billing will change.</p>
      <ol className="mt-5 grid grid-cols-3 gap-2">{labels.map((label,index)=><li key={label} aria-current={step===index?'step':undefined} className={'rounded-lg border p-2 text-sm '+(step===index?'border-cyan-300 text-cyan-200':'border-slate-700 text-slate-300')}>{index+1}. {label}</li>)}</ol>
      <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_0.8fr]">
        <section className="rounded-2xl border border-[#26364C] bg-[#131F33] p-4 sm:p-6">
          {step===0?<><h2 className="text-xl font-bold">What kind of business is it?</h2>
            <div className="mt-4 grid gap-2 sm:grid-cols-2">{(Object.keys(templates) as Industry[]).map(value=><button key={value} type="button" aria-pressed={value===industry} onClick={()=>setIndustry(value)} className={'min-h-12 rounded border p-3 text-left '+(value===industry?'border-cyan-300 bg-slate-900':'border-slate-600')}>{value}</button>)}</div>
            {industry==='Other industry' && <label className="mt-4 grid gap-1 text-sm">Yur industry name<input value={customIndustry} maxLength={80} onChange={(event)=>setCustomIndustry(event.target.value)} className="min-h-11 rounded border border-slate-500 bg-slate-950 px-3" placeholder="Example: Plumbing" /><span className="text-slate-300">When setup goes live, new industries will be saved to the workspace before opening the basic dashboard.</span></label>}
          </>:step===1?<><h2 className="text-xl font-bold">Who are we talking to?</h2>
            <div className="mt-4 grid gap-2 sm:grid-cols-2">{audiences.map(value=><button type="button" key={value} aria-pressed={value===audience} onClick={()=>setAudience(value)} className={'min-h-12 rounded border p-3 text-left '+(value===audience?'border-cyan-300 bg-slate-900':'border-slate-600')}>{value}</button>)}</div>
          </>:<><h2 className="text-xl font-bold">Choose which tools to start with</h2>
            <div className="mt-4 grid gap-2">{(Object.keys(plans) as Plan[]).map(value=><button type="button" key={value} onClick={()=>setPlan(value)} aria-pressed={value===plan} className={'rounded border p-3 text-left '+(value===plan?'border-cyan-300 bg-slate-900':'border-slate-600')}><strong>{value}</strong><span className="block text-sm text-slate-300">{plans[value]}</span></button>)}</div>
            <p className="mt-3 text-sm text-slate-300">A one-time setup service could be offered separately. Amounts and billing terms are not set.</p>
          </>}
          <div className="mt-5 flex flex-wrap gap-2">
            {step>0&&<Button variant="secondary" onClick={()=>setStep(step-1)}>Back</Button>}
            {step<2?<Button disabled={step===0&&industry==='Other industry'&&!customIndustry.trim()} className="bg-cyan-300 text-slate-950 hover:bg-cyan-200" onClick={()=>setStep(step+1)}>Continue</Button>:
            <Button variant="secondary" onClick={()=>{setStep(0);setIndustry('Wrap & print');setCustomIndustry('');setAudience(audiences[0]);setPlan('Core');setRole('Owner');}}>Reset preview</Button>}
          </div>
        </section>
        <aside className="rounded-2xl border border-[#26364C] bg-[#14273C] p-4 sm:p-6">
          <p className="text-xs font-bold uppercase tracking-wider text-cyan-300">Same dashboard, different work</p>
          <h2 className="mt-2 text-xl font-bold">{industryName}</h2>
          <p className="text-sm text-slate-300">{audience} · {plan} plan</p>
          <label className="mt-3 grid gap-1 text-sm">Preview role<select value={role} onChange={(event)=>setRole(event.target.value)} className="rounded border border-slate-500 bg-slate-950 p-2">
            <option>Owner</option><option>Team</option><option>Customer</option>
          </select></label>
          <p className="mt-2 text-sm text-slate-300">{summary}</p>
          <div className="mt-4 grid gap-3 text-sm">
            <div className="rounded bg-[#080F20] p-3"><strong className="text-cyan-200">Next Step</strong><div>{role==='Customer'?'Review the next request shared with you.':'Review the next '+t.record.toLowerCase()+'.'}</div></div>
            <div className="rounded bg-[#080F20] p-3"><strong className="text-cyan-200">My Work</strong><div>{role==='Customer'?'Your shared items only.':t.stages.join(' → ')}</div></div>
            <div className="rounded bg-[#080F20] p-3"><strong className="text-cyan-200">Details</strong><div>{role==='Customer'?'Shared details and approvals only.':t.fields.join(' · ')}</div></div>
          </div>
        </aside>
      </div>
    </div>
  </main>;
}
