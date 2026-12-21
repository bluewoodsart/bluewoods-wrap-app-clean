import { useEffect, useRef, useState } from "react";
import { Mic2, Square } from "lucide-react";
import { splitSpeechResults } from "@/lib/genx-dictation-transcript.js";
import "./StoryDictation.css";

type RecognitionResult = { isFinal: boolean; [index: number]: { transcript: string } };
type Recognition = {
  lang: string; continuous: boolean; interimResults: boolean;
  onresult: ((event: { resultIndex: number; results: ArrayLike<RecognitionResult> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onstart: (() => void) | null; onaudiostart: (() => void) | null;
  onspeechstart: (() => void) | null; onspeechend: (() => void) | null;
  onend: (() => void) | null; start(): void; stop(): void; abort(): void;
};
type RecognitionConstructor = new () => Recognition;
type Phase = "idle" | "starting" | "listening" | "speaking" | "reconnecting" | "finishing";
function detach(r: Recognition) {
  r.onend=null; r.onresult=null; r.onerror=null; r.onstart=null; r.onaudiostart=null; r.onspeechstart=null; r.onspeechend=null;
}
function abortSafely(r: Recognition) { try { r.abort(); } catch { /* Already ended. */ } }

export default function StoryDictation({ onTranscript, onInterim, onListeningChange, limitReached=false }: {
  onTranscript: (text: string) => void;
  onInterim?: (text: string) => void;
  onListeningChange: (listening: boolean) => void;
  limitReached?: boolean;
}) {
  const [phase,setPhase]=useState<Phase>("idle");
  const [status,setStatus]=useState("");
  const ref=useRef<Recognition|null>(null);
  const desired=useRef(false);
  const pending=useRef("");
  const restartTimer=useRef<ReturnType<typeof setTimeout>|null>(null);
  const stopTimer=useRef<ReturnType<typeof setTimeout>|null>(null);
  const emptyRestarts=useRef(0);
  const callbacks=useRef({onTranscript,onInterim,onListeningChange});
  callbacks.current={onTranscript,onInterim,onListeningChange};
  const browser=typeof window==="undefined"?null:window as unknown as {SpeechRecognition?:RecognitionConstructor;webkitSpeechRecognition?:RecognitionConstructor};
  const Speech=browser?.SpeechRecognition??browser?.webkitSpeechRecognition;
  const listening=phase!=="idle";
  function clearTimer(which: typeof restartTimer) { if(which.current!==null){clearTimeout(which.current);which.current=null;} }
  function updateInterim(text:string){ pending.current=text; callbacks.current.onInterim?.(text); }
  function preservePending(){ const draft=pending.current;updateInterim("");if(draft) callbacks.current.onTranscript(draft); }
  function finish(message:string){
    desired.current=false;clearTimer(restartTimer);clearTimer(stopTimer);
    const active=ref.current;ref.current=null;
    if(active){detach(active);abortSafely(active);}
    preservePending();setPhase("idle");setStatus(message);callbacks.current.onListeningChange(false);
  }
  useEffect(()=>()=>{desired.current=false;clearTimer(restartTimer);clearTimer(stopTimer);const active=ref.current;ref.current=null;if(active){detach(active);abortSafely(active);}},[]);
  function startSession(){
    if(!Speech || !desired.current || ref.current)return;
    let r:Recognition;
    try { r=new Speech(); } catch { finish("The microphone could not start. Your text is still here. Try again or keep typing.");return; }
    ref.current=r;r.lang="en-US";r.continuous=true;r.interimResults=true;
    const finalized=new Set<number>();let heard=false;
    const active=(next:Phase)=>{if(ref.current===r && desired.current)setPhase(next)};
    function endSession(retry:boolean, message?:string){
      if(ref.current!==r)return;
      ref.current=null;detach(r);clearTimer(stopTimer);
      // Preserve provisional words if the browser ended without finalizing them.
      preservePending();
      if(!retry || !desired.current){abortSafely(r);finish(message||"Dictation stopped. Review your words or press Speak your story to continue.");return;}
      abortSafely(r);
      emptyRestarts.current=heard?0:emptyRestarts.current+1;
      if(emptyRestarts.current>=4){finish("The microphone stopped hearing speech. Your words are preserved. Press Speak your story to continue.");return;}
      setPhase("reconnecting");
      restartTimer.current=setTimeout(()=>{restartTimer.current=null;startSession();},650);
    }
    r.onstart=()=>active("listening");
    r.onaudiostart=()=>active("listening");
    r.onspeechstart=()=>active("speaking");
    r.onspeechend=()=>active("listening");
    r.onresult=event=>{
      if(ref.current!==r)return;
      const result=splitSpeechResults(event.results,finalized);
      if(result.final||result.interim){heard=true;emptyRestarts.current=0;}
      if(result.final)callbacks.current.onTranscript(result.final);
      updateInterim(result.interim);
    };
    r.onend=()=>endSession(true);
    r.onerror=({error})=>{
      if(ref.current!==r)return;
      if(error==="not-allowed"||error==="service-not-allowed"||error==="audio-capture"){
        endSession(false,error==="audio-capture"?"No microphone was available. Your text is preserved.":"Microphone access is unavailable or declined. Your text is preserved; you can still type.");
      }else if(error==="no-speech"||error==="network"||error==="aborted"){
        endSession(desired.current,desired.current?undefined:"Dictation stopped. Review your text.");
      }else{
        endSession(false,"Dictation was interrupted. Your words are preserved. Press Speak your story to continue.");
      }
    };
    try { r.start(); } catch { endSession(false,"The microphone could not restart. Your words are preserved; press Speak your story to try again."); }
  }
  function start(){
    if(!Speech || desired.current || ref.current || limitReached)return;
    desired.current=true;emptyRestarts.current=0;updateInterim("");setStatus("");setPhase("starting");
    callbacks.current.onListeningChange(true);startSession();
  }
  function stop(message="Dictation stopped. Review your words or press Speak your story to continue."){
    desired.current=false;clearTimer(restartTimer);setPhase("finishing");
    const active=ref.current;
    if(!active){finish(message);return;}
    active.onend=()=>finish(message);
    active.onerror=()=>finish(message);
    stopTimer.current=setTimeout(()=>finish(message),2200);
    try{active.stop()}catch{finish(message)}
  }
  useEffect(()=>{
    if(limitReached && desired.current)stop("Your introduction reached the 8,000-character preview limit. Review or shorten it before continuing.");
  },[limitReached]);
  return <div className="mt-2 flex flex-col items-start gap-2">
    {Speech ? <button type="button" onClick={()=>listening?stop():start()} disabled={phase==="finishing"||(!listening&&limitReached)} aria-pressed={listening} className="inline-flex items-center gap-2 rounded-md border border-[#ed3832]/60 bg-[#ed3832]/10 px-4 py-3 text-base font-bold text-[#ffb0a8] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ffb0a8] disabled:opacity-60">{listening?<Square size={16}/>:<Mic2 size={16}/>} {phase==="finishing"?"Finishing…":listening?"Stop dictation":"Speak your story"}</button>:<p className="text-xs text-white/60">Browser dictation is unavailable. You can type or use your device keyboard's microphone.</p>}
    {Speech&&<p className="text-xs leading-relaxed text-white/60">Optional dictation uses your browser’s speech service, which may process audio online. No audio recording is saved. Review and edit the text before sending.</p>}
    {listening&&<div className="story-voice-panel">
      <div className={`story-voice-wave ${phase==="speaking"?"story-voice-wave-speaking":""} ${["starting","finishing","reconnecting"].includes(phase)?"story-voice-wave-wait":""}`} aria-hidden="true">{Array.from({length:13},(_,i)=><span key={i} style={{animationDelay:`${-i*.095}s`,height:`${[10,16,26,35,19,42,29,38,15,32,24,17,10][i]}px`}}/>)}</div>
      <div className="min-w-0"><p role="status" className="text-base font-bold text-white">{phase==="starting"?"Starting microphone…":phase==="reconnecting"?"Reconnecting microphone…":phase==="finishing"?"Finishing your words…":phase==="speaking"?"Hearing you…":"Listening — speak now"}</p><p className="mt-1 text-sm leading-relaxed text-white/75">{phase==="starting"?"Allow microphone access if asked.":phase==="reconnecting"?"Pause until you see Listening again. Your words are preserved.":phase==="finishing"?"Please wait for the text to finish.":"Your words appear below as you speak. Press Stop dictation when finished."}</p></div>
    </div>}
    {!listening&&status&&<p role="status" className="text-sm text-[#ffb0a8]">{status}</p>}
  </div>;
}
