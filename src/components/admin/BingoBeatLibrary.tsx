import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { supabase } from '@/lib/supabase';
import { bingoClipType, bingoGuessMatches, bingoPrivateBucket, bingoTestWave } from './bingoAudio';
import BingoBeatRecorder from './BingoBeatRecorder';

type Song = { id: string; title: string; artist: string; audio_path: string; source_note: string };
const columns = 'id,title,artist,audio_path,source_note';

export default function BingoBeatLibrary({ ownerId }: { ownerId: string }) {
  const [title, setTitle] = useState('');
  const [artist, setArtist] = useState('');
  const [source, setSource] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [recordingBusy, setRecordingBusy] = useState(false);
  const [songs, setSongs] = useState<Song[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [revision, setRevision] = useState(0);
  const [saving, setSaving] = useState(false);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [playback, setPlayback] = useState<{ song: Song; url: string } | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [guess, setGuess] = useState('');
  const [editing, setEditing] = useState<{ id: string; title: string; artist: string } | null>(null);
  const [editingBusy, setEditingBusy] = useState(false);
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
    setSource('Generated one-second test tone; no song recording.');
    setError(''); setNotice('Test tone loaded. Click Save private clip.');
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saveLock.current || !file || recordingBusy) return;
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
      setTitle(''); setArtist(''); setSource(''); setFile(null);
      if (input.current) input.current.value = '';
      setNotice('Private clip saved. You can open the guessing round or set the answer below.');
    } catch (err) {
      setError(err instanceof Error ? err.message : uploaded ? 'The song save could not be confirmed. Refresh the list.' : 'Could not upload this clip.');
    } finally {
      saveLock.current = false; setSaving(false);
    }
  }

  async function openPreview(song: Song) {
    const job = ++generation.current;
    if (url.current) { URL.revokeObjectURL(url.current); url.current = ''; }
    setPlayback(null); setGuess(''); setRevealed(false); setError(''); setPreviewLoading(true);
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

  async function saveAnswer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editing || editingBusy) return;
    setEditingBusy(true); setError('');
    try {
      const result = await supabase.from('bwb_bingo_song_drafts')
        .update({ title: editing.title.trim(), artist: editing.artist.trim() })
        .eq('id', editing.id).select('id').single();
      if (result.error || !result.data) throw new Error();
      setEditing(null); setRevision(n => n + 1);
      setNotice('Answer saved.');
    } catch { setError('Could not save the answer. Please try again.'); }
    finally { setEditingBusy(false); }
  }

  function returnToLibrary() {
    if (url.current) { URL.revokeObjectURL(url.current); url.current = ''; }
    setPlayback(null); setError('');
  }

  if (playback) return (
    <Card>
      <CardHeader>
        <p className="text-xs font-semibold uppercase tracking-wide text-violet-700">Private guess round</p>
        <CardTitle>Guess the song</CardTitle>
        <p className="text-sm text-slate-600">Play the clip and enter your guess before you reveal the answer.</p>
      </CardHeader>
      <CardContent className="space-y-4">
        <audio controls preload="metadata" src={playback.url} aria-label="Private mystery clip"
          onError={() => setError('This browser could not play the clip. Try an MP3 or WAV as a fallback.')} className="w-full max-w-md" />
        {error && <p role="alert" className="text-sm text-red-800">{error}</p>}
        <form className="space-y-3" onSubmit={event => { event.preventDefault(); if (guess.trim()) setRevealed(true); }}>
          <label className="block text-sm font-medium">Your guess
            <Input autoComplete="off" maxLength={160} value={guess} onChange={event => setGuess(event.target.value)} disabled={revealed} />
          </label>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={revealed || !guess.trim()}>Check guess and reveal</Button>
            <Button type="button" variant="outline" onClick={returnToLibrary}>Back to song library</Button>
          </div>
        </form>
        {revealed && <div role="status" className="break-words rounded-md border p-3">
          {playback.song.title ? <>
            <p className="font-semibold">{bingoGuessMatches(guess, playback.song.title) ? 'Correct!' : 'Not quite.'}</p>
            <p>Answer: {playback.song.title}{playback.song.artist ? ' by ' + playback.song.artist : ''}</p>
          </> : <p>No answer has been set. Your guess was “{guess.trim()}.” Go back and choose Set answer to add a title.</p>}
        </div>}
      </CardContent>
    </Card>
  );

  return (
    <section className="space-y-4" aria-label="BingoBeat Song Library">
      <Card>
        <CardHeader>
          <p className="text-xs font-semibold uppercase tracking-wide text-violet-700">Owner only · Private test</p>
          <CardTitle>BingoBeat Song Library</CardTitle>
          <p className="text-sm text-slate-600">Record or upload the clip first. Title, artist and notes can wait. Nothing here goes to the public game.</p>
        </CardHeader>
        <CardContent>
          <form className="space-y-4" onSubmit={save}>
            <fieldset disabled={saving} className="space-y-4">
              <div className="space-y-3 rounded-md border p-3">
                <BingoBeatRecorder onBusy={setRecordingBusy} onFile={recorded => {
                  if (input.current) input.current.value = '';
                  setFile(recorded); setNotice('Recording ready. Click Save private clip.'); setError('');
                }} />
                <label className="block text-sm font-medium">Or upload audio (MP3, WAV, M4A, WebM or Ogg, up to 25 MB)
                  <Input ref={input} type="file" disabled={recordingBusy} accept=".mp3,.wav,.m4a,.webm,.ogg,audio/*"
                    onChange={event => { setFile(event.target.files?.[0] ?? null); setNotice(''); setError(''); }} />
                </label>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-sm font-medium">Song title (optional)<Input maxLength={160} value={title} onChange={event => setTitle(event.target.value)} /></label>
                <label className="block text-sm font-medium">Artist (optional)<Input maxLength={160} value={artist} onChange={event => setArtist(event.target.value)} /></label>
              </div>
              <label className="block text-sm font-medium">Source or rights note (optional)<Input maxLength={500} value={source} onChange={event => setSource(event.target.value)} /></label>
              {file && <p className="break-all text-sm">Selected: {file.name}</p>}
              <p className="text-xs text-slate-600">By saving, you confirm that you have permission to store and use this audio for the private test.</p>
              <div className="flex flex-wrap gap-2">
                <Button type="submit" disabled={!file || saving || recordingBusy}>{saving ? 'Saving…' : 'Save private clip'}</Button>
                <Button variant="outline" type="button" disabled={recordingBusy} onClick={testTone}>Use sample test tone</Button>
              </div>
            </fieldset>
            {notice && <p role="status" className="text-sm text-emerald-800">{notice}</p>}
          </form>
        </CardContent>
      </Card>
      {error && <p role="alert" className="rounded-md bg-red-50 p-3 text-sm text-red-900">{error}</p>}
      {previewLoading && <p role="status" className="text-sm">Opening private clip…</p>}
      <Card><CardHeader><CardTitle>Saved private songs</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          {loading && <p role="status" className="text-sm">Loading saved songs…</p>}
          {loadFailed && <p role="alert" className="text-sm">Could not load your songs. <button className="underline" type="button" onClick={() => setRevision(n => n + 1)}>Retry</button></p>}
          {!loading && !loadFailed && !songs.length && <p className="text-sm text-slate-600">No private songs yet. Try the sample tone above.</p>}
          {!loadFailed && songs.map(song => (
            <div key={song.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-3">
              <div className="min-w-0 break-words"><p className="font-medium">{song.title || "Untitled clip"}</p>{song.artist && <p className="text-sm text-slate-600">{song.artist}</p>}{song.source_note && <p className="text-xs text-slate-600">{song.source_note}</p>}</div>
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" size="sm" type="button" disabled={recordingBusy} onClick={() => void openPreview(song)}>Play and guess</Button>
                <Button variant="outline" size="sm" type="button" disabled={editingBusy}
                  onClick={() => setEditing({ id: song.id, title: song.title, artist: song.artist })}>{song.title ? 'Edit answer' : 'Set answer'}</Button>
              </div>
              {editing?.id === song.id && <form className="w-full space-y-2" onSubmit={saveAnswer}>
                <label className="block text-sm font-medium">Answer title<Input maxLength={160} value={editing.title} onChange={event => setEditing({ ...editing, title: event.target.value })} /></label>
                <label className="block text-sm font-medium">Answer artist (optional)<Input maxLength={160} value={editing.artist} onChange={event => setEditing({ ...editing, artist: event.target.value })} /></label>
                <div className="flex gap-2"><Button type="submit" disabled={editingBusy}>Save answer</Button><Button type="button" variant="outline" disabled={editingBusy} onClick={() => setEditing(null)}>Cancel</Button></div>
              </form>}
            </div>
          ))}
        </CardContent></Card>
    </section>
  );
}
