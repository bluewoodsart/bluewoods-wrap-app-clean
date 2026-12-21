import { useEffect, useRef, useState } from "react";
import { Mic2, Square } from "lucide-react";
import "./StoryDictation.css";

type RecognitionResult = { isFinal: boolean; [index: number]: { transcript: string } };
type Recognition = {
  lang: string; continuous: boolean; interimResults: boolean;
  onresult: ((event: { resultIndex: number; results: ArrayLike<RecognitionResult> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onstart: (() => void) | null;
  onaudiostart: (() => void) | null;
  onspeechstart: (() => void) | null;
  onspeechend: (() => void) | null;
  onend: (() => void) | null; start(): void; stop(): void; abort(): void;
};
type RecognitionConstructor = new () => Recognition;

export default function StoryDictation({ onTranscript, onListeningChange }: {
  onTranscript: (text: string) => void;
  onListeningChange: (listening: boolean) => void;
}) {
  const ref = useRef<Recognition | null>(null);
  const [phase, setPhase] = useState<"idle" | "starting" | "listening" | "speaking" | "finishing">("idle");
  const listening = phase !== "idle";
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
      ref.current.onstart = null;
      ref.current.onaudiostart = null;
      ref.current.onspeechstart = null;
      ref.current.onspeechend = null;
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
    const active = (next: "listening" | "speaking") => {
      if (ref.current === recognition) setPhase(current => current === "finishing" ? current : next);
    };
    recognition.onstart = () => active("listening");
    recognition.onaudiostart = () => active("listening");
    recognition.onspeechstart = () => active("speaking");
    recognition.onspeechend = () => active("listening");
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
      setPhase("idle");
      setStatus(current => current || "Dictation stopped. You can review your words or speak again.");
      onListeningChange(false);
    };
    recognition.onerror = ({ error }) => {
      setStatus(error === "not-allowed" ? "Microphone permission was declined. You can still type your story." : "Dictation stopped. You can try again or keep typing.");
      finish();
    };
    recognition.onend = finish;
    try {
      setPhase("starting");
      onListeningChange(true);
      setStatus("");
      recognition.start();
    } catch {
      finish();
      setStatus("Microphone could not start. You can still type your story.");
    }
  }
  function stop() {
    if (!ref.current) return;
    setPhase("finishing");
    setStatus("Finishing dictation…");
    try { ref.current.stop(); } catch { ref.current?.abort(); }
  }
  return <div className="mt-2 flex flex-col items-start gap-2">
    {Speech ? <button type="button" onClick={listening ? stop : start} disabled={phase === "finishing"} aria-pressed={listening} className="inline-flex items-center gap-2 rounded-md border border-[#ed3832]/60 bg-[#ed3832]/10 px-4 py-3 text-base font-bold text-[#ffb0a8] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ffb0a8] disabled:opacity-60">{listening ? <Square size={16} /> : <Mic2 size={16} />}{phase === "finishing" ? "Finishing…" : listening ? "Stop dictation" : "Speak your story"}</button> : <p className="text-xs text-white/60">Browser dictation is unavailable. You can type or use your device keyboard’s microphone.</p>}
    {Speech && <p className="text-xs leading-relaxed text-white/60">Optional dictation uses your browser’s speech service, which may process audio online. This site saves only the text you submit. Review and edit it before sending.</p>}
    {listening && <div className="story-voice-panel">
      <div className={`story-voice-wave ${phase === "speaking" ? "story-voice-wave-speaking" : ""} ${phase === "starting" || phase === "finishing" ? "story-voice-wave-wait" : ""}`} aria-hidden="true">
        {Array.from({ length: 13 }, (_, i) => <span key={i} style={{ animationDelay: `${-i * .095}s`, height: `${[10,16,26,35,19,42,29,38,15,32,24,17,10][i]}px` }} />)}
      </div>
      <div className="min-w-0">
        <p role="status" className="text-base font-bold text-white">{phase === "starting" ? "Starting microphone…" : phase === "finishing" ? "Finishing your words…" : phase === "speaking" ? "Hearing you…" : "Listening — speak now"}</p>
        <p className="mt-1 text-sm leading-relaxed text-white/75">{phase === "starting" ? "Allow microphone access if asked." : phase === "finishing" ? "Please wait for the text to finish." : "Your words will appear below. Press Stop dictation when finished."}</p>
      </div>
    </div>}
    {!listening && status && <p role="status" className="text-sm text-[#ffb0a8]">{status === "Finishing dictation…" ? "Dictation stopped." : status}</p>}
  </div>;
}
