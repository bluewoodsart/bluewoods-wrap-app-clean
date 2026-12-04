import { useEffect, useRef, useState } from 'react';
import { Upload as TusUpload } from 'tus-js-client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { supabase } from '@/lib/supabase';

const bucket = 'bwb-podcast-final';
const maxFileSize = 50 * 1024 * 1024;
const chunkSize = 6 * 1024 * 1024;
const types: Record<string, string> = { mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime' };
const watchUrl = (id: string) => `https://www.youtube.com/watch?v=${id}`;
type Release = { selected_path: string | null; youtube_id: string | null };
type FinalVideo = { path: string; name: string; date: string | null };
const emptyRelease: Release = { selected_path: null, youtube_id: null };

export function youtubeVideoId(value: string): string | null {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password || url.port) return null;
    const id = url.hostname === 'youtu.be' && url.pathname.split('/').length === 2
      ? url.pathname.slice(1)
      : ['youtube.com', 'www.youtube.com', 'm.youtube.com'].includes(url.hostname) && url.pathname === '/watch'
        ? url.searchParams.get('v') : null;
    return id && /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
  } catch { return null; }
}

export default function PodcastReleasePrep({ ideaId, youtubeHandle }: { ideaId: string; youtubeHandle?: string }) {
  const input = useRef<HTMLInputElement>(null);
  const folder = `episodes/${ideaId}`;
  const [files, setFiles] = useState<FinalVideo[]>([]);
  const [release, setRelease] = useState<Release>(emptyRelease);
  const [link, setLink] = useState('');
  const [playback, setPlayback] = useState('');
  const [download, setDownload] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [refresh, setRefresh] = useState(0);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    void (async () => {
      try {
        const [assets, prep] = await Promise.all([
          supabase.storage.from(bucket).list(folder, { limit: 100, sortBy: { column: 'created_at', order: 'desc' } }),
          supabase.from('bwb_podcast_release_prep').select('selected_path,youtube_id').eq('idea_id', ideaId).maybeSingle(),
        ]);
        if (assets.error || prep.error) throw new Error('Unavailable');
        if (!active) return;
        const current = (prep.data as Release | null) ?? emptyRelease;
        setFiles((assets.data ?? []).filter((asset) => asset.id).map((asset) => ({ path: `${folder}/${asset.name}`, name: asset.name.slice(37), date: asset.created_at })));
        setRelease(current);
        setLink(current.youtube_id ? watchUrl(current.youtube_id) : '');
      } catch {
        if (active) setError('Finished media couldn’t load. Refresh or check your Owner Admin session.');
      } finally { if (active) setLoading(false); }
    })();
    return () => { active = false; };
  }, [folder, ideaId, refresh]);

  async function upload(file: File) {
    const extension = file.name.split('.').pop()?.toLowerCase() || '';
    const contentType = types[extension];
    setError(''); setNotice(''); setProgress(0);
    if (!contentType || (file.type && file.type !== contentType) || file.size === 0 || file.size > maxFileSize) {
      setError('Choose a non-empty MP4, WebM or MOV file up to 50 MB. For larger exports, keep the original in your editing workspace.'); return;
    }
    setBusy(true);
    const name = file.name.slice(0, -(extension.length + 1)).toLowerCase()
      .replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80) || 'export';
    const path = `${folder}/${crypto.randomUUID()}-${name}.${extension}`;
    try {
      if (file.size > chunkSize) {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session) throw new Error('Session expired');
        const endpoint = `${(import.meta.env.VITE_SUPABASE_URL as string).replace('.supabase.co', '.storage.supabase.co')}/storage/v1/upload/resumable`;
        await new Promise<void>((resolve, reject) => {
          const task = new TusUpload(file, {
            endpoint, chunkSize, retryDelays: [0, 3000, 5000], removeFingerprintOnSuccess: true,
            headers: { authorization: `Bearer ${session.access_token}` },
            metadata: { bucketName: bucket, objectName: path, contentType },
            onProgress: (sent, total) => setProgress(Math.round(sent / total * 100)),
            onError: reject, onSuccess: () => resolve(),
          });
          task.start();
        });
      } else {
        const { error: uploadError } = await supabase.storage.from(bucket).upload(path, file, { contentType, upsert: false });
        if (uploadError) throw uploadError;
      }
      setRefresh((n) => n + 1);
      setNotice('Finished export uploaded. Select it below when you’ve reviewed it.');
    } catch { setError('The video wasn’t uploaded. Check the file and try again.'); }
    finally { setBusy(false); }
  }

  async function save(next: Release) {
    setError(''); setNotice(''); setBusy(true);
    try {
      const { error: saveError } = await supabase.from('bwb_podcast_release_prep').upsert({ idea_id: ideaId, ...next });
      if (saveError) throw saveError;
      if (next.selected_path !== release.selected_path) setDownload('');
      setRelease(next);
      setLink(next.youtube_id ? watchUrl(next.youtube_id) : '');
      setNotice(next.youtube_id ? 'YouTube link saved. No social posts were sent.' : 'Finished export selected. Nothing was uploaded to YouTube.');
    } catch { setError('The release selection wasn’t saved. Please try again.'); }
    finally { setBusy(false); }
  }

  async function preview(path: string) {
    setError(''); setPlayback('');
    try {
      const { data, error: previewError } = await supabase.storage.from(bucket).createSignedUrl(path, 600);
      if (previewError || !data?.signedUrl) throw new Error('Unavailable');
      setPlayback(data.signedUrl);
    } catch { setError('Couldn’t open this finished video.'); }
  }

  async function prepareDownload() {
    if (!release.selected_path) return;
    setError(''); setDownload('');
    try {
      const { data, error: downloadError } = await supabase.storage.from(bucket)
        .createSignedUrl(release.selected_path, 600, { download: true });
      if (downloadError || !data?.signedUrl) throw new Error('Unavailable');
      setDownload(data.signedUrl);
    } catch { setError('Couldn’t prepare the selected file.'); }
  }

  const selectedAvailable = files.some((file) => file.path === release.selected_path);
  const readyLink = selectedAvailable && release.youtube_id ? watchUrl(release.youtube_id) : '';

  return (
    <details className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
      <summary className="cursor-pointer font-black text-slate-950">Finished video &amp; release</summary>
      <p className="mt-2 text-sm text-slate-700">Keep raw submissions in the private Story Inbox. Upload the edited export here, preview it, then select the version you want to upload.</p>
      <div className="mt-3 space-y-3">
        <input ref={input} type="file" accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov" className="hidden"
          onChange={(event) => { const file = event.currentTarget.files?.[0]; event.currentTarget.value = ''; if (file) void upload(file); }} />
        <Button type="button" variant="outline" disabled={busy || loading} onClick={() => input.current?.click()}>{busy && progress ? `Uploading ${progress}%` : 'Upload finished video (up to 50 MB)'}</Button>
        {loading ? <p role="status">Loading finished videos…</p> : !files.length && <p className="text-sm">No finished exports yet.</p>}
        {files.map((file) => (
          <div key={file.path} className="flex flex-wrap items-center gap-2 rounded-md bg-white p-2">
            <span className="mr-auto min-w-0 break-all text-sm"><strong>{file.name}</strong>{file.date ? ` · ${new Date(file.date).toLocaleString()}` : ''}</span>
            <Button type="button" variant="ghost" size="sm" onClick={() => void preview(file.path)}>Preview</Button>
            <Button type="button" variant="outline" size="sm" disabled={busy || release.selected_path === file.path}
              onClick={() => {
                if (release.youtube_id && !window.confirm('Changing the selected export clears the saved YouTube link for this episode. Continue?')) return;
                void save({ selected_path: file.path, youtube_id: null });
              }}>
              {release.selected_path === file.path ? 'Selected for YouTube' : 'Select for YouTube'}
            </Button>
          </div>
        ))}
        {playback && <div className="space-y-2"><video className="max-h-80 w-full bg-slate-950" src={playback} controls playsInline preload="metadata" aria-label="Finished video preview" /><a href={playback} target="_blank" rel="noreferrer" className="text-sm underline">Open video file</a></div>}
        {selectedAvailable && <div className="space-y-2 rounded-md border border-slate-200 bg-white p-3">
          <p className="font-semibold">YouTube handoff</p>
          <p className="text-sm text-slate-700">Upload the selected file in YouTube Studio yourself. {youtubeHandle ? `Confirm you’re signed in to ${youtubeHandle} first.` : 'Confirm the correct channel first.'} Paste its watch link here when it’s ready to share.</p>
          <div className="flex flex-wrap gap-2">
            {download
              ? <Button variant="outline" asChild><a href={download}>Download selected video</a></Button>
              : <Button type="button" variant="outline" onClick={() => void prepareDownload()}>Prepare selected download</Button>}
            <Button variant="outline" asChild><a href="https://studio.youtube.com/" target="_blank" rel="noreferrer">Open YouTube Studio</a></Button>
          </div>
          <label className="block text-sm font-semibold">YouTube watch link
            <Input value={link} onChange={(event) => setLink(event.target.value)} placeholder="https://www.youtube.com/watch?v=…" />
          </label>
          <Button type="button" disabled={busy} onClick={() => {
            const id = youtubeVideoId(link.trim());
            if (!id) { setError('Paste a valid YouTube watch or youtu.be video link.'); return; }
            void save({ ...release, youtube_id: id });
          }}>Save watch link</Button>
        </div>}
        {readyLink && <div className="space-y-2 rounded-md border border-slate-200 bg-white p-3">
          <p className="font-semibold">Social handoff</p>
          <p className="text-sm text-slate-700">Confirm the YouTube link works signed out before sharing. Social publishing isn’t connected for this show. Use only its approved social profiles.</p>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" asChild><a href={readyLink} target="_blank" rel="noreferrer">Open watch link</a></Button>
            <Button type="button" variant="outline" onClick={() => void navigator.clipboard.writeText(readyLink).then(() => setNotice('Watch link copied.')).catch(() => setError('Couldn’t copy the link. Open it and copy from the address bar.'))}>Copy watch link</Button>
          </div>
        </div>}
        {notice && <p role="status" className="text-sm text-emerald-800">{notice}</p>}
        {error && <p role="alert" className="text-sm text-red-700">{error} <button type="button" className="underline" disabled={busy} onClick={() => setRefresh((n) => n + 1)}>Refresh</button></p>}
      </div>
    </details>
  );
}
