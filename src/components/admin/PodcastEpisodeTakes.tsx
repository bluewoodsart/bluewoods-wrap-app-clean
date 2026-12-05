/// <reference types="vite/client" />
import { useEffect, useState } from 'react';
import { Upload } from 'tus-js-client';
import { Button } from '@/components/ui/button';
import { supabase } from '@/lib/supabase';

export type RecordingMode = 'audio' | 'video';
export type SavedTake = { id: string; title: string; kind: RecordingMode; is_test: boolean; path: string };
const bucket = 'bwb-podcast-takes';
export const takeUploadLimit = 50 * 1024 * 1024;
const chunkSize = 6 * 1024 * 1024;
const supported = {
  audio: { 'audio/mp4': 'm4a', 'audio/webm': 'webm', 'audio/ogg': 'ogg', 'audio/mpeg': 'mp3', 'audio/wav': 'wav' },
  video: { 'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov' },
};
export function normalizeTakeMime(mime: string, mode: RecordingMode, filename = '') {
  const ext = filename.toLowerCase().split('.').pop();
  if (ext) {
    const matchingName = Object.entries(supported[mode]).find(([, value]) => value === ext);
    if (matchingName) return { type: matchingName[0], extension: matchingName[1] };
  }
  const base = mime.toLowerCase().split(';')[0].trim();
  const match = Object.entries(supported[mode]).find(([type]) => type === base);
  if (match) return { type: match[0], extension: match[1] };
  return null;
}

export async function savePodcastTake(input: {
  id: string; episodeId: string; title: string; kind: RecordingMode; isTest: boolean; blob: Blob; filename: string;
}) {
  const { id, episodeId, title, kind, isTest, blob, filename } = input;
  const mime = normalizeTakeMime(blob.type, kind, filename);
  if (!mime || !blob.size || blob.size > takeUploadLimit) throw new Error('Choose a supported recording up to 50 MB.');

  const path = 'episodes/' + episodeId + '/' + id + '.' + mime.extension;
  const assets = supabase.storage.from(bucket);
  if (blob.size > chunkSize) {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) throw new Error('Your session expired. Sign in and try again.');
    const endpoint = (import.meta.env.VITE_SUPABASE_URL as string).replace('.supabase.co', '.storage.supabase.co') + '/storage/v1/upload/resumable';
    await new Promise<void>((resolve, reject) => {
      const upload = new Upload(blob, {
        endpoint, chunkSize, retryDelays: [0, 1000, 3000], removeFingerprintOnSuccess: true,
        headers: { authorization: 'Bearer ' + session.access_token },
        metadata: { bucketName: bucket, objectName: path, contentType: mime.type },
        onError: reject, onSuccess: () => resolve(),
      });
      upload.start();
    }).catch(async (error) => { const check = await assets.createSignedUrl(path, 60); if (!check.data?.signedUrl) throw error; });
  } else {
    const put = await assets.upload(path, blob, { contentType: mime.type, upsert: false });
    if (put.error) {
      const check = await assets.createSignedUrl(path, 60);
      if (!check.data?.signedUrl) throw put.error;
    }
  }
  const { error } = await supabase.from('bwb_podcast_takes').insert({ id, idea_id: episodeId, title, kind, is_test: isTest, path });
  if (error && error.code !== '23505') throw error;
}

export default function PodcastEpisodeTakes({ episodeId, revision }: { episodeId: string; revision: number }) {
  const [takes, setTakes] = useState<SavedTake[]>([]);
  const [opened, setOpened] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [play, setPlay] = useState<{ url: string; take: SavedTake } | null>(null);
  useEffect(() => {
    if (!opened) return;
    let current = true;
    setError(''); setLoading(true);
    void (async () => {
      try {
        const { data, error: readError } = await supabase.from('bwb_podcast_takes').select('id,title,kind,is_test,path')
          .eq('idea_id', episodeId).order('created_at', { ascending: false }).limit(100);
        if (readError) throw readError;
        if (current) setTakes((data ?? []) as SavedTake[]);
      } catch { if (current) setError('Could not load episode recordings.'); }
      finally { if (current) setLoading(false); }
    })();
    return () => { current = false; };
  }, [episodeId, revision, opened]);

  async function preview(take: SavedTake) {
    setPlay(null); setError('');
    const { data, error: previewError } = await supabase.storage.from(bucket).createSignedUrl(take.path, 600);
    if (previewError || !data?.signedUrl) { setError('Could not open this recording.'); return; }
    setPlay({ url: data.signedUrl, take });
  }

  return <details className="mt-4 rounded-lg border border-slate-200 p-3" onToggle={(event) => {
    const open = event.currentTarget.open;
    setOpened(open); if (!open) setPlay(null);
  }}>
    <summary className="cursor-pointer text-sm font-semibold">Named episode recordings</summary>
    {opened && <div className="mt-2 space-y-2">
      {loading ? <p role="status" className="text-sm">Loading recordings…</p> : !takes.length && !error && <p className="text-sm text-slate-600">No saved takes yet.</p>}
      {takes.map((take) => <div key={take.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <span>{take.title} · {take.is_test ? 'Test' : 'Production'} · {take.kind}</span>
        <Button type="button" size="sm" variant="outline" onClick={() => void preview(take)}>Play {take.title}</Button>
      </div>)}
      {play && (play.take.kind === 'audio' ? <audio controls src={play.url} className="w-full" aria-label={play.take.title} />
        : <video controls playsInline src={play.url} className="max-h-80 w-full bg-slate-950" aria-label={play.take.title} />)}
      {error && <p role="alert" className="text-sm text-rose-800">{error}</p>}
    </div>}
  </details>;
}
