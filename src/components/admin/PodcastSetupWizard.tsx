import { useState } from 'react';
import { ArrowLeft, Check, CircleDashed, ImagePlus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import type { PodcastShow } from './PodcastCentral';
import PodcastBrandAssets, { type HeaderSlot, usePodcastBrand } from './PodcastBrandAssets';
import { podcastSeasonForDate, podcastSocial, podcastWebsite, podcastYoutube, socialPlatforms, type ShowSetup, type SocialLinks } from './podcastSetup';

const headings = ['Build the brand', 'Set up the channels', 'Open the studio'] as const;

function makeStarterMark(name: string): Promise<File | null> {
  return new Promise((resolve) => {
    const canvas = document.createElement('canvas'); canvas.width = canvas.height = 800;
    const ctx = canvas.getContext('2d');
    if (!ctx) return resolve(null);
    ctx.fillStyle = '#071827'; ctx.fillRect(0, 0, 800, 800);
    ctx.strokeStyle = '#66e5d6'; ctx.lineWidth = 8; ctx.strokeRect(42, 42, 716, 716);
    ctx.fillStyle = '#66e5d6'; ctx.beginPath(); ctx.arc(400, 269, 74, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#071827'; ctx.beginPath(); ctx.roundRect(385, 226, 30, 66, 15); ctx.fill();
    ctx.strokeStyle = '#071827'; ctx.lineWidth = 7; ctx.beginPath();
    ctx.arc(400, 274, 24, 0, Math.PI); ctx.moveTo(400, 298); ctx.lineTo(400, 313); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.font = 'bold 62px system-ui'; ctx.textAlign = 'center';
    const lines: string[] = []; let current = '';
    for (const word of name.split(/\s+/)) {
      const test = current ? current + ' ' + word : word;
      if (current && ctx.measureText(test).width > 620) { lines.push(current); current = word; }
      else current = test;
    }
    if (current) lines.push(current);
    const lineHeight = Math.min(63, Math.floor(245 / Math.max(1, lines.length)));
    ctx.font = 'bold ' + Math.min(62, lineHeight - 1) + 'px system-ui';
    const first = 495 - ((lines.length - 1) * lineHeight) / 2;
    lines.forEach((line, index) => ctx.fillText(line, 400, first + lineHeight * index, 650));
    ctx.fillStyle = '#66e5d6'; ctx.font = 'bold 25px system-ui'; ctx.fillText('P O D C A S T', 400, 685);
    canvas.toBlob((blob) => resolve(blob ? new File([blob], 'starter-podcast-logo.png', {type:'image/png'}) : null), 'image/png');
  });
}

export default function PodcastSetupWizard({show, profile, save, finish, onBack}: {
  show: PodcastShow; profile: ShowSetup;
  save: (values: ShowSetup) => Promise<boolean>;
  finish: (profile: ShowSetup, season: {date: string; goal: number} | null) => Promise<boolean>;
  onBack: () => void;
}) {
  const [step, setStep] = useState(0);
  const [name, setName] = useState(profile.show_name);
  const [premise, setPremise] = useState(profile.premise);
  const [website, setWebsite] = useState(profile.website_url ?? '');
  const [youtube, setYoutube] = useState(profile.youtube_url ?? '');
  const [links, setLinks] = useState<SocialLinks>(profile.social_links ?? {});
  const [start, setStart] = useState(profile.first_season_date ?? '');
  const [goal, setGoal] = useState('3');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const brand = usePodcastBrand(show.key, true, profile.header_slot);
  const alreadyOpen = !profile.is_custom || profile.studio_opened;

  async function guarded(work: () => Promise<boolean>) {
    if (busy) return false;
    setBusy(true); setError('');
    try {
      if (!(await work())) { setError('Could not save those changes. Try again.'); return false; }
      return true;
    } catch { setError('Could not save those changes. Try again.'); return false; }
    finally { setBusy(false); }
  }

  function chooseHeader(slot: HeaderSlot) { return guarded(() => save({...profile, header_slot:slot})); }

  return <div className="mx-auto max-w-3xl space-y-4">
    <Button variant="ghost" onClick={onBack} disabled={busy}><ArrowLeft className="mr-2 h-4 w-4" />{alreadyOpen ? 'Back to studio' : 'Back to Podcast Central'}</Button>
    <Card className="border-slate-200">
      <CardHeader><p className="text-sm font-semibold text-cyan-800">Podcast setup · Step {step + 1} of 3</p><CardTitle>{show.name}: {headings[step]}</CardTitle></CardHeader>
      <CardContent className="space-y-5">
        <ol className="grid gap-2 sm:grid-cols-3">{headings.map((label, index) => <li key={label}
          aria-current={index === step ? 'step' : undefined} className={'rounded-md border px-3 py-2 text-sm ' + (index === step ? 'border-cyan-600 bg-cyan-50 font-semibold' : 'border-slate-200')}>
          {index + 1}. {label}
        </li>)}</ol>
        {step === 0 && <>
          <label className="block text-sm font-semibold">Show name<Input value={name} maxLength={120} onChange={(e)=>setName(e.target.value)} /></label>
          <label className="block text-sm font-semibold">What’s the show about, and who’s it for?<Textarea value={premise} maxLength={1600} onChange={(e)=>setPremise(e.target.value)} /></label>
          <p className="text-sm text-slate-600">Upload a logo or one header to start. A cover and more channel artwork can come later.</p>
          {!brand.hasStarterAsset && <Button type="button" variant="outline" disabled={busy || brand.loading || !!brand.uploading || !name.trim()} onClick={async () => {
            setError('');
            try {
              const png = await makeStarterMark(name.trim());
              if (!png) throw new Error();
              await brand.upload('logo', png);
            } catch { setError('Could not make a starter logo. You can upload one below.'); }
          }}><ImagePlus className="mr-2 h-4 w-4" />Make a starter logo</Button>}
          <PodcastBrandAssets show={show} brand={brand} canManage starterOnly onChooseHeader={chooseHeader} />
          {brand.hasStarterAsset && <p role="status" className="flex items-center gap-2 text-sm text-emerald-800"><Check className="h-4 w-4" />Starter artwork is ready.</p>}
          {!brand.loading && !brand.hasStarterAsset && alreadyOpen && <p className="text-sm text-slate-600">This existing studio remains accessible without adding artwork.</p>}
          <Button disabled={busy || brand.loading || (!brand.hasStarterAsset && !alreadyOpen) || !name.trim() || !premise.trim()} onClick={async () => {
            if (await guarded(() => save({...profile,show_name:name.trim(),premise:premise.trim()}))) setStep(1);
          }}>Continue to channels</Button>
        </>}
        {step === 1 && <>
          <p className="text-sm text-slate-600">A .com and your show’s YouTube channel are required to mark the launch basics ready. Leave either blank if you’re still setting it up.</p>
          <label className="block text-sm font-semibold">Show website (.com)<Input inputMode="url" value={website} placeholder="yourshow.com" maxLength={400} onChange={(e)=>setWebsite(e.target.value)} /></label>
          <label className="block text-sm font-semibold">YouTube channel URL or @handle<Input value={youtube} placeholder="@YourShow" maxLength={400} onChange={(e)=>setYoutube(e.target.value)} /></label>
          <div className="grid gap-3 sm:grid-cols-2">{socialPlatforms.map(({key,name}) => <label className="block text-sm font-semibold" key={key}>{name} profile (optional)
            <Input inputMode="url" placeholder="Profile URL" maxLength={400} value={links[key] ?? ''} onChange={(e)=>setLinks((old)=>({...old,[key]:e.target.value}))} />
          </label>)}</div>
          <p className="text-sm text-slate-600">These are saved destinations, not signed-in accounts. BWB won’t post anything automatically.</p>
          <div className="flex gap-2"><Button variant="outline" disabled={busy} onClick={()=>{setError('');setStep(0)}}>Back</Button><Button disabled={busy} onClick={async ()=>{
            const website_url=podcastWebsite(website), youtube_url=podcastYoutube(youtube)?.url ?? null;
            if (website.trim() && !website_url) return setError('Enter your show’s .com website, or leave it blank.');
            if (youtube.trim() && !youtube_url) return setError('Enter a YouTube channel URL or @handle, not a video link.');
            const social_links:SocialLinks={};
            for(const {key,name} of socialPlatforms) if(links[key]?.trim()){
              const url=podcastSocial(key,links[key]!); if(!url) return setError('Enter a valid '+name+' profile URL, or leave it blank.');
              social_links[key]=url;
            }
            if(await guarded(()=>save({...profile,website_url,youtube_url,social_links}))) setStep(2);
          }}>Save channels and continue</Button></div>
        </>}
        {step === 2 && <>
          <p className="flex items-center gap-2 text-sm font-semibold">{profile.website_url && profile.youtube_url
            ? <><Check className="h-4 w-4 text-emerald-700" />Launch basics saved</>
            : <><CircleDashed className="h-4 w-4 text-amber-700" />Still needed for launch: {[!profile.website_url && '.com website',!profile.youtube_url && 'YouTube channel'].filter(Boolean).join(' and ')}</>}</p>
          <p className="text-sm text-slate-600">Studio header: {brand.headerLabel ?? 'None yet'}. Change it anytime in Brand Assets.</p>
          {!alreadyOpen && <div className="space-y-3">
            <p className="text-sm text-slate-600">Start the first three-month season now, or create its plan later. A planning date doesn’t schedule a public release.</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-sm font-semibold">First season start date (optional)<Input type="date" value={start} onChange={(e)=>setStart(e.target.value)} /></label>
              <label className="block text-sm font-semibold">Episode goal<Input type="number" min={1} max={100} value={goal} onChange={(e)=>setGoal(e.target.value)} /></label>
            </div>
          </div>}
          <div className="flex gap-2"><Button variant="outline" disabled={busy} onClick={()=>{setError('');setStep(1)}}>Back</Button>
            <Button disabled={busy || brand.loading || (!alreadyOpen && !brand.hasStarterAsset)} onClick={async()=>{
              const count=Number(goal);
              if(!alreadyOpen && (!Number.isInteger(count) || count<1 || count>100)) return setError('Use an episode goal from 1 to 100.');
              if(!alreadyOpen && start && !podcastSeasonForDate(start)) return setError('Use a valid first season date between 2020 and 2100.');
              if(!alreadyOpen && !start && count!==3) return setError('Pick a season start date to save a custom goal now, or set it in the studio.');
              await guarded(()=>finish({...profile, header_slot: profile.header_slot ?? brand.headerSlot},!alreadyOpen && start ? {date:start,goal:count}:null));
            }}>{alreadyOpen ? 'Return to studio' : 'Open podcast studio'}</Button>
          </div>
        </>}
        {error && <p role="alert" className="text-sm text-rose-800">{error}</p>}
      </CardContent>
    </Card>
  </div>;
}
