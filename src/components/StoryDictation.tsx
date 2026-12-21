import { useEffect, useRef, useState } from "react";
import { Mic2, Square } from "lucide-react";

type RecognitionResult = { isFinal: boolean; [index: number]: { transcript: string } };
type Recognition = {
  lang: string; continuous: boolean; interimResults: boolean;
  onresult: ((event: { resultIndex: number; results: ArrayLike<RecognitionResult> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null; start(): void; stop(): void; abort(): void;
};
type RecognitionConstructor = new () => Recognition;

export default function StoryDictation({ onTranscript, onListeningChange }: {
  onTranscript: (text: string) => void;
  onListeningChange: (listening: boolean) => void;
}) {
  const ref = useRef<Recognition | null>(null);
  const [listening, setListening] = useState(false);
  const [status, setStatus] = useState("");
  const browser = typeof window === "undefined" ? null : window as unknown as {
    SpeechRecognition?: RecognitionConstructor; webkitSpeechRecognition?: RecognitionConstructor;
  };
  const Speech = browser?.SpeechRecognition ?? browser?.webkitSpeechRecognition;
  useEffect(() => () => {
    if (ref.current) {
      ref.current.onend = null;
      ref.current.onresult = null;
      ref.current.onerror = null;
      ref.current.abort();
      ref.current = null;
    }
  }, []);
  function start() {
    if (!Speech || ref.current) return;
    const recognition = new Speech();
    ref.current = recognition;
    recognition.lang = "en-US";
    recognition.continuous = true;
    recognition.interimResults = false;
    recognition.onresult = (event) => {
      const chunks: string[] = [];
      for (let i = event.resultIndex; i < event.results.length; i++) {
        if (event.results[i].isFinal) chunks.push(event.results[i][0].transcript.trim());
      }
      if (chunks.length) onTranscript(chunks.join(" "));
    };
    const finish = () => {
      if (ref.current !== recognition) return;
      ref.current = null;
      setListening(false);
      onListeningChange(false);
    };
    recognition.onerror = ({ error }) => {
      setStatus(error === "not-allowed" ? "Microphone permission was declined. You can still type your story." : "Dictation stopped. You can try again or keep typing.");
      finish();
    };
    recognition.onend = finish;
    try {
      recognition.start();
      setListening(true);
      onListeningChange(true);
      setStatus("");
    } catch {
      finish();
      setStatus("Microphone could not start. You can still type your story.");
    }
  }
  function stop() {
    try { ref.current?.stop(); setStatus("Finishing dictation…"); } catch { ref.current?.abort(); }
  }
  return <div className="mt-2 flex flex-col items-start gap-2">
    {Speech ? <button type="button" onClick={listening ? stop : start} aria-pressed={listening} className="inline-flex items-center gap-2 rounded-md border border-[#ed3832]/60 bg-[#ed3832]/10 px-3 py-2 text-sm font-bold text-[#ffb0a8]">{listening ? <Square size={16} /> : <Mic2 size={16} />}{listening ? "Stop dictation" : "Speak your story"}</button> : <p className="text-xs text-white/60">Browser dictation is unavailable. You can type or use your device keyboard’s microphone.</p>}
    {Speech && <p className="text-xs leading-relaxed text-white/60">Optional dictation uses your browser’s speech service, which may process audio online. This site saves only the text you submit. Review and edit it before sending.</p>}
    {(listening || status) && <p role="status" className="text-sm text-[#ffb0a8]">{listening ? "Listening — stop before submitting." : status === "Finishing dictation…" ? "Dictation stopped." : status}</p>}
  </div>;
}
