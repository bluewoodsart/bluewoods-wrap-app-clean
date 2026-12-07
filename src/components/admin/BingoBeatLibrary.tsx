import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { supabase } from '@/lib/supabase';
import { bingoClipType, bingoPrivateBucket, bingoTestWave } from './bingoAudio';

type Song = { id: string; title: string; artist: string; audio_path: string; source_note: string };
const columns = 'id,title,artist,audio_path,source_note';

export default function BingoBeatLibrary({ ownerId }: { ownerId: string }) {
  const [title, setTitle] = useState('');
  const [artist, setArtist] = useState('');
  const [source, setSource] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [rights, setRights] = useState(false);
  const [songs, setSongs] = useState<Song[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [revision, setRevision] = useState(0);
  const [saving, setSaving] = useState(false);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [playback, setPlayback] = useState<{ song: Song; url: string } | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const url = useRef('');
  const generation = useRef(0);
  const saveLock = useRef(false);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true); setLoadFailed(false);
      try {
        const result = await supabase.from('bwb_bingo_song_drafts').select(columns)
          .order('created_at', { ascending: false });
        if (result.error) throw result.error;
        if (active) setSongs(result.data ?? []);
      } catch {
        if (active) setLoadFailed(true);
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => { active = false; };
  }, [ownerId, revision]);

  useEffect(() => () => {
    generation.current++;
    if (url.current) URL.revokeObjectURL(url.current);
  }, []);

  function testTone() {
    if (input.current) input.current.value = '';
    setFile(new File([bingoTestWave()], 'bingobeat-test-tone.wav', { type: 'audio/wav' }));
    setTitle('BingoBeat test tone'); setArtist('BWB test audio');
    setSource('Generated one-second test tone; no song recording.'); setRights(true);
    setError(''); setNotice('Test tone loaded. Click Save private song.');
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saveLock.current || !file || !title.trim() || !rights) return;
    setError(''); setNotice('');
    saveLock.current = true; setSaving(true);
    let uploaded = false;
    try {
      const { mime, extension } = bingoClipType(file.name, file.size);
      const id = crypto.randomUUID();
      const path = ownerId + '/' + id + '.' + extension;
      const result = await supabase.storage.from(bingoPrivateBucket)
        .upload(path, file, { contentType: mime, upsert: false });
      if (result.error) throw new Error('Upload failed. Your form is still here; try again.');
      uploaded = true;
      const record = await supabase.from('bwb_bingo_song_drafts').insert({
        id, title: title.trim(), artist: artist.trim(), audio_path: path,
        source_note: source.trim(), rights_confirmed: true,
      }).select(columns).single();
      if (record.error || !record.data) throw new Error('The clip uploaded privately, but the song could not be confirmed. Refresh the list before trying again.');
      setRevision(n => n + 1);
      setTitle(''); setArtist(''); setSource(''); setRights(false); setFile(null);
      if (input.current) input.current.value = '';
      setNotice('Private song saved. Refresh this page, then open its playback test.');
    } catch (err) {
      setError(err instanceof Error ? err.message : uploaded ? 'The song save could not be confirmed. Refresh the list.' : 'Could not upload this clip.');
    } finally {
      saveLock.current = false; setSaving(false);
    }
  }

  async function openPreview(song: Song) {
    const job = ++generation.current;
    if (url.current) { URL.revokeObjectURL(url.current); url.current = ''; }
    setPlayback(null); setRevealed(false); setError(''); setPreviewLoading(true);
    try {
      const result = await supabase.storage.from(bingoPrivateBucket).download(song.audio_path);
      if (job !== generation.current) return;
      if (result.error || !result.data) throw new Error('Could not open this private clip.');
      url.current = URL.createObjectURL(result.data);
      setPlayback({ song, url: url.current });
    } catch {
      if (job === generation.current) setError('Could not open this private clip. Try again.');
    } finally {
      if (job === generation.current) setPreviewLoading(false);
    }
  }

  return (
    <section className="space-y-4" aria-label="BingoBeat Song Library">
      <Card>
        <CardHeader>
          <p className="text-xs font-semibold uppercase tracking-wide text-violet-700">Owner only · Private test</p>
          <CardTitle>BingoBeat Song Library</CardTitle>
          <p className="text-sm text-slate-600">Add a song title and a clip you have permission to use. Saved songs are not connected to the public game.</p>
        </CardHeader>
        <CardContent>
          <form className="space-y-4" onSubmit={save}>
            <fieldset disabled={saving} className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-sm font-medium">Song title<Input required maxLength={160} value={title} onChange={event => setTitle(event.target.value)} /></label>
                <label className="block text-sm font-medium">Artist (optional)<Input maxLength={160} value={artist} onChange={event => setArtist(event.target.value)} /></label>
              </div>
              <label className="block text-sm font-medium">Source or rights note (optional)<Input maxLength={500} value={source} onChange={event => setSource(event.target.value)} /></label>
              <label className="block text-sm font-medium">Audio clip (MP3, WAV or M4A, up to 25 MB)
                <Input ref={input} type="file" accept=".mp3,.wav,.m4a,audio/mpeg,audio/wav,audio/mp4"
                  onChange={event => { setFile(event.target.files?.[0] ?? null); setRights(false); setNotice(''); setError(''); }} />
              </label>
              {file && <p className="break-all text-sm">Selected: {file.name}</p>}
              <label className="flex items-start gap-2 text-sm"><input className="mt-1" type="checkbox" checked={rights} onChange={event => setRights(event.target.checked)} /> I have permission to store and use this audio for this test.</label>
              <div className="flex flex-wrap gap-2">
                <Button type="submit" disabled={!title.trim() || !file || !rights || saving}>{saving ? 'Saving…' : 'Save private song'}</Button>
                <Button variant="outline" type="button" onClick={testTone}>Use sample test tone</Button>
              </div>
            </fieldset>
            {notice && <p role="status" className="text-sm text-emerald-800">{notice}</p>}
          </form>
        </CardContent>
      </Card>
      {error && <p role="alert" className="rounded-md bg-red-50 p-3 text-sm text-red-900">{error}</p>}
      {previewLoading && <p role="status" className="text-sm">Opening private clip…</p>}
      {playback && <Card><CardHeader><CardTitle>Private mystery clip</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          {/* The player shows the answer only after Reveal. The owner list below is not a player screen. */}
          <audio controls preload="metadata" src={playback.url} aria-label="Private mystery clip"
            onError={() => setError('This browser could not play the file. Try an MP3 or WAV clip.')} className="w-full max-w-md" />
          <Button type="button" variant="outline" onClick={() => setRevealed(true)} disabled={revealed}>Reveal answer</Button>
          {revealed && <p role="status" className="break-words font-medium">{playback.song.title}{playback.song.artist ? ' by ' + playback.song.artist : ''}</p>}
        </CardContent></Card>}
      <Card><CardHeader><CardTitle>Saved private songs</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          {loading && <p role="status" className="text-sm">Loading saved songs…</p>}
          {loadFailed && <p role="alert" className="text-sm">Could not load your songs. <button className="underline" type="button" onClick={() => setRevision(n => n + 1)}>Retry</button></p>}
          {!loading && !loadFailed && !songs.length && <p className="text-sm text-slate-600">No private songs yet. Try the sample tone above.</p>}
          {!loadFailed && songs.map(song => (
            <div key={song.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-3">
              <div className="min-w-0 break-words"><p className="font-medium">{song.title}</p>{song.artist && <p className="text-sm text-slate-600">{song.artist}</p>}{song.source_note && <p className="text-xs text-slate-600">{song.source_note}</p>}</div>
              <Button variant="outline" size="sm" type="button" onClick={() => void openPreview(song)} aria-label={'Open playback test for ' + song.title}>Open playback test</Button>
            </div>
          ))}
        </CardContent></Card>
    </section>
  );
}
