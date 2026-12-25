import { compactVideo } from './compactVideo';
import { useEffect, useRef, useState } from 'react';
import { Download, Mic2, Square, Video } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { normalizeTakeMime, savePodcastTake, takeUploadLimit } from './PodcastEpisodeTakes';

type Mode = 'video' | 'audio';
type Status = 'idle' | 'requesting' | 'recording' | 'finishing';
type Take = { id: string; url: string; blob: Blob; mode: Mode; filename: string; episodeId: string; title: string; isTest: boolean };

const recordingLimitMs = 10 * 60 * 1000;
const softSizeLimit = 45 * 1024 * 1024;
const formats = {
  video: ['video/mp4', 'video/webm;codecs=vp8,opus', 'video/webm'],
  audio: ['audio/mp4', 'audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/webm'],
};

export const recordingExtension = (mime: string, mode: Mode) => {
  const type = mime.toLowerCase();
  if (type.includes('mp4')) return mode === 'video' ? 'mp4' : 'm4a';
  if (type.includes('ogg')) return 'ogg';
  if (type.includes('quicktime')) return 'mov';
  return 'webm';
};

export default function PodcastRecordingRoom({ episodes, episodeId, onEpisodeChange, onSaved }: {
  episodes: { id: string; title: string }[]; episodeId: string;
  onEpisodeChange: (id: string) => void; onSaved: () => void;
}) {
  const [name, setName] = useState('');
  const [isTest, setIsTest] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedId, setSavedId] = useState('');
  const [status, setStatus] = useState<Status>('idle');
  const [take, setTake] = useState<Take | null>(null);
  const [activeMode, setActiveMode] = useState<Mode | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const owner = useRef(true);
  const stream = useRef<MediaStream | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const livePreview = useRef<HTMLVideoElement | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const objectUrl = useRef<string | null>(null);

  function releaseDevices() {
    if (timer.current !== undefined) clearTimeout(timer.current);
    timer.current = undefined;
    if (livePreview.current) livePreview.current.srcObject = null;
    stream.current?.getTracks().forEach((track) => track.stop());
    stream.current = null;
  }

  useEffect(() => {
    owner.current = true;
    return () => {
      owner.current = false;
      const current = recorder.current;
      if (current) {
        current.ondataavailable = current.onstop = current.onerror = null;
        if (current.state !== 'inactive') current.stop();
      }
      recorder.current = null;
      releaseDevices();
      if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
      objectUrl.current = null;
    };
  }, []);

  function finish() {
    const current = recorder.current;
    if (current && current.state !== 'inactive') {
      setStatus('finishing');
      current.stop();
    }
  }

  async function start(mode: Mode) {
    if (status !== 'idle' || saving || !episodeId || !name.trim()) return;
    if (take && savedId !== take.id && !window.confirm('Replace the take that has not been saved to an episode?')) return;
    const details = { episodeId, title: name.trim(), isTest };
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setError('This browser can’t record here. Try Chrome or Edge on a device with a microphone.'); return;
    }

    setError(''); setNotice(''); setStatus('requesting');
    try {
      const devices = await navigator.mediaDevices.getUserMedia({
        audio: true, video: mode === 'video' ? { width: { ideal: 1280 }, height: { ideal: 720 } } : false,
      });
      if (!owner.current) { devices.getTracks().forEach((track) => track.stop()); return; }
      stream.current = devices;
      const mimeType = formats[mode].find((format) => MediaRecorder.isTypeSupported?.(format));
      const options: MediaRecorderOptions = { audioBitsPerSecond: 96_000, ...(mode === 'video' ? { videoBitsPerSecond: 1_500_000 } : {}) };
      if (mimeType) options.mimeType = mimeType;
      const current = new MediaRecorder(devices, options);
      recorder.current = current;
      const chunks: Blob[] = [];
      let size = 0;
      let autoStopped = false;
      let failed = false;

      current.ondataavailable = ({ data }) => {
        if (!data.size) return;
        chunks.push(data);
        size += data.size;
        if (size >= softSizeLimit && current.state === 'recording') { autoStopped = true; finish(); }
      };
      current.onerror = () => { failed = true; if (owner.current) setError('Recording stopped unexpectedly. Try another take.'); };
      current.onstop = () => {
        releaseDevices();
        recorder.current = null;
        if (!owner.current) return;
        setStatus('idle'); setActiveMode(null);
        if (!size) { setError('No media was recorded. Check your microphone or camera, then try again.'); return; }
        const mime = current.mimeType || chunks[0]?.type || `${mode}/webm`;
        const blob = new Blob(chunks, { type: mime });
        const url = URL.createObjectURL(blob);
        if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
        objectUrl.current = url;
        const stamp = new Date().toISOString().replace(/[:.]/g, '-');
        setTake({ ...details, id: crypto.randomUUID(), blob, url, mode, filename: `${stamp}.${recordingExtension(mime, mode)}` });
        if (autoStopped) setNotice('Clip limit reached. Preview and download this take before starting the next.');
        else if (failed) setNotice('A partial take is available to review.');
      };
      current.start(1000);
      setActiveMode(mode);
      setStatus('recording');
      timer.current = setTimeout(() => { autoStopped = true; finish(); }, recordingLimitMs);
    } catch (failure) {
      releaseDevices(); recorder.current = null;
      if (!owner.current) return;
      setStatus('idle'); setActiveMode(null);
      const denied = failure instanceof DOMException && failure.name === 'NotAllowedError';
      setError(denied
        ? 'Camera or microphone access was denied. Allow it for this site and try again.'
        : 'Couldn’t start recording. Check that your camera and microphone are connected and not in use.');
    }
  }

  function importTake(file: File, mode: Mode) {
    if (!episodeId || !name.trim()) return;
    if (!normalizeTakeMime(file.type, mode, file.name) || !file.size || (mode === 'audio' && file.size > takeUploadLimit)) {
      setError('Choose a supported video or an audio file up to 50 MB.'); return;
    }
    if (take && savedId !== take.id && !window.confirm('Replace the take that has not been saved to an episode?')) return;
    if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
    objectUrl.current = URL.createObjectURL(file);
    setTake({ id: crypto.randomUUID(), url: objectUrl.current, blob: file, filename: file.name,
      episodeId, title: name.trim(), mode, isTest });
    setError(''); setNotice('');
  }

  async function saveCurrentTake() {
    if (!take || saving || savedId === take.id) return;
    setSaving(true); setError(''); setNotice('');
    try {
      let { blob, filename } = take;
      if (take.mode === 'video' && blob.size > takeUploadLimit) {
        try {
          const copy = await compactVideo(new File([blob], filename, { type: blob.type }), takeUploadLimit,
            percent => { if (owner.current) setNotice(`Compressing video ${percent}%`); });
          if (copy.size > takeUploadLimit) throw new Error('Too large');
          blob = copy;
          filename = copy.name;
        } catch {
          if (owner.current) {
            setNotice('');
            setError('Could not compress this video below 50 MB. Try a shorter MP4. Your original is unchanged.');
          }
          return;
        }
        if (!owner.current) return;
        setNotice('Saving compressed copy...');
      }
      await savePodcastTake({ ...take, blob, filename, kind: take.mode });
      if (!owner.current) return;
      setSavedId(take.id);
      setNotice('Saved to the episode. Nothing was published.');
      onSaved();
    } catch { if (owner.current) { setNotice(''); setError('Could not save this take. Keep the tab open and retry, or download a backup.'); } }
    finally { if (owner.current) setSaving(false); }
  }

  const formDisabled = status !== 'idle' || saving;
  const ready = Boolean(episodeId && episodes.some((episode) => episode.id === episodeId) && name.trim());

  return (
    <Card id="podcast-recording-room" className="border-violet-200 bg-violet-50/50 shadow-sm">
      <CardHeader><CardTitle className="flex items-center gap-2"><Mic2 className="h-5 w-5 text-violet-700" />BWB Recording Room</CardTitle></CardHeader>
      <CardContent className="space-y-3">
        <p className="text-sm leading-6 text-slate-700">Record a solo intro or clip with your microphone or camera. Get permission from anyone whose voice or image will be recorded.</p>
        <p className="text-xs text-slate-600">Choose an episode and name the take, including tests. Preview it and click Save to episode to keep it. Remote guests and separate tracks aren’t available yet.</p>
        <label className="block text-sm font-semibold">Episode
          <select aria-label="Recording episode" value={episodeId} onChange={(event) => onEpisodeChange(event.target.value)} disabled={formDisabled} className="mt-1 block w-full rounded-md border border-slate-300 bg-white px-2 py-1.5">
            <option value="">Choose an episode</option>
            {episodes.map((episode) => <option key={episode.id} value={episode.id}>{episode.title}</option>)}
          </select>
        </label>
        {!episodes.length && <p className="text-xs text-slate-700">Add an episode in the season plan first.</p>}
        <label className="block text-sm font-semibold">Take name
          <Input value={name} maxLength={120} placeholder="e.g. Testing recording" disabled={formDisabled} onChange={(event) => setName(event.target.value)} />
        </label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={isTest} disabled={formDisabled} onChange={(event) => setIsTest(event.target.checked)} />Test recording</label>
        {activeMode === 'video' && <video ref={(element) => {
          livePreview.current = element;
          if (element && stream.current && element.srcObject !== stream.current) element.srcObject = stream.current;
        }} autoPlay muted playsInline aria-label="Live camera preview" className="w-full rounded-lg bg-slate-950" />}
        {status === 'idle' || status === 'requesting' ? <div className="flex flex-wrap gap-2">
          <Button type="button" size="sm" disabled={formDisabled || !ready} onClick={() => void start('audio')}><Mic2 className="mr-2 h-4 w-4" />Record audio</Button>
          <Button type="button" size="sm" variant="outline" disabled={formDisabled || !ready} onClick={() => void start('video')}><Video className="mr-2 h-4 w-4" />Record video</Button>
        </div> : <Button type="button" size="sm" variant="destructive" disabled={status !== 'recording'} onClick={finish}><Square className="mr-2 h-4 w-4" />Stop recording</Button>}
        {status !== 'idle' && <p role="status" className="text-sm font-semibold">{status === 'requesting' ? 'Waiting for permission…' : status === 'recording' ? 'Recording…' : 'Preparing your take…'}</p>}
        {ready && !formDisabled && <details className="text-sm">
          <summary className="cursor-pointer">Import a previously downloaded take</summary>
          <label className="mt-2 block">Import audio<input type="file" accept="audio/*,.webm,.m4a,.ogg,.mp3,.wav" className="block w-full text-xs" onChange={(event) => { const file = event.currentTarget.files?.[0]; event.currentTarget.value = ''; if (file) importTake(file, 'audio'); }} /></label>
          <label className="mt-2 block">Import video<input type="file" accept="video/*,.mp4,.webm,.mov" className="block w-full text-xs" onChange={(event) => { const file = event.currentTarget.files?.[0]; event.currentTarget.value = ''; if (file) importTake(file, 'video'); }} /></label>
        </details>}
        {take && status === 'idle' && <div className="space-y-2 border-t border-violet-200 pt-3">
          <p className="text-sm font-semibold">{take.title} · {take.isTest ? 'Test' : 'Production'}</p>
          <p className="text-xs text-slate-600">Episode: {episodes.find((episode) => episode.id === take.episodeId)?.title ?? 'Previously selected episode'}</p>
          {take.mode === 'video' ? <video src={take.url} controls playsInline className="w-full rounded-lg bg-slate-950" aria-label="Recorded video preview" /> : <audio src={take.url} controls className="w-full" aria-label="Recorded audio preview" />}
          <Button type="button" size="sm" disabled={saving || savedId === take.id} onClick={() => void saveCurrentTake()}>{saving ? 'Saving take…' : savedId === take.id ? 'Saved to episode' : 'Save to episode'}</Button>
          <Button variant="outline" size="sm" asChild><a href={take.url} download={take.filename}><Download className="mr-2 h-4 w-4" />Download recording</a></Button>
        </div>}
        {notice && <p role="status" className="text-sm text-slate-700">{notice}</p>}
        {error && <p role="alert" className="text-sm text-rose-800">{error}</p>}
      </CardContent>
    </Card>
  );
}
