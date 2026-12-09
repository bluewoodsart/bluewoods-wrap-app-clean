import { useState } from 'react';
import {
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  CircleDashed,
  ExternalLink,
  Globe2,
  Inbox,
  Mic2,
  Play,
  RadioTower,
  Settings2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import type { PodcastIdea, PodcastShow } from './PodcastCentral';
import PodcastIdeaMedia from './PodcastIdeaMedia';
import GenXStoryInbox from './GenXStoryInbox';
import PodcastLinkedStories from './PodcastLinkedStories';
import PodcastReleasePrep from './PodcastReleasePrep';
import PodcastRecordingRoom from './PodcastRecordingRoom';
import PodcastSeasonPlan, { type Quarter } from './PodcastSeasonPlan';
import PodcastEpisodeTakes from './PodcastEpisodeTakes';
import PodcastEpisodeEditor, { type EpisodeDetails } from './PodcastEpisodeEditor';
import PodcastBrandAssets, { type HeaderSlot, usePodcastBrand } from './PodcastBrandAssets';
import { savedSocialDestinations, type ShowSetup } from './podcastSetup';

const formatTargetDate = (targetDate: string) => new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'UTC',
}).format(new Date(`${targetDate}T00:00:00Z`));

const PodcastShowStudio = ({
  show, ideas, canReviewSubmissions, onBack, onCreatePlannedEpisode, onAssignEpisode, onSaveEpisode,
  setupProfile, onOpenSetup, onChooseHeader,
}: {
  show: PodcastShow;
  ideas: PodcastIdea[];
  canReviewSubmissions: boolean;
  onBack: () => void;
  setupProfile?: ShowSetup;
  onOpenSetup?: () => void;
  onChooseHeader?: (header: HeaderSlot) => Promise<boolean>;
  onSaveEpisode: (id: string, values: EpisodeDetails, expectedUpdatedAt: string) => Promise<boolean>;
  onCreatePlannedEpisode: (title: string, year: number, quarter: Quarter, concept: string, targetDate: string | null, slot: number) => Promise<string | null>;
  onAssignEpisode: (id: string, year: number, quarter: Quarter) => Promise<boolean>;
}) => {
  const [episodeId, setEpisodeId] = useState('');
  const [newEpisodeOpen, setNewEpisodeOpen] = useState(false);
  const brand = usePodcastBrand(show.key, canReviewSubmissions, setupProfile?.header_slot);
  const [takesVersion, setTakesVersion] = useState(0);
  const [seasonPlanVersion, setSeasonPlanVersion] = useState(0);
  const [storyLinksVersion, setStoryLinksVersion] = useState(0);
  const hasChannels = Boolean(show.website && show.youtubeChannel);
  const socialDestinations = savedSocialDestinations(setupProfile?.social_links);
  const showInbox = canReviewSubmissions && show.intake?.source === 'genx-story-inbox';

  return (
    <div className="space-y-5">
      <Button variant="ghost" onClick={onBack} className="px-0 text-slate-700 hover:bg-transparent hover:text-slate-950"><ArrowLeft className="mr-2 h-4 w-4" />Back to Podcast Central</Button>

      <section className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-950 text-white shadow-xl">
        {brand.headerSrc && <img src={brand.headerSrc} alt={show.name + ' studio header, using ' + brand.headerLabel} className="block max-h-[22rem] w-full bg-slate-950 object-contain" />}
        {brand.headerSrc && brand.headerLabel && <p className="px-5 pt-3 text-xs font-semibold text-slate-300">Studio header source: {brand.headerLabel}</p>}
        <div className={brand.headerSrc ? 'border-t border-white/10 bg-slate-950 p-5 sm:p-7' : 'bg-gradient-to-br from-cyan-500/70 via-blue-800/80 to-fuchsia-900/70 p-5 sm:p-7'}>
          <div className={brand.headerSrc && !brand.art.cover && !brand.art.logo ? "grid gap-6" : "grid gap-6 md:grid-cols-[210px_minmax(0,1fr)] md:items-end"}>
            {(!brand.headerSrc || brand.art.cover || brand.art.logo) && <div className="flex aspect-square items-center justify-center overflow-hidden rounded-2xl border border-white/20 bg-slate-950/80 shadow-2xl">
              {brand.art.cover || brand.art.logo
                ? <img src={brand.art.cover || brand.art.logo} alt={show.name + ' cover artwork'} className="h-full w-full object-contain" />
                : <span className="px-4 text-center text-5xl font-black tracking-tighter text-cyan-300">{show.name.split(' ').map((word) => word[0]).join('').slice(0, 3)}</span>}
            </div>}
            <div>
              <span className="inline-flex rounded-full border border-white/20 bg-black/20 px-3 py-1 text-[10px] font-black uppercase tracking-[0.16em] text-cyan-100">Blue Woods podcast studio</span>
              {show.key === 'breakout' && <span className="ml-2 inline-flex rounded-full border border-amber-200/40 bg-amber-300/15 px-3 py-1 text-[10px] font-black uppercase tracking-[0.16em] text-amber-100">Working title</span>}
              <p className="mt-5 text-sm font-black uppercase tracking-wide text-white/70">Podcast</p>
              <h2 className="mt-1 text-4xl font-black tracking-tight sm:text-6xl">{show.name}</h2>
              <p className="mt-3 max-w-3xl text-sm leading-6 text-white/85">{show.description}</p>
              <div className="mt-5 flex flex-wrap items-center gap-3">
                 {canReviewSubmissions && <Button className="rounded-full bg-cyan-300 text-slate-950 hover:bg-cyan-200" onClick={() => {
                  document.getElementById('podcast-season-plan')?.scrollIntoView({ block: 'start' });
                  setNewEpisodeOpen(true);
                }}><Play className="mr-2 h-4 w-4 fill-current" />Build next episode</Button>}
                {showInbox && <Button asChild variant="outline" className="rounded-full bg-white text-slate-950">
                  <a href="#podcast-story-submissions"><Inbox className="mr-2 h-4 w-4" />Review submissions</a>
                </Button>}
                <span className="text-xs font-bold text-white/70">{ideas.length} episode ideas · {hasChannels ? 'Launch basics saved' : 'Launch setup incomplete'}</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {show.website && <Card className="border-slate-200 shadow-sm">
        <CardHeader><CardTitle className="flex items-center gap-2"><Globe2 className="h-5 w-5 text-cyan-700" />Public website</CardTitle></CardHeader>
        <CardContent className="flex flex-wrap items-center gap-3">
          <Button asChild variant="outline">
            <a href={show.website} target="_blank" rel="noreferrer">Open {new URL(show.website).hostname}<ExternalLink className="ml-2 h-4 w-4" /></a>
          </Button>
          {showInbox && <span className="text-sm text-slate-600">Stories from this site appear in the private inbox below.</span>}
        </CardContent>
      </Card>}

      <nav aria-label="Podcast studio sections" className="flex flex-wrap gap-2">
        <Button variant="outline" size="sm" asChild><a href="#podcast-brand-assets">Brand assets</a></Button>
        {onOpenSetup && <Button variant="outline" size="sm" onClick={onOpenSetup}>Setup &amp; channels</Button>}
        <Button variant="outline" size="sm" asChild><a href="#podcast-season-plan">Season plan</a></Button>
        {showInbox && <Button variant="outline" size="sm" asChild><a href="#podcast-story-submissions">Story Inbox</a></Button>}
        <Button variant="outline" size="sm" asChild><a href="#podcast-episode-board">Episodes &amp; media</a></Button>
        {canReviewSubmissions && <Button variant="outline" size="sm" asChild><a href="#podcast-recording-room">Recording room</a></Button>}
      </nav>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.45fr)_minmax(300px,.55fr)]">
        <main className="min-w-0 space-y-5">
          <PodcastSeasonPlan key={show.key} showKey={show.key} ideas={ideas} canPlan={canReviewSubmissions} initialSeasonDate={setupProfile?.first_season_date}
            onGoalSaved={() => setSeasonPlanVersion((version) => version + 1)} onCreate={onCreatePlannedEpisode} onAssign={onAssignEpisode} composerOpen={newEpisodeOpen} onComposerOpenChange={setNewEpisodeOpen} onRecord={(id) => {
              setEpisodeId(id);
              document.getElementById('podcast-recording-room')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }} />
          {showInbox && <div id="podcast-story-submissions" className="scroll-mt-5">
            <GenXStoryInbox showVoterPanel={false} podcastPlan={{ ideas, showKey: show.key, initialSeasonDate: setupProfile?.first_season_date,
              revision: seasonPlanVersion, createEpisode: onCreatePlannedEpisode }} onPodcastLinksChange={()=>setStoryLinksVersion((v)=>v+1)} />
          </div>}
          <Card id="podcast-episode-board" className="scroll-mt-5 border-slate-200 shadow-sm">
            <CardHeader>
              <div className="flex items-center justify-between gap-3"><div><p className="text-xs font-black uppercase tracking-[0.14em] text-cyan-700">Episode board</p><CardTitle className="mt-2">Stories being developed</CardTitle></div><Mic2 className="h-6 w-6 text-cyan-700" /></div>
            </CardHeader>
            <CardContent className="space-y-3">
              {ideas.length === 0 && <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center"><p className="font-black text-slate-950">This studio is ready for its first episode.</p><p className="mt-1 text-sm text-slate-600">Add the idea in Podcast Central, then its complete media folder will appear here.</p></div>}
              {ideas.map((idea) => (
                <div key={idea.id} id={'podcast-episode-' + idea.id} className="scroll-mt-5 rounded-xl border border-slate-200 bg-white p-4">
                  <div className="flex flex-wrap items-start gap-3">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-slate-950 text-sm font-black text-cyan-300">{idea.season_slot ? String(idea.season_slot).padStart(2, '0') : '—'}</div>
                    <div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><h3 className="font-black text-slate-950">{idea.title}</h3><span className="rounded-full bg-slate-100 px-2 py-1 text-[10px] font-black uppercase text-slate-600">{idea.status}</span></div><p className="mt-1 text-sm leading-6 text-slate-600">{idea.concept}</p>{idea.target_date && <p className="mt-2 flex items-center gap-1 text-xs font-black text-amber-800"><CalendarDays className="h-3.5 w-3.5" />Target {formatTargetDate(idea.target_date)}</p>}</div>
                  </div>
                  {canReviewSubmissions && <PodcastEpisodeEditor idea={idea} onSave={onSaveEpisode} />}
                  {showInbox && <PodcastLinkedStories episodeId={idea.id} revision={storyLinksVersion} />}
                  <PodcastIdeaMedia ideaId={idea.id} ideaTitle={idea.title} />
                  {canReviewSubmissions && <PodcastEpisodeTakes episodeId={idea.id} revision={takesVersion} />}
                  {canReviewSubmissions && <PodcastReleasePrep ideaId={idea.id} showFacebookDraft={show.key === 'press-play'} youtubeHandle={show.youtubeChannel?.handle} episodeTitle={idea.title} socialDestinations={socialDestinations} />}
                </div>
              ))}
            </CardContent>
          </Card>
        </main>

        <aside className="space-y-5">
          {show.key === 'breakout' && (
            <Card className="border-amber-300 bg-amber-50/70 shadow-sm">
              <CardHeader><CardTitle>Flagship naming decision</CardTitle></CardHeader>
              <CardContent>
                <p className="text-sm leading-6 text-slate-700">“Breakout” has the right energy, but it needs a distinctive searchable identity before channel launch.</p>
                <div className="mt-3 flex flex-wrap gap-2">{['BWB Breakout', 'Fayetteville Georgia Breakout', 'Blue Woods Breakout', 'The Fayetteville Breakout'].map((name) => <span key={name} className="rounded-full border border-amber-200 bg-white px-3 py-1.5 text-xs font-black text-slate-800">{name}</span>)}</div>
                <p className="mt-3 text-xs font-semibold text-amber-900">Keep BWB Breakout as the working title until we compare availability, memorability, local reach, and future expansion.</p>
              </CardContent>
            </Card>
          )}

          {canReviewSubmissions && <PodcastRecordingRoom key={show.key} episodes={ideas} episodeId={episodeId}
            onEpisodeChange={setEpisodeId} onSaved={() => setTakesVersion((version) => version + 1)} />}

          <Card className="border-slate-200 shadow-sm">
            <CardHeader><CardTitle className="flex items-center gap-2"><Settings2 className="h-5 w-5 text-cyan-700" />Show setup</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              {[
                {label:'Starter brand asset', complete:brand.hasStarterAsset},
                {label:'.com website', complete:Boolean(show.website)},
                {label:'YouTube channel', complete:Boolean(show.youtubeChannel)},
              ].map(({label,complete}) => <p key={label} className="flex items-center gap-2 text-sm font-semibold">
                {complete ? <CheckCircle2 className="h-4 w-4 text-emerald-700" /> : <CircleDashed className="h-4 w-4 text-slate-500" />}{label}
              </p>)}
              <p className="text-sm text-slate-600">{brand.headerLabel ? 'Studio header: ' + brand.headerLabel : 'No studio header selected.'}</p>
              {onOpenSetup && <Button variant="outline" size="sm" onClick={onOpenSetup}>Edit show setup</Button>}
            </CardContent>
          </Card>

          <Card className="border-slate-200 shadow-sm">
            <CardHeader><CardTitle className="flex items-center gap-2"><RadioTower className="h-5 w-5 text-fuchsia-700" />Publishing destinations</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              <p className="text-sm text-slate-600">Saved links for manual publishing. These accounts aren't connected for automatic posting.</p>
              {show.youtubeChannel && <a className="block text-sm font-semibold text-cyan-800 underline" href={show.youtubeChannel.url} target="_blank" rel="noreferrer">YouTube · {show.youtubeChannel.handle}</a>}
              {socialDestinations.map((profile)=><a key={profile.name} className="block text-sm font-semibold text-cyan-800 underline" href={profile.url} target="_blank" rel="noreferrer">{profile.name}</a>)}
            </CardContent>
          </Card>
          <PodcastBrandAssets show={show} canManage={canReviewSubmissions} brand={brand} onChooseHeader={onChooseHeader} />
        </aside>
      </div>
    </div>
  );
};

export default PodcastShowStudio;
