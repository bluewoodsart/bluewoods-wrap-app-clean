import { useEffect,useRef,useState,type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { supabase } from '@/lib/supabase';

export default function AdamReferral() {
  const id=useRef<string|null>(null);
  const busy=useRef(false);
  const [saving,setSaving]=useState(false);
  const [saved,setSaved]=useState(false);
  const [error,setError]=useState('');
  useEffect(()=>{
    try {
      if(sessionStorage.getItem('bwb-adam-referral-visit')) return;
      sessionStorage.setItem('bwb-adam-referral-visit','1');
    } catch { /* Normal browsers deduplicate this anonymous visit per tab session. */ }
    void supabase.rpc('record_adam_qr_visit_v1').then(()=>undefined,()=>undefined);
  },[]);
  async function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    if(busy.current || saved) return;
    const f=new FormData(event.currentTarget);
    if(!String(f.get('email')||'').trim()&&!String(f.get('phone')||'').trim()){
      setError('Enter a phone number or an email so we can get back to you.'); return;
    }
    id.current ||= crypto.randomUUID();
    busy.current=true;
    setSaving(true);setError('');
    try {
      const {error:failure}=await supabase.rpc('submit_adam_qr_referral_v1',{
        p_request:id.current,p_name:f.get('name'),p_email:f.get('email'),p_phone:f.get('phone'),
        p_service:f.get('service'),p_details:f.get('details'),p_consent:f.get('consent')==='on'
      });
      if(failure){setError(failure.code==='22023'?'Check your contact details and tell us a little about the job.':'We could not save the request. Please try again or call the shop.');return;}
      setSaved(true);
    }catch{setError('We could not save the request. Please try again or call the shop.');}
    finally{busy.current=false;setSaving(false);}
  }
  return <main className="min-h-screen bg-slate-950 px-4 py-8 text-slate-50">
    <div className="mx-auto max-w-xl">
      <p className="text-sm font-bold uppercase tracking-wider text-cyan-300">SlapWrapz · Fayetteville, GA</p>
      <h1 className="mt-2 text-3xl font-black">Tell us about yur project</h1>
      <p className="mt-2 text-slate-300">Referred by Adam Callaway. Request a wrap, banner, sign, or other graphics. No payment is due on this form.</p>
      {saved ? <p className="mt-6 rounded-xl bg-emerald-950 p-5 text-emerald-100" role="status">Your request was received. Adam or the SlapWrapz team can follow up to get the details.</p> :
        <form onSubmit={submit} className="mt-6 grid gap-4 rounded-xl bg-white p-4 text-slate-950 sm:p-6">
          <label className="grid gap-1">Name<input name="name" autoComplete="name" maxLength={120} required className="min-h-11 rounded border px-3" /></label>
          <label className="grid gap-1">Email<input name="email" type="email" autoComplete="email" maxLength={254} className="min-h-11 rounded border px-3" /></label>
          <label className="grid gap-1">Phone<input name="phone" type="tel" autoComplete="tel" maxLength={40} className="min-h-11 rounded border px-3" /></label>
          <label className="grid gap-1">What do you need?<select name="service" className="min-h-11 rounded border px-3">
            <option value="wrap">Vehicle wrap</option><option value="banner">Banner</option><option value="signage">Sign or graphics</option><option value="other">Something else</option>
          </select></label>
          <label className="grid gap-1">Project details<textarea name="details" rows={4} maxLength={1500} minLength={3} required className="rounded border p-3" placeholder="Vehicle or sign size, what you want done, and any deadline" /></label>
          <label className="flex items-start gap-2 text-sm"><input className="mt-1" type="checkbox" name="consent" required /><span>I agree that Adam or SlapWrapz may contact me about this request by phone or email. This is not a signup for marketing messages.</span></label>
          {error&&<p className="text-sm text-red-700" role="alert">{error}</p>}
          <Button disabled={saving} type="submit">{saving?'Saving…':'Request a quote'}</Button>
        </form>}
      <a className="mt-4 inline-block text-cyan-300 underline" href="tel:+17706690861">Call the SlapWrapz shop</a>
    </div>
  </main>;
}

