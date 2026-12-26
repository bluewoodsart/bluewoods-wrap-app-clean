import { useCallback, useEffect, useRef, useState } from 'react';
import { Film, Image as ImageIcon, Loader2, Maximize2, Trash2, Upload } from 'lucide-react';
import { Upload as TusUpload } from 'tus-js-client';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { supabase } from '@/lib/supabase';
import { compactVideo } from './compactVideo';
import { removeIdeaMedia } from './podcastIdeaMediaDelete';

const BUCKET = 'bwb-podcast-assets';
const MAX_FILE_SIZE = 50 * 1024 * 1024;
const RESUMABLE_THRESHOLD = 6 * 1024 * 1024;
const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string;
const TUS_ENDPOINT = `${SUPABASE_URL.replace('.supabase.co', '.storage.supabase.co')}/storage/v1/upload/resumable`;

interface IdeaMedia {
  id: string;
  name: string;
  path: string;
  kind: 'photo' | 'video';
  signedUrl: string;
}

const cleanFileName = (name: string) => name
  .toLowerCase()
  .replace(/[^a-z0-9._-]+/g, '-')
  .replace(/-+/g, '-')
  .replace(/^-|-$/g, '');

const displayFileName = (name: string) => name.replace(/^[0-9a-f-]{36}-/i, '').replace(/[-_]+/g, ' ');

const mediaTypeForFile = (file: File) => {
  if (file.type.startsWith('image/') || file.type.startsWith('video/')) return file.type;
  const extension = file.name.split('.').pop()?.toLowerCase();
  return ({
    heic: 'image/heic',
    heif: 'image/heif',
    mov: 'video/quicktime',
    m4v: 'video/x-m4v',
    mp4: 'video/mp4',
    webm: 'video/webm',
  } as Record<string, string>)[extension || ''] || '';
};

const resumableUpload = async (file: File, path: string, contentType: string, onProgress: (progress: number) => void) => {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.access_token) throw new Error('Your session expired. Log in again before uploading.');

  await new Promise<void>((resolve, reject) => {
    const upload = new TusUpload(file, {
      endpoint: TUS_ENDPOINT,
      retryDelays: [0, 3000, 5000, 10000, 20000],
      headers: { authorization: `Bearer ${session.access_token}` },
      uploadDataDuringCreation: true,
      removeFingerprintOnSuccess: true,
      chunkSize: 6 * 1024 * 1024,
      metadata: {
        bucketName: BUCKET,
        objectName: path,
        contentType,
        cacheControl: '3600',
      },
      onError: reject,
      onProgress: (bytesUploaded, bytesTotal) => onProgress(Math.round((bytesUploaded / bytesTotal) * 100)),
      onSuccess: () => resolve(),
    });

    void upload.findPreviousUploads().then((previousUploads) => {
      if (previousUploads.length > 0) upload.resumeFromPreviousUpload(previousUploads[0]);
      upload.start();
    }).catch(reject);
  });
};

export const PodcastIdeaMediaTile = ({ item, canDelete, busy, deleting, onDelete }: {
  item: IdeaMedia; canDelete: boolean; busy: boolean; deleting: boolean; onDelete: (item: IdeaMedia) => void;
}) => (
  <div className="min-w-0 overflow-hidden rounded-lg border border-slate-200 bg-white">
    <Dialog>
      <DialogTrigger asChild>
        <button type="button" disabled={!item.signedUrl} className="group relative block w-full overflow-hidden bg-slate-950 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-cyan-500 disabled:opacity-60" aria-label={'Preview ' + displayFileName(item.name)} title={displayFileName(item.name)}>
          {item.kind === 'photo' ? (
            <img src={item.signedUrl || undefined} alt={displayFileName(item.name)} className="h-20 w-full object-cover transition group-hover:scale-105" loading="lazy" />
          ) : (
            <div className="flex h-20 items-center justify-center text-white"><Film className="h-7 w-7" /><span className="ml-2 text-xs font-black">Video</span></div>
          )}
          <span className="absolute right-1.5 top-1.5 rounded-full bg-black/70 p-1 text-white" aria-hidden="true"><Maximize2 className="h-3 w-3" /></span>
        </button>
      </DialogTrigger>
      <DialogContent className="w-[calc(100%-1rem)] max-w-3xl max-h-[90dvh] overflow-y-auto rounded-xl p-4 sm:p-6">
        <DialogHeader>
          <DialogTitle className="break-all pr-8">{displayFileName(item.name)}</DialogTitle>
          <DialogDescription>Preview this file without leaving your episode.</DialogDescription>
        </DialogHeader>
        {item.kind === 'video' ? (
          <video key={item.path} src={item.signedUrl} controls playsInline preload="metadata" className="max-h-[60dvh] w-full rounded-lg bg-slate-950 object-contain" aria-label={displayFileName(item.name)} />
        ) : (
          <img src={item.signedUrl} alt={displayFileName(item.name)} className="max-h-[60dvh] w-full rounded-lg bg-slate-950 object-contain" />
        )}
        <DialogClose asChild>
          <Button type="button" className="w-full">Back to podcast</Button>
        </DialogClose>
      </DialogContent>
    </Dialog>
    <p className="truncate px-2 py-1 text-xs text-slate-700" title={displayFileName(item.name)}>{displayFileName(item.name)}</p>
    {canDelete && <Button type="button" variant="ghost" size="sm" disabled={busy} className="h-9 w-full justify-center rounded-none border-t border-slate-200 text-red-700 hover:bg-red-50 hover:text-red-800" aria-label={'Delete ' + displayFileName(item.name)} onClick={() => onDelete(item)}>
      {deleting ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <Trash2 className="mr-1 h-4 w-4" />}
      {deleting ? 'Deleting…' : 'Delete'}
    </Button>}
  </div>
);

const PodcastIdeaMedia = ({ ideaId, ideaTitle, canDelete = false }: { ideaId: string; ideaTitle: string; canDelete?: boolean }) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [media, setMedia] = useState<IdeaMedia[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [compressing, setCompressing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [deletingPath, setDeletingPath] = useState<string | null>(null);
  const deletionLock = useRef(false);
  const [showAll, setShowAll] = useState(false);

  const loadMedia = useCallback(async () => {
    setLoading(true);
    try {
      const folders = [
        { name: 'photos', kind: 'photo' as const },
        { name: 'videos', kind: 'video' as const },
      ];
      const results = await Promise.all(folders.map(async ({ name, kind }) => {
        const folder = `ideas/${ideaId}/${name}`;
        const { data, error } = await supabase.storage.from(BUCKET).list(folder, {
          limit: 100,
          sortBy: { column: 'created_at', order: 'desc' },
        });
        if (error) throw error;
        return Promise.all((data ?? []).filter((file) => file.id).map(async (file) => {
          const path = `${folder}/${file.name}`;
          const { data: signed } = await supabase.storage.from(BUCKET).createSignedUrl(path, 3600);
          return { id: file.id || path, name: file.name, path, kind, signedUrl: signed?.signedUrl || '' };
        }));
      }));
      setMedia(results.flat());
    } finally { setLoading(false); }
  }, [ideaId]);

  useEffect(() => {
    void loadMedia().catch((error: unknown) => {
      setLoading(false);
      toast.error(error instanceof Error ? error.message : `Could not load media for ${ideaTitle}.`);
    });
  }, [ideaTitle, loadMedia]);

  const uploadFile = async (original: File) => {
    let file = original;
    let contentType = mediaTypeForFile(file);
    if (!contentType) throw new Error(`${file.name} is not a supported photo or video.`);
    setProgress(0);
    if (contentType.startsWith('video/') && file.size > RESUMABLE_THRESHOLD) {
      setCompressing(true);
      try {
        file = await compactVideo(original, MAX_FILE_SIZE, setProgress);
        if (file !== original) contentType = file.type;
      } catch (error) {
        if (original.size > MAX_FILE_SIZE) {
          throw new Error(`Could not fit ${original.name} into 50 MB. Try a shorter MP4. ${error instanceof Error ? error.message : ''}`);
        }
        toast.info('Compression unavailable. Uploading the original within the size limit.');
      } finally {
        setCompressing(false);
        setProgress(0);
      }
    }
    if (file.size > MAX_FILE_SIZE) throw new Error(`${file.name} still exceeds 50 MB. Choose a smaller file.`);

    const kind = contentType.startsWith('video/') ? 'videos' : 'photos';
    const path = `ideas/${ideaId}/${kind}/${crypto.randomUUID()}-${cleanFileName(file.name) || 'media-file'}`;
    if (file.size > RESUMABLE_THRESHOLD) {
      await resumableUpload(file, path, contentType, setProgress);
      return;
    }

    const { error } = await supabase.storage.from(BUCKET).upload(path, file, {
      contentType,
      cacheControl: '3600',
      upsert: false,
    });
    if (error) throw error;
    setProgress(100);
  };

  const handleFiles = async (event: React.ChangeEvent<HTMLInputElement>) => {
    if (deletionLock.current) return;
    const files = Array.from(event.target.files ?? []);
    event.target.value = '';
    if (files.length === 0) return;

    setUploading(true);
    setProgress(0);
    try {
      for (const file of files) await uploadFile(file);
      toast.success(`${files.length} ${files.length === 1 ? 'file' : 'files'} added to ${ideaTitle}.`);
      await loadMedia();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'The media could not be uploaded.');
    } finally {
      setUploading(false);
      setProgress(0);
    }
  };

  const deleteFile = async (item: IdeaMedia) => {
    if (!canDelete || uploading || deletionLock.current) return;
    deletionLock.current = true;
    setDeletingPath(item.path);
    try {
      const removed = await removeIdeaMedia(ideaId, item, canDelete, (message) => window.confirm(message),
        (paths) => supabase.storage.from(BUCKET).remove(paths));
      if (!removed) return;
      setMedia((previous) => previous.filter((entry) => entry.path !== item.path));
      toast.success(`${displayFileName(item.name)} deleted from this idea.`);
      try { await loadMedia(); }
      catch { toast.error('File deleted, but the media folder could not refresh. Reload the page to check the count.'); }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'The media could not be deleted.');
    } finally {
      deletionLock.current = false;
      setDeletingPath(null);
    }
  };

  const photos = media.filter((item) => item.kind === 'photo');
  const videos = media.filter((item) => item.kind === 'video');

  return (
    <div className="mt-4 border-t border-slate-200 pt-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-black uppercase tracking-wide text-slate-500">Idea media folder</p>
          <div className="mt-1 flex gap-3 text-xs font-bold text-slate-700">
            <span className="flex items-center gap-1"><ImageIcon className="h-3.5 w-3.5" />{photos.length} photos</span>
            <span className="flex items-center gap-1"><Film className="h-3.5 w-3.5" />{videos.length} videos</span>
          </div>
        </div>
        <input ref={inputRef} type="file" accept="image/*,video/*,.heic,.heif,.mov,.m4v" multiple className="hidden" onChange={(event) => void handleFiles(event)} />
        <Button size="sm" variant="outline" onClick={() => inputRef.current?.click()} disabled={uploading || deletingPath !== null}>
          {uploading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Upload className="mr-2 h-4 w-4" />}
          {uploading ? `${compressing ? 'Compressing' : 'Uploading'} ${progress}%` : 'Add photos or videos'}
        </Button>
      </div>

      {loading && <div className="mt-3 flex items-center gap-2 text-xs font-semibold text-slate-500"><Loader2 className="h-3.5 w-3.5 animate-spin" />Loading media...</div>}
      {!loading && media.length === 0 && <p className="mt-3 rounded-lg border border-dashed border-slate-300 bg-white/70 p-3 text-xs text-slate-500">No files yet. Add field photos, interview clips, old pictures, releases, or supporting footage here.</p>}
      {!loading && media.length > 0 && (
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {(showAll ? media : media.slice(0, 8)).map((item) => (
            <PodcastIdeaMediaTile key={item.id} item={item} canDelete={canDelete} busy={uploading || deletingPath !== null} deleting={deletingPath === item.path} onDelete={(file) => void deleteFile(file)} />
          ))}
        </div>
      )}
      {!loading && media.length > 8 && <div className="mt-2 text-right"><Button type="button" variant="ghost" size="sm" onClick={() => setShowAll((value) => !value)}>{showAll ? 'Show fewer' : `Show all ${media.length} files`}</Button></div>}
    </div>
  );
};

export default PodcastIdeaMedia;
