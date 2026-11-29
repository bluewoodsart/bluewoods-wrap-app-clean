import { useEffect, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { supabase } from '@/lib/supabase';

const panel = ['Demo voter A', 'Demo voter B', 'Demo voter C'];
const options = ['Feature it', 'Ask a follow-up', 'Not this round'] as const;
type Choice = typeof options[number];
type Phase = 'draft' | 'open' | 'closed';
type Ballot = { choice: Choice; feedback: string };
type Contact = { email: string; voter: boolean; updates: boolean };

function VoterTicker({ count, invited }: { count: number; invited: number }) {
  return <div className="rounded-xl bg-slate-950 p-4 text-white">
    <span className="text-sm font-semibold uppercase tracking-wider text-rose-300">Voter ticker · Demo</span>
    <p aria-live="polite" className="mt-1 text-xl font-bold">{count} of {invited} panel votes received</p>
    <progress className="mt-2 h-3 w-full accent-rose-400" value={count} max={invited} aria-label="Demo ballots received" />
  </div>;
}

function BallotPreview() {
  const [phase, setPhase] = useState<Phase>('draft');
  const [voter, setVoter] = useState(panel[0]);
  const [choice, setChoice] = useState<Choice | ''>('');
  const [feedback, setFeedback] = useState('');
  const [votes, setVotes] = useState<Record<string, Ballot>>({});
  const cast = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (phase !== 'open' || !choice) return;
    setVotes((existing) => existing[voter] ? existing : { ...existing, [voter]: { choice, feedback: feedback.trim() } });
    setChoice('');
    setFeedback('');
  };
  return <div className="mt-3 space-y-3">
    <p className="text-sm text-slate-600">Try approving and voting on a sample excerpt. Nothing here is sent, saved, or added to the live count.</p>
    <div className="rounded-lg border border-slate-200 p-3"><p className="font-semibold">The neighborhood payphone</p><p className="text-sm text-slate-600">A fictional story about the payphone that kept a whole block connected before everyone had a phone.</p></div>
    <VoterTicker count={Object.keys(votes).length} invited={panel.length} />
    {phase === 'draft' && <Button type="button" onClick={() => setPhase('open')}>Approve sample and open demo vote</Button>}
    {phase === 'open' && <form onSubmit={cast} className="space-y-3">
      <label className="block text-sm font-semibold" htmlFor="genx-demo-voter">Preview as</label>
      <select id="genx-demo-voter" className="min-h-11 w-full rounded border p-2" value={voter} onChange={(e) => {setVoter(e.target.value);setChoice('');setFeedback('');}}>
        {panel.map((name) => <option key={name}>{name}</option>)}
      </select>
      {votes[voter] ? <p role="status">This demo panelist has already voted.</p> : <>
        <fieldset className="space-y-2">
          <legend className="mb-2 font-semibold">Would you put this story on the show?</legend>
          {options.map((option) => <label className="flex min-h-10 items-center gap-2 rounded border px-3" key={option}>
            <input name="genx-demo-choice" type="radio" value={option} required checked={choice === option} onChange={() => setChoice(option)} />{option}
          </label>)}
        </fieldset>
        <label className="block text-sm font-semibold" htmlFor="genx-demo-feedback">What would you ask the storyteller? (Optional)</label>
        <textarea id="genx-demo-feedback" className="w-full rounded border p-2" value={feedback} maxLength={300} onChange={(e) => setFeedback(e.target.value)} />
        <Button type="submit">Cast demo vote</Button>
      </>}
      <Button type="button" variant="outline" onClick={() => setPhase('closed')}>Close demo voting</Button>
    </form>}
    {phase === 'closed' && <div className="space-y-2">
      <h4 className="font-semibold">Demo results</h4>
      <ul className="space-y-1">{options.map((option) => <li key={option}>{option}: {Object.values(votes).filter((vote) => vote.choice === option).length}</li>)}</ul>
      {Object.values(votes).filter((vote) => vote.feedback).map((vote, i) => <p className="whitespace-pre-wrap break-words text-sm" key={i}>{vote.feedback}</p>)}
      <Button type="button" variant="outline" onClick={() => {setPhase('draft');setVotes({});setVoter(panel[0]);setChoice('');setFeedback('');}}>Reset demo</Button>
    </div>}
  </div>;
}

export default function GenXVoterPanel() {
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [voterCount, setVoterCount] = useState<number | null>(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let current = true;
    setLoading(true);
    setError(false);
    void Promise.all([
      supabase.from('genx_voter_signups').select('email', { count: 'exact' }).order('created_at', { ascending:false }).limit(100),
      supabase.from('genx_email_subscribers').select('email').order('created_at', { ascending:false }).limit(100),
    ]).then(([panel, updates]) => {
      if (!current) return;
      if (panel.error || updates.error) { setError(true); return; }
      const all = new Map<string, Contact>();
      for (const [group, rows] of [['voter', panel.data], ['updates', updates.data]] as const) {
        for (const row of rows ?? []) {
          const key = row.email.trim().toLowerCase();
          const contact = all.get(key) ?? { email:key, voter:false, updates:false };
          contact[group] = true;
          all.set(key, contact);
        }
      }
      setContacts([...all.values()]);
      setVoterCount(panel.count);
    }).catch(() => { if (current) setError(true); }).finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [attempt]);
  return <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 sm:p-5" aria-labelledby="genx-audience-title">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div><h2 id="genx-audience-title" className="text-xl font-bold">Audience & voter panel</h2><p className="text-sm text-slate-600">One place to review both lists. Voter invitations and episode updates are separate opt-ins.</p></div>
      <Button type="button" variant="outline" disabled={loading} onClick={() => setAttempt((n) => n + 1)}>Refresh audience</Button>
    </div>
    {loading && <p role="status" className="text-sm">Loading audience…</p>}
    {!loading && error && <p role="alert" className="text-sm text-rose-700">Couldn’t load the audience. Try refreshing.</p>}
    {!loading && !error && <div>
      <p className="text-sm font-semibold">Voter panel signups: {voterCount ?? '—'}</p>
      {contacts.length ? <details className="mt-2"><summary className="cursor-pointer text-sm font-semibold">Show recent signup addresses</summary>
        <ul className="mt-2 divide-y">{contacts.map((contact) => <li key={contact.email} className="break-all py-2 text-sm"><span className="font-semibold">{contact.email}</span> · {[contact.voter && 'Voter panel', contact.updates && 'Episode updates'].filter(Boolean).join(' + ')}</li>)}</ul>
      </details> : <p className="text-sm text-slate-600">No signups yet.</p>}
    </div>}
    <details className="rounded-lg border border-slate-200 p-3"><summary className="cursor-pointer font-semibold">Try the voter ticker</summary><BallotPreview /></details>
  </section>;
}
