import { FormEvent, useState } from "react";
import { ArrowRight, Clapperboard, Headphones, Mail, Mic2, Play, Radio, Send, Trophy, Vote } from "lucide-react";
import { supabase } from "@/lib/supabase";

type Status = "idle" | "saving" | "success" | "error";
const promoVideo = import.meta.env.VITE_GENX_PROMO_VIDEO_URL as string | undefined;

export default function GenXYurStory() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [storyTitle, setStoryTitle] = useState("");
  const [story, setStory] = useState("");
  const [permission, setPermission] = useState(false);
  const [newsletter, setNewsletter] = useState(false);
  const [submitStatus, setSubmitStatus] = useState<Status>("idle");
  const [submitError, setSubmitError] = useState("");
  const [fanEmail, setFanEmail] = useState("");
  const [fanStatus, setFanStatus] = useState<Status>("idle");
  const [fanError, setFanError] = useState("");

  async function submitStory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!permission || !name.trim() || !email.trim() || !storyTitle.trim() || story.trim().length < 40) return;
    setSubmitStatus("saving");
    setSubmitError("");
    const { error } = await supabase.from("genx_story_submissions").insert({
      name: name.trim(), email: email.trim(), title: storyTitle.trim(),
      story: story.trim(), allow_contact: true, subscribe_newsletter: newsletter,
      status: "pending"
    });
    if (error) {
      setSubmitError("Your story was not saved. Please try again later.");
      setSubmitStatus("error");
    } else {
      setSubmitStatus("success");
      setName(""); setEmail(""); setStoryTitle(""); setStory(""); setPermission(false);
    }
  }

  async function joinList(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!fanEmail.trim()) return;
    setFanStatus("saving");
    setFanError("");
    const { error } = await supabase.from("genx_email_subscribers").insert({ email: fanEmail.trim(), source: "genx-yurstory-landing" });
    if (error) {
      setFanError("Signup could not be saved. Please try again later.");
      setFanStatus("error");
    } else {
      setFanStatus("success");
      setFanEmail("");
    }
  }

  return (
    <main className="min-h-screen bg-[#0a090d] text-[#f5efe5] selection:bg-[#ed3c35] selection:text-white">
      <div className="pointer-events-none fixed inset-0 opacity-[0.10]" style={{ backgroundImage: "repeating-linear-gradient(0deg, transparent 0px, transparent 3px, #fff 4px, transparent 5px)" }} />
      <div className="relative">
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
                <div className="relative aspect-video overflow-hidden bg-black">
                  <img src="/genx-zone-title-card.svg" alt="The GenX Zone — Where is Generation X? Classic black-and-white science-fiction starfield title card." className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]" loading="lazy" />
                  <span className="absolute bottom-3 left-3 rounded border border-white/40 bg-black/80 px-2 py-1 text-[10px] font-black uppercase tracking-[.16em] text-white">Series concept 01</span>
                </div>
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
            <h3 className="text-2xl font-black uppercase italic">Tell my Gen X story</h3>
            <p className="mt-2 text-sm text-white/55">Start with a short introduction. Gen X storytellers were born between 1965 and 1980. Video submission and email verification are planned for the next stage. Nothing goes public automatically.</p>
            {submitStatus === "success" ? <div role="status" className="mt-7 rounded-md border border-emerald-600/50 bg-emerald-900/20 p-5 text-emerald-200">Story received. If selected, we'll contact you by email.</div> : null}
            <form onSubmit={submitStory} className="mt-7 grid gap-5">
              <div className="grid gap-5 sm:grid-cols-2">
                <label className="text-sm font-bold">Your name<input required maxLength={100} value={name} onChange={e=>setName(e.target.value)} placeholder="What should we call you?" className="mt-2 w-full rounded-md border border-white/20 bg-[#0d0b10] p-3 text-white outline-none focus:border-[#ed3832]" /></label>
                <label className="text-sm font-bold">Email address<input required type="email" maxLength={254} value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@example.com" className="mt-2 w-full rounded-md border border-white/20 bg-[#0d0b10] p-3 text-white outline-none focus:border-[#ed3832]" /></label>
              </div>
              <label className="text-sm font-bold">Your story's headline<input required maxLength={140} value={storyTitle} onChange={e=>setStoryTitle(e.target.value)} placeholder="The summer that changed everything..." className="mt-2 w-full rounded-md border border-white/20 bg-[#0d0b10] p-3 text-white outline-none focus:border-[#ed3832]" /></label>
              <label className="text-sm font-bold">Tell us what happened<textarea required minLength={40} maxLength={8000} rows={6} value={story} onChange={e=>setStory(e.target.value)} placeholder="Set the scene, tell us the moment, and what you learned..." className="mt-2 w-full resize-y rounded-md border border-white/20 bg-[#0d0b10] p-3 text-white outline-none focus:border-[#ed3832]" /><span className="mt-1 block text-right text-xs font-normal text-white/45">{story.length} / 8000 characters (minimum 40)</span></label>
              <label className="flex items-start gap-3 text-sm text-white/70"><input type="checkbox" checked={permission} onChange={e=>setPermission(e.target.checked)} required className="mt-1 accent-[#ed3832]" /><span>I agree to be contacted about my submission. I understand my story may be reviewed by the show team, and will not be published without separate approval.</span></label>
              <label className="flex items-start gap-3 text-sm text-white/70"><input type="checkbox" checked={newsletter} onChange={e=>setNewsletter(e.target.checked)} className="mt-1 accent-[#ed3832]" /><span>Email me episode updates, featured stories and voting announcements. I can unsubscribe.</span></label>
              {submitStatus === "error" && <p role="alert" className="text-sm text-red-300">{submitError}</p>}
              <button disabled={submitStatus === "saving" || !permission} type="submit" className="inline-flex items-center justify-center gap-2 rounded-md bg-[#ed3832] px-6 py-4 font-black uppercase tracking-wide text-white transition enabled:hover:bg-[#ff554f] disabled:cursor-not-allowed disabled:opacity-50">{submitStatus === "saving" ? "Sending..." : "Send my story introduction"}<Send size={18}/></button>
              <p className="text-xs text-white/40">Do not include sensitive information about other people without their permission.</p>
            </form>
          </div>
        </section>

        <section id="vote" className="border-y border-white/10 bg-[#21151b]">
          <div className="mx-auto grid max-w-7xl gap-9 px-5 py-16 sm:px-8 lg:grid-cols-[1fr_1fr] lg:items-center lg:py-20">
            <div><p className="mb-3 text-sm font-black uppercase tracking-[.25em] text-[#ff8a83]">02 / The community decides</p><h2 className="text-5xl font-black uppercase italic leading-none tracking-tight sm:text-6xl">WHO WINS<br /><span className="text-[#ed3832]">THIS WEEK?</span></h2><p className="mt-5 max-w-lg text-lg text-white/70">Each week, we'll share a shortlist of approved stories. The community votes for the one they most want to hear on the show.</p></div>
            <div className="rounded-xl border border-[#f08e6e]/30 bg-[#110e13] p-9 text-center"><Trophy className="mx-auto mb-5 text-[#ff9a54]" size={48}/><h3 className="text-3xl font-black uppercase italic">First vote coming soon</h3><p className="mx-auto mt-3 max-w-sm text-white/60">We haven't opened voting yet. Join the email list below to know when the first stories are ready.</p><a href="#join" className="mt-6 inline-flex items-center gap-2 border-b border-[#ff8a83] pb-1 font-black uppercase text-[#ff8a83]">Register to vote <ArrowRight size={17}/></a></div>
          </div>
        </section>

        <section id="join" className="mx-auto max-w-4xl px-5 py-20 text-center sm:px-8">
          <Mail className="mx-auto mb-5 text-[#ed3832]" size={36}/><h2 className="text-4xl font-black uppercase italic tracking-tight sm:text-5xl">DON'T MISS A STORY.</h2><p className="mx-auto mt-4 max-w-xl text-white/65">Get the new episodes, weekly finalists and voting announcements. No noise, just Gen X stories worth hearing.</p>
          <form onSubmit={joinList} className="mx-auto mt-8 flex max-w-xl flex-col gap-3 sm:flex-row">
            <label htmlFor="genx-email" className="sr-only">Email address</label><input id="genx-email" required type="email" maxLength={254} value={fanEmail} onChange={e=>setFanEmail(e.target.value)} placeholder="Your email address" className="min-w-0 flex-1 rounded-md border border-white/25 bg-[#211b22] p-4 text-white outline-none focus:border-[#ed3832]"/><button disabled={fanStatus === "saving"} className="rounded-md bg-[#ed3832] px-8 py-4 font-black uppercase text-white hover:bg-[#ff554f] disabled:opacity-50">{fanStatus==="saving" ? "Joining..." : "Register to vote"}</button>
          </form>
          {fanStatus==="success" && <p role="status" className="mt-4 text-emerald-300">You're on the list.</p>}
          {fanStatus==="error" && <p role="alert" className="mt-4 text-red-300">{fanError}</p>}
          <p className="mt-4 text-xs text-white/40">By joining, you agree to receive GenX YurStory updates. Unsubscribe anytime.</p>
        </section>
        <section id="submission-terms" className="mx-auto max-w-4xl px-5 py-12 text-white/75"><h2 className="text-3xl font-black uppercase text-white">Submission agreement — draft</h2><p className="mt-4">Participation is voluntary. Storytellers retain ownership of their original material. Before video publication, a separate release will request permission to edit, publish, promote and monetize the recording. No payment, royalties or share of advertising or sponsorship revenue is owed unless separately agreed in writing. Submission does not guarantee selection. Do not submit material you lack permission to share. YouTube does not sponsor or administer this project; subscribing is optional.</p><h3 className="mt-6 text-xl font-bold text-white">Privacy and messaging — draft</h3><p className="mt-2">Email is used to respond to submissions and send requested updates. SMS is not enabled in this preview. If introduced, SMS will require separate optional consent, disclose message frequency and rates, provide STOP and HELP instructions, and prohibit sharing mobile opt-in information for third-party marketing.</p><p className="mt-4 text-sm text-[#ff9f62]">Draft for owner and legal review; not final contest rules or a publication release.</p></section><footer className="border-t border-white/10 px-5 py-8 text-center text-xs uppercase tracking-widest text-white/40">© {new Date().getFullYear()} GenX YurStory · Built on the Blue Woods Brands platform</footer>
      </div>
    </main>
  );
}
