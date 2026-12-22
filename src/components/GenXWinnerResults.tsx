import { useState } from "react";
import { ArrowRight, CheckCircle2, Mail, Trophy } from "lucide-react";

type Mode = "request" | "confirm";
type State = "idle" | "saving" | "pending" | "confirmed" | "unsubscribed" | "error";
export default function GenXWinnerResults({mode}:{mode:Mode}) {
  const [state,setState]=useState<State>("idle");
  const [error,setError]=useState("");
  const [token]=useState(()=>window.location.hash.slice(1));
  const valid = mode==="request" ? /^[0-9a-f-]{36}\.\d{10,13}\.[0-9a-f]{64}$/i.test(token) : /^[0-9a-f]{64}$/.test(token);
  async function submit(action:"request"|"confirm"|"unsubscribe"){
    if(!valid || state==="saving") return;
    setState("saving");setError("");
    try{
      const r=await fetch("/api/send-video-instruction-notification",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({mode:"genx-preview-results",action,token})});
      const data=await r.json();
      if(!r.ok) throw Error(typeof data.error==="string"?data.error:"Please try again.");
      if(data.status==="pending") setState("pending");
      else if(data.status==="confirmed"||data.status==="already") setState("confirmed");
      else if(data.status==="unsubscribed") setState("unsubscribed");
      else throw Error("Your request could not be confirmed.");
    }catch(e){setError(e instanceof Error?e.message:"Please try again.");setState("error")}
  }
  return <main className="min-h-screen bg-[#0a090d] px-5 py-10 text-[#f5efe5] sm:px-8 sm:py-16">
    <div className="mx-auto max-w-2xl">
      <a href="/genx-yurstory" className="font-black italic tracking-[-0.07em] text-3xl" aria-label="GenX YurStory home">GEN<span className="text-[#ed3832]">X</span><span className="ml-2 text-base">YURSTORY</span></a>
      <div className="mt-7 rounded-xl border border-white/15 bg-[#161219] p-6 shadow-2xl sm:p-10">
        <div className="mb-5 inline-flex rounded-xl bg-[#ed3832]/10 p-3 text-[#ff8a83]">{state==="confirmed"||state==="unsubscribed"?<CheckCircle2 size={28}/>:state==="pending"?<Mail size={28}/>:<Trophy size={28}/>}</div>
        {state==="confirmed" ? <div role="status"><h1 className="text-3xl font-black uppercase italic sm:text-4xl">Thank you. You're on the list!</h1><p className="mt-4 text-lg leading-relaxed text-white/80">You've confirmed your preference for winning story results. Your GenX YurStory test subscription is saved.</p><p className="mt-3 text-sm text-white/60">This is the owner preview. No actual winner or marketing emails will be sent yet.</p>{mode==="confirm"&&<button type="button" className="mt-6 text-sm text-[#ffb0a8] underline" onClick={()=>submit("unsubscribe")}>Unsubscribe from winning story results</button>}</div>
        : state==="unsubscribed" ? <div role="status"><h1 className="text-3xl font-black uppercase italic">You're unsubscribed.</h1><p className="mt-4 text-lg text-white/80">Your preference is saved. You won't receive winner results emails.</p></div>
        : state==="pending" ? <div role="status"><h1 className="text-3xl font-black uppercase italic sm:text-4xl">One last step. Check your email.</h1><p className="mt-4 text-lg leading-relaxed text-white/80">Open the separate GenX YurStory confirmation email and follow its link. You aren't subscribed until you confirm.</p><p className="mt-3 text-sm text-white/60">If you don't see it, check spam or promotions. The link is valid for 48 hours.</p></div>
        : <><h1 className="text-3xl font-black uppercase italic sm:text-4xl">{mode==="request"?"Want the winning story results?":"Confirm your subscription."}</h1>
          <p className="mt-4 text-lg leading-relaxed text-white/80">Yes, I would like to receive GenX YurStory winning-story results by email. I can unsubscribe at any time.</p>
          <p className="mt-4 leading-relaxed text-white/65">This is optional and does not affect your story submission, eligibility, or voting. {mode==="request"?"We'll send a separate confirmation email to verify your choice.":"Confirm below to complete your test subscription."}</p>
          {!valid?<p role="alert" className="mt-6 text-[#ffb0a8]">This link is invalid. Open the link from your most recent GenX email.</p>:<button type="button" disabled={state==="saving"} className="mt-7 flex w-full items-center justify-center gap-2 rounded-lg bg-[#ed3832] px-5 py-4 text-base font-black text-white hover:bg-[#ff554f] disabled:opacity-50 sm:w-auto" onClick={()=>submit(mode)}>{state==="saving"?"Please wait…":mode==="request"?"Yes, send me the results":"Confirm my subscription"}<ArrowRight size={19}/></button>}
          {error&&<p role="alert" className="mt-4 text-[#ffb0a8]">{error}</p>}</>}
        <a href="/genx-yurstory" className="mt-8 inline-block text-sm font-bold text-[#ffb0a8] underline">Return to GenX YurStory</a>
      </div>
    </div>
  </main>;
}
