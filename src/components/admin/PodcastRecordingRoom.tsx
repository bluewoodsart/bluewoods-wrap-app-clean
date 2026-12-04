import { useEffect, useRef, useState } from 'react';
import { Download, Mic2, Square, Video } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

type Mode = 'video' | 'audio';
type Status = 'idle' | 'requesting' | 'recording' | 'finishing';
type Take = { url: string; mode: Mode; filename: string };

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

export default function PodcastRecordingRoom() {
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
    if (status !== 'idle') return;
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
        const url = URL.createObjectURL(new Blob(chunks, { type: mime }));
        if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
        objectUrl.current = url;
        const stamp = new Date().toISOString().replace(/[:.]/g, '-');
        setTake({ url, mode, filename: `bwb-podcast-${stamp}.${recordingExtension(mime, mode)}` });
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

  return (
    <Card className="border-violet-200 bg-violet-50/50 shadow-sm">
      <CardHeader><CardTitle className="flex items-center gap-2"><Mic2 className="h-5 w-5 text-violet-700" />BWB Recording Room</CardTitle></CardHeader>
      <CardContent className="space-y-3">
        <p className="text-sm leading-6 text-slate-700">Record a solo intro or clip with your microphone or camera. Get permission from anyone whose voice or image will be recorded.</p>
        <p className="text-xs text-slate-600">Takes stay in this tab. Download before leaving. Remote guests and separate tracks aren’t available yet.</p>
        {activeMode === 'video' && <video ref={(element) => {
          livePreview.current = element;
          if (element && stream.current && element.srcObject !== stream.current) element.srcObject = stream.current;
        }} autoPlay muted playsInline aria-label="Live camera preview" className="w-full rounded-lg bg-slate-950" />}
        {status === 'idle' || status === 'requesting' ? <div className="flex flex-wrap gap-2">
          <Button type="button" size="sm" disabled={status !== 'idle'} onClick={() => void start('audio')}><Mic2 className="mr-2 h-4 w-4" />Record audio</Button>
          <Button type="button" size="sm" variant="outline" disabled={status !== 'idle'} onClick={() => void start('video')}><Video className="mr-2 h-4 w-4" />Record video</Button>
        </div> : <Button type="button" size="sm" variant="destructive" disabled={status !== 'recording'} onClick={finish}><Square className="mr-2 h-4 w-4" />Stop recording</Button>}
        {status !== 'idle' && <p role="status" className="text-sm font-semibold">{status === 'requesting' ? 'Waiting for permission…' : status === 'recording' ? 'Recording…' : 'Preparing your take…'}</p>}
        {take && status === 'idle' && <div className="space-y-2">
          {take.mode === 'video' ? <video src={take.url} controls playsInline className="w-full rounded-lg bg-slate-950" aria-label="Recorded video preview" /> : <audio src={take.url} controls className="w-full" aria-label="Recorded audio preview" />}
          <Button variant="outline" size="sm" asChild><a href={take.url} download={take.filename}><Download className="mr-2 h-4 w-4" />Download recording</a></Button>
        </div>}
        {notice && <p role="status" className="text-sm text-slate-700">{notice}</p>}
        {error && <p role="alert" className="text-sm text-rose-800">{error}</p>}
      </CardContent>
    </Card>
  );
}
