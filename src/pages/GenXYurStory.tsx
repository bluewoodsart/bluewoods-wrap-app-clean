import { FormEvent, useEffect, useState } from "react";
import { ArrowRight, Clapperboard, Headphones, Mic2, Play, Radio, Send, Trophy, Vote } from "lucide-react";
import StoryDictation from "@/components/StoryDictation";
import GenXZoneIntro from "@/components/GenXZoneIntro";
import GenXWinnerResults from "@/components/GenXWinnerResults";
import { joinSpeechText } from "@/lib/genx-dictation-transcript.js";

type Status = "idle" | "saving" | "success" | "error";
const promoVideo = import.meta.env.VITE_GENX_PROMO_VIDEO_URL as string | undefined;
const AGREEMENT_VERSION = "genx-intake-preview-v1-2026-12-21";
const STORY_LIMIT = 8000;
const DRAFT_KEY = "genx-owner-preview-story-draft-v1";
function restoreDraft() { try { return (sessionStorage.getItem(DRAFT_KEY) || "").slice(0, STORY_LIMIT); } catch { return ""; } }
const agreement = [
  [
    "Voluntary participation",
    "Submitting a story is voluntary. You retain ownership of your original material. Submission does not guarantee selection, publication, or participation in the show."
  ],
  [
    "No compensation",
    "You will not receive payment, royalties, or a share of advertising or sponsorship revenue arising from your story's publication or promotion, unless separately agreed to in writing."
  ],
  [
    "Review and publication",
    "You grant GenX YurStory permission to review your submission and contact you about it. Before publication, we will request a separate release for editing, publishing, promoting, and monetizing your recording or story. Nothing is published automatically."
  ],
  [
    "Rights and privacy",
    "Only submit material you have permission to share. Avoid private or sensitive information about other people unless you have their permission. Your name and email are used to process the submission and contact you about your story. This preview stores test submissions only."
  ],
  [
    "YouTube and messaging",
    "YouTube does not sponsor or administer GenX YurStory. Subscribing is optional and does not affect eligibility. SMS notifications are not enabled; any future texting will require a separate optional consent with message rates, frequency, STOP and HELP instructions. Mobile opt-in information will not be shared for third-party marketing."
  ],
  [
    "Eligibility",
    "The storyteller project is intended for Generation X (born 1965–1980). Eligibility for any contest will be determined separately under finalized rules. Do not use this preview to enter a contest."
  ]
];
const agreementHref = "?view=agreement";
function AgreementPage() {
  return <main className="min-h-screen bg-[#0a090d] text-[#f5efe5]"><article className="mx-auto max-w-3xl px-5 py-12 sm:px-8"><a href="?view=story#story" className="text-[#ff8a83] underline">Back to story submission</a><p className="mt-8 text-sm font-bold uppercase tracking-widest text-[#ff9f62]">Owner review • Draft</p><h1 className="mt-2 text-4xl font-black italic uppercase sm:text-5xl">Submission agreement &amp; privacy</h1><p className="mt-4 text-sm text-white/60">Version {AGREEMENT_VERSION}. Draft for review, not final contest rules or a publication release.</p>{agreement.map(([heading,body])=><section key={heading} className="mt-8"><h2 className="text-xl font-bold">{heading}</h2><p className="mt-2 leading-relaxed text-white/75">{body}</p></section>)}</article></main>;
}

export default function GenXYurStory() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [storyTitle, setStoryTitle] = useState("");
  const [story, setStory] = useState(restoreDraft);
  const [interimStory, setInterimStory] = useState("");
  const visibleStory = joinSpeechText(story, interimStory, STORY_LIMIT);
  const [storyDoorway, setStoryDoorway] = useState<"general" | "hero">("general");
  const [heroName, setHeroName] = useState("");
  const [permission, setPermission] = useState(false);
  const [dictating, setDictating] = useState(false);
  const [submitStatus, setSubmitStatus] = useState<Status>("idle");
  const [confirmation, setConfirmation] = useState<string>("");
  const [submitError, setSubmitError] = useState("");


  useEffect(() => { try { if (visibleStory) sessionStorage.setItem(DRAFT_KEY, visibleStory); else sessionStorage.removeItem(DRAFT_KEY); } catch { /* Storage can be disabled. */ } }, [visibleStory]);
  useEffect(() => { const previous = document.title; document.title = "GenX YurStory | Every Legend Has a Story"; return () => { document.title = previous; }; }, []);

  async function submitStory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitStatus === "saving") return;
    const issues: string[] = [];
    if (dictating) issues.push("Press Stop dictation and wait for your words to finish before submitting. Your text is still here.");
    if (!name.trim()) issues.push("Enter your name.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) || email.trim().length > 254) issues.push("Enter a valid email address.");
    if (!storyTitle.trim()) issues.push("Enter a short story headline.");
    if (storyDoorway === "hero" && !heroName.trim()) issues.push("Enter your hero's name.");
    if (visibleStory.trim().length < 40) issues.push("Tell us a little more: the story needs at least 40 characters.");
    if (!permission) issues.push("Check the submission agreement.");
    if (issues.length) {
      setSubmitError(issues.join(" "));
      setSubmitStatus("error");
      requestAnimationFrame(()=>document.getElementById("genx-submission-error")?.scrollIntoView({block:"nearest"}));
      return;
    }
    setSubmitStatus("saving");
    setSubmitError("");
    setConfirmation("");
    try {
      const response = await fetch("/api/send-video-instruction-notification", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "genx-preview-story", name: name.trim(), email: email.trim().toLowerCase(), title: storyTitle.trim(),
          story: visibleStory.trim(), story_doorway: storyDoorway, hero_name: storyDoorway === "hero" ? heroName.trim() : null, agreement_accepted: permission, agreement_version: AGREEMENT_VERSION })
      });
      const result = await response.json();
      if (!response.ok || !result.ok) {
        setSubmitError(typeof result.error === "string" ? result.error : "Your story was not confirmed as saved. Please try again.");
        setSubmitStatus("error");
        return;
      }
      setConfirmation(result.confirmation);
      setSubmitStatus("success");
      setName(""); setEmail(""); setStoryTitle(""); setStory(""); setInterimStory(""); setHeroName(""); setPermission(false);
      try { sessionStorage.removeItem(DRAFT_KEY); } catch { /* Storage can be disabled. */ }
    } catch {
      setSubmitError("Your story was not confirmed as saved. Please try again.");
      setSubmitStatus("error");
    }
  }

  const view = new URLSearchParams(window.location.search).get("view");
  if (view === "agreement") return <AgreementPage />;
  if (view === "winner-results") return <GenXWinnerResults mode="request" />;
  if (view === "confirm-winner-results") return <GenXWinnerResults mode="confirm" />;

  return (
    <main className="min-h-screen bg-[#0a090d] text-[#f5efe5] selection:bg-[#ed3c35] selection:text-white">
      <div className="pointer-events-none fixed inset-0 opacity-[0.10]" style={{ backgroundImage: "repeating-linear-gradient(0deg, transparent 0px, transparent 3px, #fff 4px, transparent 5px)" }} />
      <div className="relative">
        <div className="bg-[#382015] px-5 py-3 text-center text-sm font-semibold text-[#ffcd9f]">Owner preview · Test submissions only · Nothing will be published.</div>
        <header className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-5 py-6 sm:px-8">
          <a href="#top" className="font-black italic tracking-[-0.07em] text-3xl sm:text-4xl" aria-label="GenX YurStory home">GEN<span className="text-[#ed3832]">X</span><span className="ml-2 text-base tracking-[-0.06em] sm:text-xl">YURSTORY</span></a>
          <nav className="flex items-center gap-3 text-xs font-bold uppercase tracking-wider sm:gap-6 sm:text-sm" aria-label="Page navigation">
            <a href="#series" className="hover:text-[#ff625b]">The shows</a>
            <a href="#story" className="hover:text-[#ff625b]">Tell your story</a>
            <a href="#vote" className="hover:text-[#ff625b]">Weekly vote</a>
          </nav>
        </header>

        <section id="top" className="relative overflow-hidden border-y border-white/10">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_15%_15%,rgba(237,56,50,.23),transparent_35%),radial-gradient(circle_at_85%_80%,rgba(120,50,190,.18),transparent_36%)]" />
          <div className="relative mx-auto grid max-w-7xl gap-10 px-5 py-12 sm:px-8 lg:grid-cols-[1.13fr_1fr] lg:items-center lg:gap-16 lg:py-20">
            <div>
              <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-[#ed3832]/40 bg-[#ed3832]/10 px-4 py-2 text-xs font-extrabold uppercase tracking-[.22em] text-[#ff8a83]"><Radio size={15} /> The podcast • Your stories</div>
              <h1 className="max-w-2xl text-[clamp(3.5rem,8vw,7rem)] font-black italic uppercase leading-[.86] tracking-[-.085em]">
                WE WANT<br /><span className="text-[#ed3832]">YOUR</span><br />STORY.
              </h1>
              <p className="mt-7 max-w-xl text-lg leading-relaxed text-white/75 sm:text-xl">The wild ones. The hard ones. The hilarious ones. The lessons we learned the long way. Gen X has stories the next generation needs to hear.</p>
              <p className="mt-4 max-w-lg text-lg font-black italic text-[#ff9f62]">We lived it. We survived it. Now let's pass it on.</p>
              <div className="mt-8 flex flex-wrap gap-3">
                <a href="#story" className="inline-flex items-center gap-2 rounded-md bg-[#ed3832] px-7 py-4 text-sm font-black uppercase tracking-wide text-white transition hover:bg-[#ff564f]">Submit your story <ArrowRight size={18}/></a>
                <a href="#vote" className="inline-flex items-center gap-2 rounded-md border border-white/30 px-6 py-4 text-sm font-black uppercase tracking-wide hover:bg-white/10">How voting works <Vote size={18}/></a>
                <a href="#hero-stories" className="inline-flex items-center gap-2 rounded-md border border-[#f6bc7a]/55 px-6 py-4 text-sm font-black uppercase tracking-wide text-[#ffcf9c] hover:bg-[#f6bc7a]/10">Who’s your hero? <ArrowRight size={18}/></a>
              </div>
            </div>
            <div className="relative">
              <div className="absolute -inset-3 rotate-2 rounded-xl border border-[#f59e52]/25" />
              <div className="relative aspect-video overflow-hidden rounded-xl border border-white/20 bg-[#17131a] shadow-2xl shadow-black/70">
                {promoVideo ? (
                  <video className="h-full w-full object-cover" controls playsInline preload="metadata" src={promoVideo} aria-label="GenX YurStory podcast trailer" />
                ) : (
                  <div className="flex h-full flex-col items-center justify-center gap-4 bg-[radial-gradient(circle_at_50%_50%,#54212e_0%,#19121a_47%,#09080d_100%)] p-7 text-center">
                    <div className="flex h-20 w-20 items-center justify-center rounded-full border-2 border-[#ff8d65] bg-[#ed3832]/20"><Play size={32} fill="currentColor" /></div>
                    <div className="text-3xl font-black italic tracking-tighter">GEN<span className="text-[#ed3832]">X</span> YURSTORY</div>
                    <p className="text-sm uppercase tracking-[.22em] text-white/60">Show trailer coming soon</p>
                  </div>
                )}
              </div>
              <div className="mt-4 flex items-center justify-between gap-3 text-xs font-extrabold uppercase tracking-[.15em] text-white/50"><span>Music • Movies • Memories</span><span>Unfiltered Gen X</span></div>
            </div>
          </div>
        </section>

        <div className="border-b border-white/10 bg-[#161116] py-4 text-center text-xs font-black uppercase tracking-[.22em] text-[#ffb26e] sm:text-sm">No perfect stories. No polished scripts. Just real life.</div>

        <section id="series" className="relative border-b border-white/10 bg-[#100e14] px-5 py-16 sm:px-8 lg:py-20">
          <div className="mx-auto max-w-7xl">
            <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
              <div>
                <p className="mb-3 text-xs font-black uppercase tracking-[.25em] text-[#ff8b71]">The GenX YurStory network</p>
                <h2 className="text-4xl font-black uppercase italic tracking-tight sm:text-5xl">EXPLORE THE <span className="text-[#f0443b]">SHOWS.</span></h2>
                <p className="mt-3 max-w-2xl text-base text-white/65">One generation. An entire universe of stories. Each series gets its own look, its own questions, and a place to collect your memories.</p>
              </div>
              <a href="#story" className="inline-flex shrink-0 items-center gap-2 self-start border-b border-[#f0443b] pb-2 text-sm font-black uppercase tracking-wide text-white hover:text-[#ff8b71]">Be part of a show <ArrowRight size={16}/></a>
            </div>

            <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
              <article className="group overflow-hidden rounded-xl border border-white/20 bg-black shadow-2xl shadow-black/50">
                <GenXZoneIntro />
                <div className="p-6">
                  <p className="mb-2 text-xs font-bold uppercase tracking-[.2em] text-[#f8a28a]">The strange side of our generation</p>
                  <h3 className="text-2xl font-black tracking-tight">THE GENX ZONE</h3>
                  <p className="mt-3 min-h-24 text-sm leading-6 text-white/65">A retro science-fiction-inspired anthology of the strange, funny, eerie, and hard-to-believe moments Gen X lived through. What happened to our generation—and what do those stories mean today?</p>
                  <a href="#story" className="mt-5 inline-flex items-center gap-2 text-sm font-black uppercase tracking-wide text-[#ff867c] hover:text-white">Tell us your GenX Zone story <ArrowRight size={16}/></a>
                </div>
              </article>

              <article className="overflow-hidden rounded-xl border border-white/10 bg-[#1c1722]">
                <div className="flex aspect-video flex-col items-center justify-center overflow-hidden bg-[radial-gradient(circle_at_35%_25%,#824226_0%,#31202d_45%,#131017_100%)] px-7 text-center">
                  <Headphones size={43} className="mb-4 text-[#f5a56b]"/>
                  <span className="text-2xl font-black italic tracking-tight sm:text-3xl">SOUNDTRACK<br/><span className="text-[#f5a56b]">OF OUR LIVES</span></span>
                  <span className="mt-3 text-[10px] font-black uppercase tracking-[.25em] text-white/55">Future series concept</span>
                </div>
                <div className="p-6">
                  <p className="mb-2 text-xs font-bold uppercase tracking-[.2em] text-[#f8a28a]">Music and memories</p>
                  <h3 className="text-2xl font-black tracking-tight">THE SONGS WE CARRIED</h3>
                  <p className="mt-3 text-sm leading-6 text-white/65">Records, mixtapes, radio and concerts—and the moments that made a song impossible to forget.</p>
                  <a href="#story" className="mt-5 inline-flex items-center gap-2 text-sm font-black uppercase tracking-wide text-[#ff867c] hover:text-white">Share a memory <ArrowRight size={16}/></a>
                </div>
              </article>

              <article className="overflow-hidden rounded-xl border border-white/10 bg-[#1c1722]">
                <div className="flex aspect-video flex-col items-center justify-center overflow-hidden bg-[radial-gradient(circle_at_60%_20%,#63304b_0%,#29213b_44%,#0e101b_100%)] px-7 text-center">
                  <Clapperboard size={43} className="mb-4 text-[#ed9ec2]"/>
                  <span className="text-2xl font-black italic tracking-tight sm:text-3xl">MORE STORIES.<br/><span className="text-[#ed9ec2]">MORE WORLDS.</span></span>
                  <span className="mt-3 text-[10px] font-black uppercase tracking-[.25em] text-white/55">Additional placards coming</span>
                </div>
                <div className="p-6">
                  <p className="mb-2 text-xs font-bold uppercase tracking-[.2em] text-[#ed9ec2]">More series to come</p>
                  <h3 className="text-2xl font-black tracking-tight">WHAT'S YOUR STORY?</h3>
                  <p className="mt-3 text-sm leading-6 text-white/65">We'll add new series cards as the show grows. Your submissions can help shape what comes next.</p>
                  <a href="#story" className="mt-5 inline-flex items-center gap-2 text-sm font-black uppercase tracking-wide text-[#ff867c] hover:text-white">Suggest a story <ArrowRight size={16}/></a>
                </div>
              </article>
            </div>
            <article id="hero-stories" className="mt-6 grid overflow-hidden rounded-xl border border-[#d99556]/40 bg-[#211618] shadow-xl lg:grid-cols-[.85fr_1.15fr]">
              <div className="relative flex min-h-[230px] flex-col items-start justify-center overflow-hidden bg-[radial-gradient(ellipse_at_20%_0%,#a54e27_0%,#3e2426_41%,#14131a_85%)] px-7 py-8 sm:px-10">
                <div aria-hidden="true" className="pointer-events-none absolute right-5 top-0 h-full w-1/2 opacity-25" style={{background:"repeating-linear-gradient(125deg, transparent 0px, transparent 18px, #f5b86b 19px, transparent 20px, transparent 33px)"}} />
                <p className="relative text-xs font-bold uppercase tracking-[.22em] text-[#ffce93]">Hero stories</p>
                <h3 className="relative mt-3 text-5xl font-black italic uppercase leading-[.88] tracking-[-.065em] sm:text-6xl">WHO'S YOUR<br/><span className="text-[#ffc179]">HERO?</span></h3>
              </div>
              <div className="flex flex-col justify-center p-7 sm:p-10">
                <h4 className="text-2xl font-black tracking-tight text-[#fff1dc]">Somebody helped shape who you became.</h4>
                <p className="mt-3 max-w-xl text-base leading-relaxed text-white/75">Maybe it was a musician, an athlete, an artist, a teacher, a parent or a friend. Tell us who inspired you, the moment you remember, and what their influence meant in your life.</p>
                <p className="mt-3 max-w-xl text-sm leading-relaxed text-white/60">For exceptional stories, we may explore connecting you with your hero. Any meeting would depend on mutual interest and permission.</p>
                <a href="#story" onClick={()=>setStoryDoorway("hero")} className="mt-6 inline-flex w-fit items-center gap-2 rounded-md bg-[#ffc179] px-5 py-3 text-sm font-black uppercase tracking-wide text-[#241518] hover:bg-[#ffdaab]">Tell my hero story <ArrowRight size={17}/></a>
              </div>
            </article>
            <p className="mt-5 text-xs text-white/40">The GenX Zone and additional series are developing concepts. No episodes or audience voting are being represented as live.</p>
          </div>
        </section>

        <section id="story" className="mx-auto grid max-w-7xl gap-10 px-5 py-16 sm:px-8 lg:grid-cols-[.75fr_1.25fr] lg:gap-20 lg:py-24">
          <div>
            <p className="mb-4 text-sm font-black uppercase tracking-[.25em] text-[#ff8a83]">01 / Your moment</p>
            <h2 className="text-5xl font-black italic uppercase leading-none tracking-tight sm:text-6xl">EVERY LEGEND<br />HAS A STORY.</h2>
            <p className="mt-6 max-w-sm text-lg text-white/65">Tell us what happened and what you learned. We'll review submissions and reach out about possible podcast features.</p>
            <div className="mt-9 space-y-5 text-sm font-semibold text-white/70">
              <p className="flex items-center gap-3"><Mic2 className="text-[#ed3832]" /> Real people. Real experiences.</p>
              <p className="flex items-center gap-3"><Clapperboard className="text-[#ed3832]" /> Your memories of life, music, movies and more.</p>
              <p className="flex items-center gap-3"><Headphones className="text-[#ed3832]" /> Stories worth passing on.</p>
            </div>
          </div>
          <div className="rounded-xl border border-white/15 bg-[#19151a] p-6 shadow-xl sm:p-9">
            <h3 className="text-2xl font-black uppercase italic">{storyDoorway === "hero" ? "Tell my hero story" : "Tell my Gen X story"}</h3>
            <p className="mt-2 text-sm text-white/55">Born between 1965 and 1980? Type or dictate a short introduction. No account required. Use test information in this preview; video submissions will follow.</p>
            {submitStatus === "success" ? <div role="status" className="mt-7 rounded-md border border-emerald-600/50 bg-emerald-900/20 p-5 text-emerald-200"><strong className="block text-base">Test story received!</strong><p className="mt-1">Your story and agreement acceptance were saved successfully.</p><p className="mt-2">{confirmation === "accepted" ? "A confirmation email was accepted by our email service. Check your inbox and spam folder." : confirmation === "restricted" ? "Email is limited to approved owner test addresses in this preview." : "The confirmation email could not be sent. Your story is saved; please do not submit it again just to get an email."}</p></div> : null}
            <form noValidate onSubmit={submitStory} className="mt-7 grid gap-5"><fieldset disabled={submitStatus === "saving"} className="grid min-w-0 gap-5"><fieldset className="min-w-0"><legend className="mb-2 text-sm font-bold">Story type</legend><div className="flex flex-wrap gap-3"><label className="flex items-center gap-2 rounded-md border border-white/20 px-3 py-2 text-sm"><input type="radio" name="story-doorway" checked={storyDoorway === "general"} onChange={()=>setStoryDoorway("general")} className="accent-[#ed3832]" /> My Gen X story</label><label className="flex items-center gap-2 rounded-md border border-[#ffc179]/40 px-3 py-2 text-sm"><input type="radio" name="story-doorway" checked={storyDoorway === "hero"} onChange={()=>setStoryDoorway("hero")} className="accent-[#ffc179]" /> My hero story</label></div></fieldset>
              <div className="grid gap-5 sm:grid-cols-2">
                <label className="text-sm font-bold">Your name<input required maxLength={100} value={name} onChange={e=>setName(e.target.value)} placeholder="What should we call you?" className="mt-2 w-full rounded-md border border-white/20 bg-[#0d0b10] p-3 text-white outline-none focus:border-[#ed3832]" /></label>
                <label className="text-sm font-bold">Email address<input required type="email" maxLength={254} value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@example.com" className="mt-2 w-full rounded-md border border-white/20 bg-[#0d0b10] p-3 text-white outline-none focus:border-[#ed3832]" /></label>
              </div>
              {storyDoorway === "hero" && <div className="rounded-lg border border-[#ffc179]/30 bg-[#2a1e1e] p-4"><label className="text-sm font-bold text-[#ffd9ac]">Who's your hero?<input required maxLength={140} value={heroName} onChange={e=>setHeroName(e.target.value)} placeholder="Their name or how you knew them" className="mt-2 w-full rounded-md border border-white/20 bg-[#0d0b10] p-3 text-white outline-none focus:border-[#ffc179]" /></label><p className="mt-2 text-xs text-white/65">What did they do that inspired you? How did they influence your life? Share your memory, not private contact information.</p></div>}
              <label className="text-sm font-bold">Your story's headline<input required maxLength={140} value={storyTitle} onChange={e=>setStoryTitle(e.target.value)} placeholder="The summer that changed everything..." className="mt-2 w-full rounded-md border border-white/20 bg-[#0d0b10] p-3 text-white outline-none focus:border-[#ed3832]" /></label>
              <div><label className="text-sm font-bold" htmlFor="genx-story-text">Tell us what happened</label><StoryDictation onTranscript={text=>setStory(current=>joinSpeechText(current,text,STORY_LIMIT))} onInterim={setInterimStory} onListeningChange={setDictating} limitReached={visibleStory.length >= STORY_LIMIT} /><textarea id="genx-story-text" required minLength={40} maxLength={8000} rows={8} value={visibleStory} readOnly={dictating} onChange={e=>setStory(e.target.value)} placeholder={storyDoorway === "hero" ? "Who inspired you? Tell us the moment and how it changed your life..." : "Set the scene, tell us the moment, and what you learned..."} className="mt-2 w-full resize-y rounded-md border border-white/20 bg-[#0d0b10] p-3 text-white outline-none focus:border-[#ed3832]" /><span className="mt-1 block text-right text-xs font-normal text-white/45">{visibleStory.length} / 8000 characters (minimum 40)</span>{visibleStory.length >= STORY_LIMIT && <p role="status" className="mt-2 text-sm font-bold text-[#ffb0a8]">You've reached the 8,000-character introduction limit. Shorten this draft or include the remaining details during the follow-up.</p>}{dictating && <p className="mt-1 text-sm text-white/70">Words appear as you speak. Stop dictation to edit them.</p>}<div className="mt-2 flex flex-wrap items-center justify-between gap-2"><p className="text-xs text-white/55">Draft text remains in this browser tab, when supported, until you submit or clear it.</p>{visibleStory && !dictating && <button type="button" onClick={()=>{if(window.confirm("Clear your unsent story draft?")){setStory("");setInterimStory("");}}} className="text-xs font-bold text-[#ffb0a8] underline">Clear draft</button>}</div></div>
              <div className="rounded-lg border border-white/20 bg-[#100e14] p-4"><h4 className="font-bold text-white">Before you submit</h4><p className="mt-2 text-sm leading-relaxed text-white/75">Participation is voluntary. You retain ownership. No payment, royalties or advertising revenue share is owed unless separately agreed in writing. We'll seek separate permission before publication.</p><a href={agreementHref} target="_blank" rel="noopener noreferrer" className="mt-3 inline-block text-sm font-bold text-[#ff8a83] underline">Read the full submission agreement &amp; privacy notice (opens in a new tab)</a><label className="mt-4 flex items-start gap-3 text-sm text-white/90"><input type="checkbox" checked={permission} onChange={e=>setPermission(e.target.checked)} required className="mt-1 accent-[#ed3832]" /><span>I have read and agree to the submission agreement, including the no-compensation provision, and consent to contact about my story.</span></label></div>
              
              {submitStatus === "error" && <div id="genx-submission-error" role="alert" className="rounded-lg border border-[#ff8a83]/50 bg-red-950/30 p-4 text-sm font-semibold leading-relaxed text-red-200">{submitError}</div>}
              <button disabled={submitStatus === "saving"} type="submit" className="inline-flex items-center justify-center gap-2 rounded-md bg-[#ed3832] px-6 py-4 font-black uppercase tracking-wide text-white transition enabled:hover:bg-[#ff554f] disabled:cursor-not-allowed disabled:opacity-50">{submitStatus === "saving" ? "Saving your story…" : "Submit test story"}<Send size={18}/></button>
              <p className="text-xs text-white/60">An on-screen receipt appears after saving. Confirmation emails are limited to approved owner test addresses. No SMS is sent.</p>
            </fieldset></form>
          </div>
        </section>

        <section id="vote" className="border-y border-white/10 bg-[#21151b]">
          <div className="mx-auto grid max-w-7xl gap-9 px-5 py-16 sm:px-8 lg:grid-cols-[1fr_1fr] lg:items-center lg:py-20">
            <div><p className="mb-3 text-sm font-black uppercase tracking-[.25em] text-[#ff8a83]">02 / The community decides</p><h2 className="text-5xl font-black uppercase italic leading-none tracking-tight sm:text-6xl">WHO WINS<br /><span className="text-[#ed3832]">THIS WEEK?</span></h2><p className="mt-5 max-w-lg text-lg text-white/70">Each week, we'll share a shortlist of approved stories. The community votes for the one they most want to hear on the show.</p></div>
            <div className="rounded-xl border border-[#f08e6e]/30 bg-[#110e13] p-9 text-center"><Trophy className="mx-auto mb-5 text-[#ff9a54]" size={48}/><h3 className="text-3xl font-black uppercase italic">First vote coming soon</h3><p className="mx-auto mt-3 max-w-sm text-white/60">Voting registration is not part of this test. The first vote is planned for the official show launch.</p></div>
          </div>
        </section>

        <section id="submission-terms" className="mx-auto max-w-4xl px-5 py-12 text-center"><a href={agreementHref} className="font-bold text-[#ff8a83] underline">Read the submission agreement and privacy notice</a></section><footer className="border-t border-white/10 px-5 py-8 text-center text-xs uppercase tracking-widest text-white/40">© {new Date().getFullYear()} GenX YurStory · Built on the Blue Woods Brands platform</footer>
      </div>
    </main>
  );
}
