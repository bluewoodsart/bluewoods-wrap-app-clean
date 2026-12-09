import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { supabase } from '@/lib/supabase';

type Clip = { path: string; name: string };
type Draft = { state: string; video_id: string | null };
type Result = { enabled?: boolean; record?: Draft | null; error?: string };

async function request(ideaId: string, filePath: string, caption?: string): Promise<Result> {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error('Sign in again as a BWB owner.');
  const headers = { Authorization: `Bearer ${session.access_token}` };
  const endpoint = '/api/podcast-facebook-draft';
  const response = caption === undefined
    ? await fetch(`${endpoint}?${new URLSearchParams({ ideaId, filePath })}`, { headers, cache: 'no-store' })
    : await fetch(endpoint, {
        method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({ ideaId, filePath, caption, mode: 'unpublished_draft' }),
      });
  const body = await response.json() as Result;
  if (!response.ok) throw new Error(body.error || 'Facebook draft status unavailable.');
  return body;
}

export default function PodcastFacebookDraft({ ideaId, clips }: { ideaId: string; clips: Clip[] }) {
  const [file, setFile] = useState('');
  const [caption, setCaption] = useState('');
  const [checked, setChecked] = useState('');
  const [record, setRecord] = useState<Draft | null>(null);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const pending = useRef(false);
  const eligible = clips.filter((clip) => clip.path.toLowerCase().endsWith('.mp4'));

  useEffect(() => {
    if (!file) return;
    let active = true;
    request(ideaId, file).then((data) => {
      if (!active) return;
      setRecord(data.record ?? null);
      setStatus(data.enabled ? '' : 'Facebook Page publishing access is not configured.');
      setChecked(data.enabled ? file : '');
    }).catch(() => {
      if (active) { setStatus('Could not check Facebook draft status.'); setChecked(''); }
    });
    return () => { active = false; };
  }, [ideaId, file, refresh]);

  async function createDraft() {
    if (pending.current || checked !== file || !file || record) return;
    pending.current = true;
    setBusy(true); setStatus('Sending an unpublished draft to Meta…'); setChecked('');
    try {
      const data = await request(ideaId, file, caption.trim());
      setRecord(data.record ?? null);
      setStatus(data.record ? '' : 'Draft result is unavailable. Check status before continuing.');
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Check Meta Business Suite before continuing.');
    } finally {
      pending.current = false; setBusy(false);
    }
  }

  return <section className="space-y-2 rounded-md border border-slate-200 bg-white p-3">
    <p className="font-semibold">Facebook Reel draft · Blue Woods Brands</p>
    <p className="text-sm text-slate-700">Send a finished clip to Meta as an unpublished draft. This does not change YouTube or schedule a post.</p>
    {!eligible.length ? <p className="text-sm">Upload a finished MP4 above to begin.</p> : <>
      <label className="block text-sm">Clip for Facebook
        <select className="block w-full rounded border p-2" value={file} disabled={busy} onChange={(event) => {
          setFile(event.target.value); setRecord(null); setChecked(''); setStatus('');
        }}>
          <option value="">Choose an MP4</option>
          {eligible.map((clip) => <option key={clip.path} value={clip.path}>{clip.name}</option>)}
        </select>
      </label>
      {file && <>
        <label className="block text-sm">Facebook caption
          <textarea className="block w-full rounded border p-2" rows={3} maxLength={2200}
            value={caption} disabled={busy || Boolean(record)} onChange={(event) => setCaption(event.target.value)} />
        </label>
        <div className="flex flex-wrap gap-2">
          <Button type="button" disabled={busy || !eligible.some((clip) => clip.path === file) || checked !== file || Boolean(record)}
            onClick={() => void createDraft()}>Create unpublished Facebook draft</Button>
          <Button type="button" variant="outline" disabled={busy} onClick={() => {
            setChecked(''); setRefresh((current) => current + 1);
          }}>Check draft status</Button>
        </div>
      </>}
    </>}
    {status && <p role="status" className="text-sm">{status}</p>}
    {record && <p role="status" className="text-sm">
      {record.state === 'draft_submitted' ? 'Meta accepted the draft submission. Verify it in Meta Business Suite.'
        : 'Already attempted. Check Meta Business Suite before retrying; no duplicate will be sent.'}
      {record.video_id ? ` Video ID: ${record.video_id}.` : ''}
    </p>}
  </section>;
}
