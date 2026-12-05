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
const slots = [
  { key: 'banner', label: 'Studio banner', detail: 'Wide artwork shown at the top of this studio.' },
  { key: 'cover', label: 'Podcast cover', detail: 'Square artwork for the show’s cover.' },
  { key: 'logo', label: 'Show logo', detail: 'The mark for this show’s graphics.' },
] as const;
type Slot = typeof slots[number]['key'];
type Art = Partial<Record<Slot, string>>;
type UploadedArt = { showKey: string; art: Art };

export function usePodcastBrand(showKey: string, canManage: boolean) {
  const [uploaded, setUploaded] = useState<UploadedArt | null>(null);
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
      } catch { if (active) setError('Could not load uploaded artwork.'); }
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
      setNotice('Saved to this studio. Your public website and YouTube channel were not changed.');
    } catch { setError('Could not save the image. Please try again.'); }
    finally { setUploading(null); }
  }

  const builtIn: Art = showKey === 'genx-yurstory' ? { banner: genxWebsiteBanner } :
    showKey === 'breakout' ? { logo: '/bwb-bluewoods-logo.png' } : {};
  const validUpload = canManage && uploaded?.showKey === showKey ? uploaded.art : {};
  return { art: { ...builtIn, ...validUpload }, uploaded: validUpload, uploading, error, notice, upload };
}

export default function PodcastBrandAssets({ show, canManage, brand }: {
  show: PodcastShow; canManage: boolean; brand: ReturnType<typeof usePodcastBrand>;
}) {
  return <Card id="podcast-brand-assets" className="scroll-mt-5 border-slate-200 shadow-sm">
    <CardHeader><CardTitle className="flex items-center gap-2"><ImageIcon className="h-5 w-5 text-cyan-700" />Brand assets</CardTitle></CardHeader>
    <CardContent className="space-y-4">
      <p className="text-sm text-slate-600">Keep this show’s banner, cover, and logo together. Uploaded artwork changes this studio only.</p>
      <div className="flex flex-wrap gap-2">
        {show.website && <Button asChild size="sm" variant="outline"><a href={show.website} target="_blank" rel="noreferrer">Public website <ExternalLink className="ml-2 h-3 w-3" /></a></Button>}
        {show.youtubeChannel && <Button asChild size="sm" variant="outline"><a href={show.youtubeChannel.url} target="_blank" rel="noreferrer">{show.youtubeChannel.handle} <ExternalLink className="ml-2 h-3 w-3" /></a></Button>}
        {show.key === 'genx-yurstory' && <Button asChild size="sm" variant="outline"><a href={genxWebsiteBanner} download="genx-yurstory-website-banner.webp">Download original website banner</a></Button>}
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {slots.map(({ key, label, detail }) => <div key={key} className="min-w-0 space-y-2 rounded-lg border border-slate-200 p-3">
          <h3 className="font-semibold">{label}</h3>
          {brand.art[key] ? <a href={brand.art[key]} target="_blank" rel="noreferrer"><img src={brand.art[key]} alt={show.name + ' ' + label.toLowerCase()} className="h-28 w-full rounded bg-slate-950 object-contain" /></a>
            : <p className="rounded border border-dashed border-slate-200 p-3 text-sm text-slate-600">No {label.toLowerCase()} yet.</p>}
          <p className="text-xs text-slate-600">{detail}</p>
          {key === 'banner' && show.key === 'genx-yurstory' && !brand.uploaded.banner && <p className="text-xs font-semibold">Original GenX website artwork</p>}
          {canManage && <label className="block text-xs font-semibold">
            {brand.uploading === key ? 'Uploading…' : brand.uploaded[key] ? 'Replace ' + label.toLowerCase() : 'Upload ' + label.toLowerCase()}
            <input type="file" accept="image/webp,image/png,image/jpeg" disabled={Boolean(brand.uploading)} className="mt-1 block w-full text-xs" onChange={(event) => {
              const file = event.currentTarget.files?.[0]; event.currentTarget.value = '';
              if (file) void brand.upload(key, file);
            }} />
          </label>}
        </div>)}
      </div>
      {brand.notice && <p role="status" className="text-sm text-emerald-800">{brand.notice}</p>}
      {brand.error && <p role="alert" className="text-sm text-rose-800">{brand.error}</p>}
    </CardContent>
  </Card>;
}
