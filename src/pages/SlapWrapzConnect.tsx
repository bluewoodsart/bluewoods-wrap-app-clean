import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowUpRight, ContactRound, MessageCircle, Phone, ReceiptText } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { approvedShopContact, buildConnectVCard, connectChannels, connectPublicRows, displayConnectPhone, readConnectSettings } from '@/lib/slapWrapzConnect';

const action = 'flex min-h-12 items-center justify-center gap-2 rounded-xl border px-3 py-3 text-center text-sm font-bold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cyan-300';

const secondary = action + ' border-slate-600 bg-[#14273c] text-white hover:border-cyan-300';
const fallback = { ...approvedShopContact, links: [] };

export default function SlapWrapzConnect() {
  const [card, setCard] = useState(fallback);
  useEffect(() => {
    let active = true;
    void supabase.rpc('get_slapwrapz_connect').then(({ data, error }) => {
      if (active && !error) setCard(readConnectSettings(data, fallback));
    });
    return () => { active = false; };
  }, []);
  const links = connectPublicRows(card.links);
  const contactHref = 'data:text/vcard;charset=utf-8,' + encodeURIComponent(buildConnectVCard(card.phone));

  return <main className="min-h-screen bg-[#080f20] px-4 pb-10 pt-6 text-slate-100 sm:px-6 sm:pt-10">
    <div className="mx-auto w-full max-w-lg">
      <a className="inline-flex min-h-10 items-center gap-2 text-sm font-semibold text-cyan-200 underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-300" href="/"><ArrowLeft aria-hidden size={16} /> SlapWrapz home</a>
      <div className="mt-2 overflow-hidden rounded-3xl border border-[#26364c] bg-[#131f33] shadow-xl">
        <img src="/portfolio/vehicle-wraps/toshobi-van-wrap-rear-side-blue-woods.webp" alt="A finished wrap from the SlapWrapz vehicle graphics portfolio" className="h-36 w-full object-cover object-center sm:h-44" />
        <div className="px-4 pb-5 pt-4 sm:px-6 sm:pb-6">
          <p className="text-xs font-bold uppercase tracking-widest text-cyan-200">Fayetteville, Georgia · Blue Woods Brands</p>
          <h1 className="mt-1 text-3xl font-black tracking-tight text-white sm:text-4xl">SlapWrapz Connect</h1>
          <p className="mt-2 text-sm leading-6 text-slate-300">Connect with Ashley for vehicle wraps, signs, banners, and printing.</p>
          <div className="mt-4 grid grid-cols-2 gap-2.5">
            <a href={'tel:' + card.phone} className={secondary + (card.sms_enabled ? '' : ' col-span-2')}><Phone aria-hidden size={17} />Call {displayConnectPhone(card.phone)}</a>
            {card.sms_enabled && <a href={'sms:' + card.phone} className={secondary}><MessageCircle aria-hidden size={17} />Text Ashley</a>}
            <a href={contactHref} download="Ashley-SlapWrapz.vcf" className={secondary}><ContactRound aria-hidden size={17} />Save Contact</a>
            <a href="/#inquiry" className={action + ' border-cyan-300 bg-cyan-300 text-slate-950 hover:bg-cyan-200'}><ReceiptText aria-hidden size={17} />Get a Quote</a>
          </div>
        </div>
      </div>
      <nav aria-label="SlapWrapz channels" className="mt-6 space-y-2.5">
        <h2 className="text-xs font-bold uppercase tracking-widest text-slate-300">Find us online</h2>
        {links.map(link => {
          if (link.id === 'instagram-placeholder') return <div key={link.id} className="flex min-h-14 items-center justify-between gap-3 rounded-xl border border-[#26364c] bg-[#131f33] px-4 py-2.5">
            <span className="font-bold text-slate-200">Instagram</span>
            <span className="rounded-full bg-[#14273c] px-3 py-1 text-xs font-semibold text-slate-300">Coming soon</span>
          </div>;
          const channel = connectChannels.find(item => item.id === link.id)!;
          return <a key={link.id} href={link.url} className="flex min-h-14 items-center justify-between gap-3 rounded-xl border border-[#26364c] bg-[#131f33] px-4 py-2.5 hover:border-cyan-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cyan-300">
            <span><span className="block font-bold text-cyan-100">{channel.label}</span><span className="block text-sm text-slate-300">{channel.detail}</span></span>
            <ArrowUpRight aria-hidden className="shrink-0 text-cyan-200" size={18} />
          </a>;
        })}
      </nav>
    </div>
  </main>;
}
