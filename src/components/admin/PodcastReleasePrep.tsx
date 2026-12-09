import { useEffect, useRef, useState } from 'react';
import { Upload as TusUpload } from 'tus-js-client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { supabase } from '@/lib/supabase';
import PodcastFacebookDraft from './PodcastFacebookDraft';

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

export type PodcastSocialDestination = { name: string; url: string };

export function validSocialDestinations(destinations: PodcastSocialDestination[]) {
  const seen = new Set<string>();
  return destinations.flatMap(({ name, url }) => {
    try {
      const parsed = new URL(url);
      if (!name.trim() || parsed.protocol !== 'https:' || parsed.username || parsed.password || parsed.port) return [];
      const href = parsed.href;
      if (seen.has(href)) return [];
      seen.add(href);
      return [{ name: name.trim(), url: href }];
    } catch { return []; }
  });
}

export function podcastSocialComposer(profile: string, post: string, link: string): string | null {
  const host = validSocialDestinations([{ name: 'Profile', url: profile }])[0];
  if (!host) return null;
  const hostname = new URL(host.url).hostname;
  if (['x.com', 'www.x.com', 'twitter.com', 'www.twitter.com'].includes(hostname)) {
    return 'https://twitter.com/intent/tweet?' + new URLSearchParams({ text: post });
  }
  if (hostname === 'bsky.app') return 'https://bsky.app/intent/compose?' + new URLSearchParams({ text: post });
  if (['facebook.com', 'www.facebook.com'].includes(hostname)) {
    return 'https://www.facebook.com/sharer/sharer.php?' + new URLSearchParams({ u: link });
  }
  return null;
}

export function PodcastSocialHandoff({ destinations, readyLink, episodeTitle }: {
  destinations: PodcastSocialDestination[];
  readyLink: string;
  episodeTitle?: string;
}) {
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [caption, setCaption] = useState<string | null>(null);
  const [copyStatus, setCopyStatus] = useState('');
  const profiles = validSocialDestinations(destinations);
  const chosen = profiles.filter((profile) => selected.has(profile.url));
  const shareCaption = caption ?? (episodeTitle?.trim() ? `Watch: ${episodeTitle.trim()}` : 'Watch the episode');
  const post = [shareCaption.trim(), readyLink].filter(Boolean).join('\n\n');

  async function copy(value: string, label: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopyStatus(label);
    } catch { setCopyStatus('Clipboard unavailable. Select and copy the text manually.'); }
  }

  return <div className="space-y-3 rounded-md border border-slate-200 bg-white p-3">
    <p className="font-semibold">Social handoff</p>
    <p className="text-sm text-slate-700">Confirm the YouTube link works signed out. Profile links are shortcuts, not signed-in connections. Nothing posts from BWB.</p>
    <div className="flex flex-wrap gap-2">
      <Button variant="outline" asChild><a href={readyLink} target="_blank" rel="noopener noreferrer">Open watch link</a></Button>
      <Button type="button" variant="outline" onClick={() => void copy(readyLink, 'Watch link copied.')}>Copy watch link</Button>
    </div>
    {profiles.length > 0 ? <fieldset className="space-y-2">
      <legend className="text-sm font-semibold">Choose where to share</legend>
      <div className="flex flex-wrap gap-3">
        {profiles.map((profile) => <label className="flex items-center gap-1.5 text-sm" key={profile.url}>
          <input type="checkbox" className="size-4" checked={selected.has(profile.url)} onChange={(event) => {
            const checked = event.currentTarget.checked;
            setSelected((before) => {
              const next = new Set(before);
              if (checked) next.add(profile.url);
              else next.delete(profile.url);
              return next;
            });
          }} />{profile.name}
        </label>)}
      </div>
    </fieldset> : <p className="text-sm text-slate-600">No social profiles saved for this show. You can still copy the watch link or share text.</p>}
    <label className="block space-y-1 text-sm font-semibold">Share caption
      <Input value={shareCaption} onChange={(event) => setCaption(event.target.value)} />
    </label>
    <label className="block space-y-1 text-sm font-semibold">Share text with watch link
      <textarea value={post} readOnly rows={3} onFocus={(event) => event.currentTarget.select()}
        className="block w-full rounded-md border border-slate-200 bg-slate-50 p-2 text-sm font-normal" />
    </label>
    <Button type="button" variant="outline" onClick={() => void copy(post, 'Share text copied.')}>Copy share text</Button>
    {chosen.length > 0 && <div className="space-y-2">
      <p className="text-sm text-slate-700">Confirm the correct account before posting. Where no draft is available, open the profile and paste your copied text.</p>
      <ul className="space-y-2">
        {chosen.map((profile) => {
          const composer = podcastSocialComposer(profile.url, post, readyLink);
          return <li key={profile.url} className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" asChild><a href={profile.url} target="_blank" rel="noopener noreferrer">Open {profile.name} profile</a></Button>
            {composer && <Button variant="outline" size="sm" asChild><a href={composer} target="_blank" rel="noopener noreferrer">Open {profile.name} share draft</a></Button>}
          </li>;
        })}
      </ul>
    </div>}
    {copyStatus && <p role="status" className="text-sm text-slate-700">{copyStatus}</p>}
  </div>;
}

export default function PodcastReleasePrep({ ideaId, youtubeHandle, socialDestinations = [], episodeTitle, showFacebookDraft = false }: {
  ideaId: string; youtubeHandle?: string; socialDestinations?: PodcastSocialDestination[]; episodeTitle?: string; showFacebookDraft?: boolean;
}) {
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
        {showFacebookDraft && !loading && <PodcastFacebookDraft key={ideaId} ideaId={ideaId} clips={files} />}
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
        {!loading && readyLink && <PodcastSocialHandoff key={readyLink} destinations={socialDestinations} readyLink={readyLink} episodeTitle={episodeTitle} />}
        {notice && <p role="status" className="text-sm text-emerald-800">{notice}</p>}
        {error && <p role="alert" className="text-sm text-red-700">{error} <button type="button" className="underline" disabled={busy} onClick={() => setRefresh((n) => n + 1)}>Refresh</button></p>}
      </div>
    </details>
  );
}
