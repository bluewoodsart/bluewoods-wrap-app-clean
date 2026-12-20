import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Video } from 'lucide-react';
import HomeSeoContent from '@/components/HomeSeoContent';
import { supabase } from '@/lib/supabase';
import { getStoredRepSlug } from '@/lib/repTracking';
import { getRepAttributionForSlug } from '@/lib/salesReps';
import { servicePages } from '@/lib/servicePages';

// Set this to a hosted MP4/WebM URL when the homepage video is ready.
const homepageVideoUrl = import.meta.env.VITE_HOMEPAGE_VIDEO_URL || '';

interface IndexProps { isPreviewMode?: boolean }

const Index: React.FC<IndexProps> = () => {
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [savedEmailRequest, setSavedEmailRequest] = useState('');
  const [error, setError] = useState('');
  const submitting = useRef(false);
  // Keep the same inquiry identity when retrying a failed request.
  const quoteId = useRef<string>();
  const submitLead = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting.current || sent) return;
    const values = new FormData(event.currentTarget);
    const name = String(values.get('name') || '').trim();
    const email = String(values.get('email') || '').trim();
    const goal = String(values.get('goal') || '').trim();
    const phone = String(values.get('phone') || '').trim();
    const service = String(values.get('service') || '');
    const selected = servicePages.find(item => item.slug === service);
    if (!savedEmailRequest && (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || goal.length < 5 || phone.replace(/\D/g, '').length < 7 || !selected)) {
      setError('Please add your name, email, phone number (at least 7 characters), and a little about your project.');
      return;
    }
    submitting.current = true;
    setSending(true);
    setError('');
    let emailRequest = savedEmailRequest;
    try {
      if (!emailRequest && selected) {
        const rep = getRepAttributionForSlug(getStoredRepSlug());
        const contactInfo = { name, email, phone, preferredContact: 'email' };
        quoteId.current ||= crypto.randomUUID();
        const { data, error: submitError } = await supabase.rpc('submit_service_quote', {
          p_submission_id: quoteId.current,
          p_service_slug: service,
          p_contact: contactInfo,
          p_details: { notes: goal },
          p_rep_slug: rep.rep_slug || null,
          p_rep_email: rep.rep_email || null,
          p_assigned_rep_name: rep.assigned_rep_name || null,
        });
        if (submitError || !data) throw submitError || new Error('Save could not be confirmed.');
        emailRequest = JSON.stringify({
          contactInfo,
          quoteDetails: {
            quoteId: data, selectedService: selected.name, productType: selected.type, goal,
            ...rep, ...(selected.type === 'banner' ? { banner: { notes: goal } } : {}),
          },
          uploadedFiles: [],
        });
        setSavedEmailRequest(emailRequest);
      }
      const response = await fetch('/api/send-quote-emails', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: emailRequest,
      });
      if (!response.ok || !(await response.json()).sentEmails?.includes('customer')) {
        throw new Error('Confirmation email could not be confirmed.');
      }
      setSent(true);
    } catch {
      setError(emailRequest ? 'Your request is saved. Please retry the confirmation email.' : 'Your request could not be confirmed. Your details are still here. Please try again.');
    } finally {
      submitting.current = false;
      setSending(false);
    }
  };
  const field = 'mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-base text-slate-950 outline-none focus:border-cyan-700 focus:ring-2 focus:ring-cyan-700/20';

  return (
    <div className="min-h-screen overflow-x-hidden bg-white text-slate-900">
      <header className="border-b border-slate-200">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-4 md:px-8">
          <Link to="/" className="flex items-center gap-3">
            <img src="/favicon/favicon1.png" alt="" className="h-10 w-10 object-contain" />
            <div><p className="text-xl font-black tracking-tight">SlapWrapz</p><p className="text-xs text-slate-600">by Blue Woods Brands</p></div>
          </Link>
          <nav aria-label="Main navigation" className="flex items-center gap-3 sm:gap-5 text-sm font-semibold">
            <a href="#services" className="text-slate-700 hover:text-cyan-800">Services</a>
            <Link to="/connect" className="font-bold text-cyan-800 hover:underline">Connect</Link>
            <Link to="/admin" className="hidden text-slate-600 hover:text-cyan-800 sm:block">Login</Link>
            <Link to="/login?redirect=/rep" className="whitespace-nowrap text-slate-600 hover:text-cyan-800">Rep portal</Link>
          </nav>
        </div>
      </header>
      <main>
        <section aria-labelledby="home-heading" className="border-b border-slate-800 bg-slate-950 bg-cover bg-center px-4 py-7 md:px-8 lg:py-12" style={{ backgroundImage: "linear-gradient(90deg, rgba(2,6,23,0.82), rgba(2,6,23,0.32)), url('/slapwrapz/vehicle-wraps-hero-no-qr.png')" }}>
          <div className="mx-auto grid max-w-7xl gap-8 lg:grid-cols-[1.2fr_1fr] lg:items-start lg:gap-12">
            <div className="order-2 text-white lg:order-1"><p className="text-xs font-bold uppercase tracking-widest text-cyan-200">Fayetteville, Georgia · Wraps, signs & printing</p>
              <h1 id="home-heading" className="mt-3 max-w-xl text-3xl font-black leading-tight tracking-tight sm:text-4xl xl:text-5xl">Big ideas.<br />Standout graphics.</h1>
              <p className="mt-3 max-w-xl text-base leading-7 text-slate-100">Vehicle wraps, banners, signs, and custom printing. Tell us what you have in mind. We’ll help with the details.</p>
              <div className="mt-5 overflow-hidden rounded-2xl border border-white/30 bg-slate-950/60 backdrop-blur-sm">
                {homepageVideoUrl ? (
                  <video className="aspect-video w-full bg-slate-100 object-contain" controls playsInline preload="metadata" aria-label="SlapWrapz featured video">
                    <source src={homepageVideoUrl} />
                    Your browser does not support video. <a href={homepageVideoUrl}>Open the video</a>.
                  </video>
                ) : (
                  <div className="flex aspect-video flex-col items-center justify-center gap-3 px-6 text-center">
                    <Video aria-hidden="true" className="h-9 w-9 text-cyan-200" />
                    <p className="text-lg font-bold">A closer look at SlapWrapz</p>
                    <p className="text-sm text-slate-200">Our next featured video is coming soon.</p>
                  </div>
                )}
              </div>
            </div>
            <div id="inquiry" className="order-1 scroll-mt-6 lg:order-2 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
              {sent ? (
                <div role="status" className="py-12">
                  <h2 className="text-2xl font-bold">Thanks for reaching out.</h2>
                  <p className="mt-3 leading-7 text-slate-600">We received your project request. Our team will follow up by email to talk through the details.</p>
                </div>
              ) : (
                <form onSubmit={submitLead} aria-labelledby="inquiry-heading" aria-busy={sending}>
                  <h2 id="inquiry-heading" className="text-2xl font-bold tracking-tight">What can we make for you?</h2>
                  <p className="mt-2 text-sm text-slate-600">One quick message is all it takes to get started.</p>
                  <noscript><p>Please enable JavaScript to send your request, or <a href="tel:+17706690861">call 770-669-0861</a>.</p></noscript>
                  <fieldset disabled={!ready || sending || !!savedEmailRequest} className="mt-5 space-y-3">
                    <label className="block text-sm font-semibold">Service<select className={field} name="service" required defaultValue=""><option value="" disabled>Choose a service</option>{servicePages.map(service => <option key={service.slug} value={service.slug}>{service.name}</option>)}</select></label>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <label className="block text-sm font-semibold">Your name<input className={field} name="name" autoComplete="name" required maxLength={120} /></label>
                      <label className="block text-sm font-semibold">Phone<input className={field} name="phone" type="tel" autoComplete="tel" required minLength={7} maxLength={40} /></label>
                    </div>
                    <label className="block text-sm font-semibold">Email<input className={field} name="email" type="email" autoComplete="email" required maxLength={254} /></label>
                    <label className="block text-sm font-semibold">Tell us about your project<textarea className={field + ' min-h-20 resize-y'} name="goal" rows={2} required minLength={5} maxLength={4000} placeholder="A van wrap, a banner, new business signs…" /></label>
                  </fieldset>
                    {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
                    <button disabled={!ready || sending} type="submit" className="mt-3 flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-cyan-800 px-4 py-3 font-bold text-white hover:bg-cyan-900 disabled:opacity-60">
                      {sending ? 'Sending…' : savedEmailRequest ? 'Retry confirmation email' : 'Send my request'}<ArrowRight aria-hidden="true" className="h-4 w-4" />
                    </button>
                    <p className="text-xs leading-5 text-slate-500">We’ll email you about your request. No artwork or uploads needed yet.</p>
                </form>
              )}
            </div>
          </div>
        </section>
        <HomeSeoContent />
      </main>
    </div>
  );
};
export default Index;
