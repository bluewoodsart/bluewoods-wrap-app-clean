import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { supabase } from '@/lib/supabase';

export type RepMomentumJob = {
  id: string;
  reference: string;
  name: string;
  email: string | null;
  phone: string | null;
  label: string;
  status: string;
  followUp: string | null;
  due: string | null;
  ready?: boolean;
  details?: string;
};

type Economics = {
  net_revenue_cents: number;
  production_cost_cents: number;
  protected_profit_cents: number;
  commission_bps: number | null;
  commission_cents: number | null;
};

const money = (cents: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(cents / 100);
const waitingStatuses = new Set(['quote_sent', 'sent', 'waiting_on_customer', 'need_deposit', 'awaiting_deposit']);
const closedStatuses = new Set(['completed', 'complete', 'closed', 'lost', 'cancelled']);
const jobStatus = (s: string) => s.replace(/_/g, ' ');

export function RepJobEconomics({ quoteId, owner = false }: { quoteId: string; owner?: boolean }) {
  const [values, setValues] = useState(['', '', '', '']);
  const [record, setRecord] = useState<Economics | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    setRecord(null);
    setValues(['', '', '', '']);
    void (async () => {
      const result = await supabase.rpc('get_rep_job_economics_pilot', { p_quote_id: quoteId });
      if (!active) return;
      if (result.error) setError('Job economics are unavailable right now.');
      const row = result.data as Economics | null;
      if (!result.error && row) {
        setRecord(row);
        setValues([row.net_revenue_cents, row.production_cost_cents, row.protected_profit_cents, row.commission_bps].map((value) => value === null ? '' : (value / 100).toFixed(2)));
      }
      setLoading(false);
    })();
    return () => { active = false; };
  }, [quoteId]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setSaved(false);
    const [net, cost, floor, rate] = values.map((v) => v.trim() === '' ? null : Math.round(Number(v) * 100));
    if ([net, cost, floor].some((v) => v === null || !Number.isSafeInteger(v) || v < 0 || v > 2147483647)
      || (rate !== null && (!Number.isSafeInteger(rate) || rate < 0 || rate > 10000))) {
      setError('Enter valid amounts and a commission rate from 0 to 100%.');
      return;
    }
    setSaving(true);
    setError('');
    const { data, error: failure } = await supabase.rpc('save_rep_job_economics_pilot', {
      p_quote_id: quoteId, p_net: net, p_cost: cost, p_floor: floor, p_rate_bps: rate
    });
    setSaving(false);
    if (failure || !data) { setError('Could not save. Confirm the quote is still assigned to Adam.'); return; }
    setRecord(data as Economics);
    setSaved(true);
  }

  return <section className="rounded-xl border border-slate-200 bg-white p-4" aria-label="Job economics">
    <h3 className="font-bold text-slate-950">Job Economics</h3>
    <p className="mt-1 text-sm text-slate-600">Private estimate. Not a payout or customer quote.</p>
    {loading ? <p className="mt-2 text-sm">Loading…</p> : <>
      {record && <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
        <div><dt>Net job revenue</dt><dd className="font-semibold">{money(record.net_revenue_cents)}</dd></div>
        <div><dt>Production cost</dt><dd className="font-semibold">{money(record.production_cost_cents)}</dd></div>
        <div><dt>Protected shop profit</dt><dd className="font-semibold">{money(record.protected_profit_cents)}</dd></div>
        <div><dt>Estimated commission</dt><dd className="font-semibold">{record.commission_cents === null ? 'Rate not set' : money(record.commission_cents)}</dd></div>
      </dl>}
      {!record && !error && <p className="mt-3 text-sm text-slate-600">Waiting on the shop to enter the numbers.</p>}
      {owner && <form className="mt-3 grid gap-3 sm:grid-cols-2" onSubmit={save}>
        {['Net revenue after discounts, before tax ($)', 'Estimated production cost incl. labor ($)', 'Minimum shop profit ($)', 'Approved commission % (optional)'].map((label, index) =>
          <label key={label} className="grid gap-1 text-sm font-medium">{label}<input className="h-10 rounded border px-2" type="number" min="0" max={index === 3 ? 100 : 21474836.47} step="0.01"
            required={index !== 3} value={values[index]} onChange={(e) => { const value = e.target.value; setSaved(false); setValues((all) => all.map((old, i) => i === index ? value : old)); }} /></label>)}
        <Button type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save private estimate'}</Button>
      </form>}
    </>}
    {error && <p className="mt-2 text-sm text-red-700" role="alert">{error}</p>}
    {saved && <p className="mt-2 text-sm text-green-700" role="status">Saved for the owner and assigned rep.</p>}
  </section>;
}

export default function RepMomentumPilot({ jobs, loading, onRefresh }: {
  jobs: RepMomentumJob[]; loading: boolean; onRefresh: () => Promise<void>;
}) {
  const [adding, setAdding] = useState(false);
  const [momentumOpen, setMomentumOpen] = useState(false);
  const [qr, setQr] = useState<{visits:number;submissions:number;qr_ids:string[]} | null>(null);
  const [qrOnly,setQrOnly] = useState(false);
  const [qrError,setQrError] = useState(false);
  const [jobId, setJobId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [notes, setNotes] = useState<Array<{ id: string; note_text: string }>>([]);
  const submission = useRef<string | null>(null);
  const locked = useRef(false);
  useEffect(() => {
    let active = true;
    void supabase.rpc('get_adam_referral_panel_v1').then(({data,error: failure}) => {
      if (active) {setQrError(Boolean(failure)); if (!failure && data) setQr(data);}
    });
    return () => {active = false;};
  }, [jobs.length]);
  const activeJob = jobs.find((job) => job.id === jobId);
  const next = [...jobs].filter((job) => job.followUp && !job.ready && !closedStatuses.has(job.status))
    .sort((a,b) => (a.due || '9999').localeCompare(b.due || '9999'))[0];
  const newQr = jobs.find((job)=>qr?.qr_ids.includes(job.id) && job.status==='new' && !job.ready);
  const openJobs = jobs.filter(job => !closedStatuses.has(job.status));
  const waitingOnCustomer = openJobs.filter(job => !job.ready && waitingStatuses.has(job.status));
  const waitingOnShop = openJobs.filter(job => job.ready && ['new','partial_lead','contacted'].includes(job.status));
  const actionJobs = openJobs.filter(job => !waitingOnShop.includes(job) && (job.followUp || !waitingOnCustomer.includes(job)))
    .sort((a, b) => (a.due || '9999').localeCompare(b.due || '9999'));
  const waiting = waitingOnCustomer.length;
  function goTo(id:string) {
    window.requestAnimationFrame(() => {
      const element = document.getElementById(id);
      element?.focus({ preventScroll:true });
      element?.scrollIntoView({ block:'start' });
    });
  }
  function openJob(id:string) {
    setJobId(id);setQrOnly(false);setNote('');setError('');
    goTo('rep-job-details');
  }
  function openIntake() {
    setAdding(true);setError('');setNotice('');
    goTo('rep-referral-form');
  }
  const groups = new Map<string, RepMomentumJob[]>();
  for (const job of jobs) {
    if(qrOnly && !qr?.qr_ids.includes(job.id)) continue;
    const key = (job.email?.trim().toLowerCase() || job.phone?.replace(/\D/g, '') || job.id) + ':' + job.name.trim().toLowerCase();
    groups.set(key, [...(groups.get(key) || []), job]);
  }

  async function addReferral(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (locked.current) return;
    const form = new FormData(event.currentTarget);
    submission.current ||= crypto.randomUUID();
    locked.current = true;
    setBusy(true);
    setNotice('');
    setError('');
    try {
      const result = await supabase.rpc('create_rep_referral_pilot', {
        p_submission_id: submission.current,
        p_name: String(form.get('name') || ''), p_email: String(form.get('email') || ''),
        p_phone: String(form.get('phone') || ''), p_job: String(form.get('job') || ''), p_notes: String(form.get('notes') || '')
      });
      if (result.error || !result.data) {
        setError(result.error?.code === '23505' ? 'Ask the shop to review and link the existing lead.' :
          result.error?.code === '22023' ? 'Check the customer’s contact information and job description.' : 'Could not save the referral. Try again.');
        return;
      }
      submission.current = null;
      setAdding(false);
      setNotice('Referral saved in BWB. Nothing was sent to the customer.');
      await onRefresh();
      setJobId(String(result.data));
    } finally { setBusy(false); locked.current = false; }
  }

  useEffect(() => {
    let active = true;
    setNotes([]);
    if (jobId) void (async () => {
      const { data, error: failure } = await supabase.rpc('get_quote_internal_notes_rep_v1', { p_quote_request_id: jobId });
      if (active && !failure && Array.isArray(data)) setNotes(data);
    })();
    return () => { active = false; };
  }, [jobId]);

  async function addNote(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!activeJob || !note.trim() || locked.current) return;
    const id = activeJob.id;
    locked.current = true;
    setBusy(true);
    setError('');
    try {
      const { error: failure } = await supabase.rpc('add_quote_internal_note_rep_v1', { p_quote_request_id: id, p_note_text: note.trim() });
      if (failure) { setError('Could not save this note.'); return; }
      setNote('');
      const { data } = await supabase.rpc('get_quote_internal_notes_rep_v1', { p_quote_request_id: id });
      if (Array.isArray(data)) setNotes(data);
      setNotice('Note saved to this job.');
    } finally { setBusy(false); locked.current = false; }
  }

  async function markReady() {
    if (!activeJob || busy) return;
    setBusy(true); setError(''); setNotice('');
    try {
      const {error:failure}=await supabase.rpc('mark_adam_lead_ready_v1',{p_quote_id:activeJob.id});
      if(failure){setError('Could not mark this lead ready. Refresh and try again.');return;}
      setNotice('Ready for shop quote. Nothing was sent to the customer.');
      await onRefresh();
    } finally { setBusy(false); }
  }

  return <div className="space-y-4">
    <section className="rounded-2xl border border-slate-700 bg-slate-950 p-5 text-slate-50" aria-label="Rep Momentum">
      <button type="button" aria-expanded={momentumOpen} aria-controls="rep-momentum-work" className="flex min-h-11 w-full items-center justify-between gap-3 rounded border border-slate-600 px-3 text-left font-semibold text-cyan-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-300" onClick={()=>setMomentumOpen(!momentumOpen)}>
        <span>Momentum</span><span className="text-sm text-slate-200">{momentumOpen ? 'Close work view' : 'Open work view'}</span>
      </button>
      <h1 className="mt-1 text-2xl font-black">Yur Next Step</h1>
      <p className="mt-2">{loading ? 'Checking your leads…' : next?.followUp || (newQr ? 'Follow up with ' + newQr.name + ' about the new QR request.' : '') || (jobs.length ? 'Review your assigned jobs.' : 'Add your first referral.')}</p>
      {(next || newQr) && <Button className="mt-3" disabled={busy} onClick={() => openJob((next || newQr)!.id)}>Open next job</Button>}
      <p className="mt-3 text-sm text-slate-300">{waiting} waiting on customer</p>
    </section>

    <section id="rep-momentum-work" hidden={!momentumOpen} className="rounded-2xl border border-slate-200 bg-white p-4" aria-label="Momentum work view">
      {momentumOpen&&<>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl font-bold">Momentum work view</h2>
        <Button type="button" variant="outline" disabled={busy||loading} onClick={()=>void onRefresh()}>Refresh work</Button>
      </div>
      <section className="mt-4" aria-label="Next steps">
        <h3 className="font-semibold">Next steps</h3>
        {loading ? <p className="mt-2 text-sm text-slate-600">Checking assigned work…</p> :
          actionJobs.length ? <ul className="mt-2 space-y-2">{actionJobs.map(job=><li key={job.id}>
            <button type="button" disabled={busy} onClick={()=>openJob(job.id)} className="block min-h-11 w-full break-words rounded-lg border p-3 text-left hover:bg-slate-50">
              <strong>{job.name} · {job.label}</strong>
              <span className="block text-sm text-slate-700">{job.followUp||'Review the job and update the shop.'}{job.due?' · Due '+job.due:''}</span>
            </button>
          </li>)}</ul> : <>
            <p className="mt-2 text-sm text-slate-600">No open next steps right now.</p>
            {!openJobs.length&&<Button type="button" className="mt-3" disabled={busy} onClick={openIntake}>Add a referral</Button>}
          </>}
      </section>
      <section className="mt-4" aria-label="Waiting">
        <h3 className="font-semibold">Waiting</h3>
        {!waitingOnCustomer.length&&!waitingOnShop.length ? <p className="mt-2 text-sm text-slate-600">Nothing is waiting on a customer or the shop.</p> :
          <ul className="mt-2 space-y-2">{[...waitingOnCustomer.map(job=>({job,label:'Waiting on customer'})),...waitingOnShop.map(job=>({job,label:'Waiting on shop quote'}))].map(({job,label})=><li key={job.id}>
            <button type="button" disabled={busy} onClick={()=>openJob(job.id)} className="block min-h-11 w-full break-words rounded-lg border p-3 text-left hover:bg-slate-50">
              <strong>{job.name} · {job.label}</strong><span className="block text-sm text-slate-700">{label}</span>
            </button>
          </li>)}</ul>}
      </section>
      </>}
    </section>
    <section className="rounded-2xl border border-slate-200 bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl font-bold">My Leads</h2>
        <Button onClick={() => { setAdding(!adding); setError(''); setNotice(''); }} disabled={busy}>{adding ? 'Close form' : 'Add a referral'}</Button>
      </div>
      <details className="mt-3 rounded-xl border bg-slate-50 p-3">
        <summary className="cursor-pointer font-semibold">My QR Leads</summary>
        <div className="mt-3 flex flex-wrap items-center gap-4">
          <a href="/adam-referral-qr.svg" download="slapwrapz-adam-qr.svg"><img width="128" height="128" src="/adam-referral-qr.svg" alt="Download Adam’s SlapWrapz referral QR code" /></a>
          <div className="text-sm"><a className="underline" href="https://www.slapwrapz.com/adam/refer" target="_blank" rel="noreferrer">Open referral form</a>
            <p className="mt-2">{qrError ? 'Counts are unavailable right now.' : qr ? qr.visits + ' QR page visits · ' + qr.submissions + ' submitted leads (30 days)' : 'Loading QR counts…'}</p>
            <p className="text-slate-600">Page visits are anonymous and are not sales or unique people.</p>
            <button type="button" className="mt-2 underline" onClick={()=>setQrOnly(!qrOnly)}>{qrOnly ? 'Show all leads' : 'Show only QR leads'}</button>
          </div>
        </div>
      </details>
      {qrOnly && !groups.size && <p className="mt-3 text-sm">No active submitted QR leads.</p>}
      {adding && <form id="rep-referral-form" tabIndex={-1} onSubmit={addReferral} className="mt-4 grid gap-3 rounded border p-3 sm:grid-cols-2">
        {([['name','Customer name','text',120],['email','Customer email','email',254],['phone','Customer phone','tel',40],['job','One vehicle or job','text',200]] as const).map(([key,label,type,length]) =>
          <label key={key} className="grid gap-1 text-sm">{label}<input className="h-10 rounded border px-2" name={key} type={type} required={key === 'name' || key === 'job'} maxLength={length} /></label>)}
        <p className="sm:col-span-2 text-sm text-slate-600">Enter at least one contact method. Enter each vehicle separately.</p>
        <label className="grid gap-1 text-sm sm:col-span-2">Notes for the shop<textarea name="notes" className="rounded border p-2" maxLength={2000} /></label>
        <Button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save referral'}</Button>
      </form>}
      {notice && <p className="mt-3 text-sm text-green-700" role="status">{notice}</p>}
      {error && <p className="mt-3 text-sm text-red-700" role="alert">{error}</p>}
      {!jobs.length && !loading && <p className="mt-3 text-sm text-slate-600">No assigned jobs yet. Add a referral or ask the shop to link an existing job.</p>}
      <div className="mt-3 grid gap-3 sm:grid-cols-2">{[...groups].map(([key, jobsForCustomer]) =>
        <article className="min-w-0 rounded-xl border p-3" key={key}><h3 className="break-words font-semibold">{jobsForCustomer[0].name}</h3>
          {jobsForCustomer.map((job) => <button type="button" disabled={busy} key={job.id} onClick={() => openJob(job.id)} aria-expanded={job.id === jobId} className="mt-2 block min-h-11 w-full break-words rounded border p-2 text-left text-sm hover:bg-slate-50">
            <strong>{job.label}</strong><span className="block capitalize text-slate-700">{job.ready ? 'Waiting on shop quote' : jobStatus(job.status)}{qr?.qr_ids.includes(job.id) ? ' · QR lead' : ''}</span>
            {job.followUp && <span className="block text-slate-700">{job.followUp}</span>}
          </button>)}
        </article>)}</div>
      {activeJob && <div id="rep-job-details" tabIndex={-1} className="mt-4 space-y-3 rounded-xl border border-slate-300 p-3">
        <h3 className="font-semibold">{activeJob.name} · {activeJob.label}</h3>
        <p className="break-words text-xs text-slate-600">{activeJob.reference}</p>
        {activeJob.details && <p className="whitespace-pre-wrap break-words text-sm">{activeJob.details}</p>}
        <div className="flex flex-wrap gap-3 text-sm">
          {activeJob.email && <a className="underline" href={'mailto:' + activeJob.email.replace(/[\r\n?&#]/g,'')}>Email customer</a>}
          {activeJob.phone && <a className="underline" href={'tel:' + activeJob.phone.replace(/[^+0-9]/g,'')}>Call customer</a>}
        </div>
        {!activeJob.ready && ['new','partial_lead','contacted'].includes(activeJob.status) &&
          <Button type="button" variant="outline" disabled={busy} onClick={()=>void markReady()}>Ready for shop quote</Button>}
        <RepJobEconomics key={activeJob.id} quoteId={activeJob.id} />
        <section aria-label="Notes for the shop">
          <h4 className="font-semibold">Notes for the shop</h4>
          {notes.map((n) => <p key={n.id} className="mt-2 break-words whitespace-pre-wrap rounded bg-slate-50 p-2 text-sm">{n.note_text}</p>)}
          <form className="mt-2 grid gap-2" onSubmit={addNote}>
            <textarea aria-label="New note for the shop" value={note} onChange={(e) => setNote(e.target.value)} maxLength={2000} className="rounded border p-2" />
            <Button className="justify-self-start" type="submit" disabled={busy || !note.trim()}>Save note</Button>
          </form>
        </section>
      </div>}
    </section>
  </div>;
}
