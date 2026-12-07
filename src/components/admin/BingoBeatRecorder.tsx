import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { bingoRecordingExtension, bingoRecordingMimeTypes, bingoRecordingMs } from './bingoAudio';

export default function BingoBeatRecorder({ onFile, onBusy }: {
  onFile: (file: File) => void;
  onBusy: (value: boolean) => void;
}) {
  const [status, setStatus] = useState<'idle' | 'permission' | 'recording' | 'finishing'>('idle');
  const [message, setMessage] = useState('');
  const live = useRef(true);
  const recorder = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const startLock = useRef(false);

  function release() {
    clearTimeout(timer.current);
    stream.current?.getTracks().forEach(track => track.stop());
    stream.current = null; recorder.current = null;
  }

  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
      if (recorder.current && recorder.current.state !== 'inactive') recorder.current.stop();
      release();
    };
  }, []);

  function idle() {
    release(); startLock.current = false;
    if (live.current) { setStatus('idle'); onBusy(false); }
  }

  function stop() {
    const instance = recorder.current;
    if (instance?.state === 'recording') { setStatus('finishing'); instance.stop(); }
  }

  async function start() {
    if (startLock.current) return;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setMessage('This browser cannot record here. Upload a short audio file instead.');
      return;
    }
    const mimeType = bingoRecordingMimeTypes.find(type => MediaRecorder.isTypeSupported(type));
    if (!mimeType) { setMessage('This browser cannot make a supported recording. Upload an audio file instead.'); return; }
    startLock.current = true; onBusy(true); setStatus('permission'); setMessage('');
    try {
      const input = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!live.current) { input.getTracks().forEach(track => track.stop()); return; }
      stream.current = input;
      const capture = new MediaRecorder(input, { mimeType, audioBitsPerSecond: 96000 });
      recorder.current = capture;
      const chunks: Blob[] = [];
      capture.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
      capture.onerror = () => {
        if (recorder.current !== capture) return;
        idle(); if (live.current) setMessage('The recording did not finish. Try again or upload a file.');
      };
      capture.onstop = () => {
        if (recorder.current !== capture || !live.current) return;
        const format = capture.mimeType || mimeType;
        const ext = bingoRecordingExtension(format);
        idle();
        if (!ext || !chunks.some(chunk => chunk.size)) { setMessage('No audio was recorded. Check your microphone and try again.'); return; }
        onFile(new File(chunks, 'bingo-recording.' + ext, { type: format }));
      };
      capture.start(); setStatus('recording');
      timer.current = setTimeout(stop, bingoRecordingMs);
    } catch {
      idle();
      if (live.current) setMessage('The microphone could not start. Allow microphone access or upload a clip instead.');
    }
  }

  return <div className="space-y-2">
    {status === 'idle' && <Button variant="outline" type="button" onClick={() => void start()}>Record a clip</Button>}
    {status === 'permission' && <p role="status" className="text-sm">Waiting for microphone permission…</p>}
    {status === 'recording' && <><Button type="button" onClick={stop}>Stop recording</Button><p role="status" className="text-sm">Recording. Stops automatically after 15 seconds.</p></>}
    {status === 'finishing' && <p role="status" className="text-sm">Preparing your clip…</p>}
    {message && <p role="alert" className="text-sm text-red-800">{message}</p>}
  </div>;
}
