import { useEffect, useState } from 'react';
import { ExternalLink, Image as ImageIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { supabase } from '@/lib/supabase';
import type { PodcastShow } from './PodcastCentral';

export const genxWebsiteBanner = '/podcast-brand/genx-yurstory/channel-banner.webp?v=yur';
const bucket = 'bwb-podcast-brand';
const sizeLimit = 5 * 1024 * 1024;
const types = new Set(['image/webp', 'image/png', 'image/jpeg']);
const headerSlots = [
  { key: 'website', label: 'Website header', detail: 'Banner for the show’s public website.' },
  { key: 'youtube', label: 'YouTube header', detail: 'Banner prepared for the show’s YouTube channel.' },
  { key: 'facebook', label: 'Facebook header', detail: 'Cover artwork for the show’s Facebook page.' },
  { key: 'instagram', label: 'Instagram artwork', detail: 'Wide artwork prepared for an Instagram campaign.' },
  { key: 'tiktok', label: 'TikTok artwork', detail: 'Wide artwork prepared for a TikTok campaign.' },
  { key: 'linkedin', label: 'LinkedIn header', detail: 'Cover artwork for the show’s LinkedIn presence.' },
  { key: 'x', label: 'X header', detail: 'Header artwork for the show’s X profile.' },
  { key: 'banner', label: 'Studio-only banner', detail: 'General header stored only in Podcast Central.' },
] as const;
export type HeaderSlot = typeof headerSlots[number]['key'];
const slots = [
  { key: 'logo', label: 'Show logo', detail: 'The mark for this show’s graphics.' },
  ...headerSlots,
  { key: 'cover', label: 'Podcast cover', detail: 'Square artwork for the show’s cover.' },
] as const;
type Slot = typeof slots[number]['key'];
type Art = Partial<Record<Slot, string>>;
type UploadedArt = { showKey: string; art: Art };
const isHeader = (slot: Slot): slot is HeaderSlot => headerSlots.some(({key}) => key === slot);

export function usePodcastBrand(showKey: string, canManage: boolean, preferredHeader?: HeaderSlot | null) {
  const [uploaded, setUploaded] = useState<UploadedArt | null>(null);
  const [checkedShow, setCheckedShow] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  const [uploading, setUploading] = useState<Slot | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const folder = 'shows/' + showKey;

  useEffect(() => {
    if (!canManage) return;
    let active = true;
    async function load() {
      try {
        const storage = supabase.storage.from(bucket);
        const { data, error: listError } = await storage.list(folder, { limit: 20 });
        if (listError) throw listError;
        const present = new Set((data ?? []).filter((file) => file.id).map((file) => file.name));
        const entries = await Promise.all(slots.filter((slot) => present.has(slot.key)).map(async ({ key }) => {
          const { data: signed, error: signError } = await storage.createSignedUrl(folder + '/' + key, 3600);
          if (signError || !signed?.signedUrl) throw new Error('Unavailable');
          return [key, signed.signedUrl] as const;
        }));
        if (active) setUploaded({ showKey, art: Object.fromEntries(entries) });
      } catch {
        if (active) setError('Could not load uploaded artwork.');
      } finally {
        if (active) setCheckedShow(showKey);
      }
    }
    void load();
    const refresh = window.setInterval(() => void load(), 45 * 60 * 1000);
    return () => { active = false; window.clearInterval(refresh); };
  }, [canManage, folder, showKey, revision]);

  async function upload(slot: Slot, file: File) {
    if (!canManage || uploading) return;
    setNotice(''); setError('');
    if (!types.has(file.type) || !file.size || file.size > sizeLimit) {
      setError('Choose a PNG, JPG, or WebP image up to 5 MB.'); return;
    }
    if (uploaded?.showKey === showKey && uploaded.art[slot] &&
      !window.confirm('Replace this uploaded asset for this studio?')) return;
    setUploading(slot);
    try {
      const { error: writeError } = await supabase.storage.from(bucket)
        .upload(folder + '/' + slot, file, { contentType: file.type, upsert: true, cacheControl: '0' });
      if (writeError) throw writeError;
      setRevision((n) => n + 1);
      setNotice('Saved to Brand Assets. No public channels were changed.');
    } catch { setError('Could not save the image. Please try again.'); }
    finally { setUploading(null); }
  }

  const builtIn: Art = showKey === 'genx-yurstory' ? { website: genxWebsiteBanner } :
    showKey === 'breakout' ? { logo: '/bwb-bluewoods-logo.png' } : {};
  const validUpload = canManage && uploaded?.showKey === showKey ? uploaded.art : {};
  const art = { ...builtIn, ...validUpload };
  const headerSlot = preferredHeader && art[preferredHeader] ? preferredHeader :
    art.banner ? 'banner' : headerSlots.find(({key}) => art[key])?.key ?? null;
  const headerSrc = headerSlot ? art[headerSlot] : undefined;
  const headerLabel = headerSlots.find(({key}) => key === headerSlot)?.label;
  const hasStarterAsset = Boolean(art.logo || headerSlots.some(({key}) => art[key]));
  const loading = canManage && checkedShow !== showKey;
  const headerPinned = preferredHeader != null && preferredHeader === headerSlot;
  return { art, headerPinned, uploaded: validUpload, uploading, error, notice, upload, headerSlot, headerSrc, headerLabel, hasStarterAsset, loading };
}

export default function PodcastBrandAssets({ show, canManage, brand, onChooseHeader, starterOnly = false }: {
  show: PodcastShow; canManage: boolean; brand: ReturnType<typeof usePodcastBrand>;
  starterOnly?: boolean;
  onChooseHeader?: (slot: HeaderSlot) => Promise<boolean>;
}) {
  const [showAll, setShowAll] = useState(false);
  const visibleSlots = starterOnly && !showAll ? slots.filter(({key})=>['logo','website','youtube','banner'].includes(key)) : slots;
  const [savingHeader, setSavingHeader] = useState<HeaderSlot | null>(null);
  const [selectionError, setSelectionError] = useState('');
  async function chooseHeader(slot: HeaderSlot) {
    if (!onChooseHeader || savingHeader || !brand.art[slot]) return;
    setSelectionError('');
    setSavingHeader(slot);
    try {
      if (!await onChooseHeader(slot)) setSelectionError('Could not save the studio header. Please try again.');
    } catch {
      setSelectionError('Could not save the studio header. Please try again.');
    } finally {
      setSavingHeader(null);
    }
  }
  return <Card id="podcast-brand-assets" className="scroll-mt-5 border-slate-200 shadow-sm">
    <CardHeader><CardTitle className="flex items-center gap-2"><ImageIcon className="h-5 w-5 text-cyan-700" />Brand assets</CardTitle></CardHeader>
    <CardContent className="space-y-4">
      <p className="text-sm text-slate-600">Store a logo, cover, and channel artwork in one place. Choose any saved header for the studio without changing a public channel.</p>
      <div className="flex flex-wrap gap-2">
        {show.website && <Button asChild size="sm" variant="outline"><a href={show.website} target="_blank" rel="noreferrer">Public website <ExternalLink className="ml-2 h-3 w-3" /></a></Button>}
        {show.youtubeChannel && <Button asChild size="sm" variant="outline"><a href={show.youtubeChannel.url} target="_blank" rel="noreferrer">{show.youtubeChannel.handle} <ExternalLink className="ml-2 h-3 w-3" /></a></Button>}
        {show.key === 'genx-yurstory' && <Button asChild size="sm" variant="outline"><a href={genxWebsiteBanner} download="genx-yurstory-website-banner.webp">Download original website banner</a></Button>}
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {visibleSlots.map(({ key, label, detail }) => <div key={key} className="min-w-0 space-y-2 rounded-lg border border-slate-200 p-3">
          <h3 className="font-semibold">{label}</h3>
          {brand.art[key] ? <a href={brand.art[key]} target="_blank" rel="noreferrer"><img src={brand.art[key]} alt={show.name + ' ' + label.toLowerCase()} className="h-28 w-full rounded bg-slate-950 object-contain" /></a>
            : <p className="rounded border border-dashed border-slate-200 p-3 text-sm text-slate-600">No {label.toLowerCase()} yet.</p>}
          <p className="text-xs text-slate-600">{detail}</p>
          {key === 'website' && show.key === 'genx-yurstory' && !brand.uploaded.website && <p className="text-xs font-semibold">Original GenX website artwork</p>}
          {isHeader(key) && brand.art[key] && (brand.headerSlot === key && (brand.headerPinned || !canManage || !onChooseHeader)
            ? <p className="text-xs font-semibold text-emerald-800">Current studio header</p>
            : canManage && onChooseHeader && <Button type="button" size="sm" variant="outline"
              aria-label={'Use ' + label.toLowerCase() + ' as studio header'} disabled={Boolean(savingHeader)}
              onClick={() => void chooseHeader(key)}>{savingHeader === key ? 'Saving…' : 'Use as studio header'}</Button>)}
          {canManage && <label className="block text-xs font-semibold">
            {brand.uploading === key ? 'Uploading…' : brand.uploaded[key] ? 'Replace ' + label.toLowerCase() : 'Upload ' + label.toLowerCase()}
            <input type="file" accept="image/webp,image/png,image/jpeg" disabled={Boolean(brand.uploading)} className="mt-1 block w-full text-xs" onChange={(event) => {
              const file = event.currentTarget.files?.[0]; event.currentTarget.value = '';
              if (file) void brand.upload(key, file);
            }} />
          </label>}
        </div>)}
      </div>
      {starterOnly && <Button type="button" variant="ghost" size="sm" aria-expanded={showAll} onClick={()=>setShowAll((open)=>!open)}>{showAll ? 'Show fewer artwork slots' : 'More channel artwork'}</Button>}
      {selectionError && <p role="alert" className="text-sm text-rose-800">{selectionError}</p>}
      {brand.notice && <p role="status" className="text-sm text-emerald-800">{brand.notice}</p>}
      {brand.error && <p role="alert" className="text-sm text-rose-800">{brand.error}</p>}
    </CardContent>
  </Card>;
}
