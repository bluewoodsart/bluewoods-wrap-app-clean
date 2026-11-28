import { FormEvent, useCallback, useEffect, useState } from 'react';
import { Loader2, RefreshCw, Radio, Users, Inbox, Clapperboard, ListTodo, Handshake, Vote, Mail, Plus } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

type Row = Record<string, unknown>;
type Section = 'overview' | 'stories' | 'people' | 'episodes' | 'tasks' | 'deals' | 'audience' | 'voting';
const NAV: {key: Section; label: string; icon: typeof Radio}[] = [
  {key:'overview',label:'Overview',icon:Radio},{key:'stories',label:'Story inbox',icon:Inbox},
  {key:'people',label:'People',icon:Users},{key:'episodes',label:'Episodes',icon:Clapperboard},
  {key:'tasks',label:'Tasks',icon:ListTodo},{key:'deals',label:'Contracts',icon:Handshake},
  {key:'audience',label:'Audience',icon:Mail},{key:'voting',label:'Voting',icon:Vote}
];
const TABLES = {
  stories:'genx_story_submissions', people:'bwb_podcast_people', episodes:'genx_show_episodes',
  tasks:'genx_show_tasks', deals:'bwb_podcast_deals', audience:'genx_email_subscribers', voting:'genx_voting_rounds'
} as const;
const formatDate = (value: unknown) => value ? new Date(String(value)).toLocaleDateString() : '—';
const showText = (value: unknown) => value == null ? '—' : String(value);
const fields: Record<string,string[]> = {
  stories:['title','name','email','status','created_at'],
  people:['display_name','email','organization','created_at'],
  episodes:['title','stage','guest_name','focus_theme','created_at'],
  tasks:['title','status','category','due_at'],
  deals:['title','deal_type','stage','amount_cents','created_at'],
  audience:['email','created_at'],
  voting:['title','status','starts_at','ends_at']
};
const header: Record<string,string> = {
  title:'Title',name:'Name',email:'Email',status:'Status',created_at:'Created',
  display_name:'Contact',organization:'Organization',stage:'Stage',guest_name:'Guest',
  focus_theme:'Theme',category:'Category',due_at:'Due',deal_type:'Type',
  amount_cents:'Amount',starts_at:'Starts',ends_at:'Ends'
};

export default function PodcastCentralWorkspace() {
  const [section,setSection] = useState<Section>('overview');
  const [showId,setShowId] = useState<string|null>(null);
  const [rows,setRows] = useState<Record<string,Row[]>>({});
  const [loading,setLoading] = useState(false);
  const [error,setError] = useState('');
  const [busy,setBusy] = useState(false);
  const [formTitle,setFormTitle] = useState('');
  const [formExtra,setFormExtra] = useState('');
  const [notice,setNotice] = useState('');

  const load = useCallback(async () => {
    setLoading(true);setError('');
    const show = await supabase.from('bwb_podcast_shows').select('id,name,show_key').eq('show_key','genx-yurstory').maybeSingle();
    if(show.error || !show.data) {
      setShowId(null);setError(show.error?.message || 'GenX YurStory is not registered in this Supabase environment.');setLoading(false);return;
    }
    const sid = String(show.data.id); setShowId(sid);
    const requests = await Promise.all(Object.entries(TABLES).map(async ([key,table]) => {
      const request = supabase.from(table).select('*').order('created_at',{ascending:false}).limit(100);
      if(['episodes','tasks','deals','voting'].includes(key)) request.eq('show_id',sid);
      const result = await request;
      return {key,data:(result.data??[]) as Row[],error:result.error?.message};
    }));
    const failed = requests.filter(x=>x.error);
    setRows(Object.fromEntries(requests.map(x=>[x.key,x.data])));
    setError(failed.map(x=>x.key+': '+x.error).join(' | '));
    setLoading(false);
  },[]);
  useEffect(()=>{void load();},[load]);

  async function create(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if(!showId || !formTitle.trim() || !['people','episodes','tasks','deals'].includes(section)) return;
    setBusy(true);setNotice('');
    let table:string;
    let payload:Record<string,unknown>;
    if(section==='people') {table='bwb_podcast_people';payload={display_name:formTitle.trim(),email:formExtra.trim()||null};}
    else if(section==='episodes') {table='genx_show_episodes';payload={show_id:showId,title:formTitle.trim(),stage:'idea',summary:formExtra.trim()||null};}
    else if(section==='tasks') {table='genx_show_tasks';payload={show_id:showId,title:formTitle.trim(),status:'todo',notes:formExtra.trim()||null};}
    else {table='bwb_podcast_deals';payload={show_id:showId,title:formTitle.trim(),deal_type:'sponsorship',stage:'draft',terms:formExtra.trim()||null};}
    const result = await supabase.from(table).insert(payload);
    if(result.error) setNotice('Could not save: '+result.error.message);
    else {setFormTitle('');setFormExtra('');setNotice('Saved.');await load();}
    setBusy(false);
  }

  const counts=Object.fromEntries(Object.keys(TABLES).map(k=>[k,rows[k]?.length??0]));
  const current=section==='overview' ? [] : (rows[section]??[]);
  const addable=['people','episodes','tasks','deals'].includes(section);
  return <div className="space-y-5">
    <div className="flex flex-col gap-3 rounded-xl bg-slate-950 p-6 text-white sm:flex-row sm:items-center sm:justify-between">
      <div><p className="text-xs font-bold uppercase tracking-widest text-rose-300">BWB / Podcast Central</p>
        <h2 className="mt-1 text-3xl font-black">GenX YurStory</h2>
        <p className="mt-1 text-sm text-slate-300">Your private show production headquarters. Story pitches are unpublished until approved.</p></div>
      <Button variant="secondary" onClick={()=>void load()} disabled={loading}><RefreshCw className="mr-2 h-4 w-4"/>Refresh</Button>
    </div>
    <div className="flex flex-wrap gap-2" role="navigation" aria-label="Podcast Central sections">
      {NAV.map(({key,label,icon:Icon})=><Button key={key} size="sm" variant={section===key?'default':'outline'} onClick={()=>{setSection(key);setNotice('');setFormTitle('');setFormExtra('');}}>
        <Icon className="mr-2 h-4 w-4"/>{label}</Button>)}
    </div>
    {loading&&<p role="status" className="flex items-center gap-2 text-sm text-slate-600"><Loader2 className="h-4 w-4 animate-spin"/>Loading Podcast Central...</p>}
    {error&&<div role="alert" className="rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error}</div>}
    {section==='overview'&&<div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {NAV.filter(n=>n.key!=='overview').map(n=><Card key={n.key} className="cursor-pointer" onClick={()=>setSection(n.key)}>
        <CardHeader className="pb-1"><CardTitle className="text-sm text-slate-600">{n.label}</CardTitle></CardHeader>
        <CardContent><p className="text-3xl font-black">{counts[n.key]}</p><p className="mt-1 text-xs text-slate-400">Showing latest 100</p></CardContent>
      </Card>)}
      <div className="col-span-2 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 lg:col-span-4">
        Weekly voting, email delivery and public episode publishing require additional server-side workflows. The data shown here is private production information.
      </div>
    </div>}
    {section!=='overview'&&<Card>
      <CardHeader><CardTitle>{NAV.find(x=>x.key===section)?.label} <span className="text-sm font-normal text-slate-500">({current.length} showing)</span></CardTitle></CardHeader>
      <CardContent className="space-y-5">
        {addable&&<form onSubmit={create} className="grid gap-3 rounded-lg border bg-slate-50 p-4 sm:grid-cols-[1fr_1fr_auto]">
          <label className="text-xs font-semibold text-slate-600">{section==='people'?'Name':section==='tasks'?'Task title':section==='episodes'?'Episode title':'Deal title'}
            <input required maxLength={160} value={formTitle} onChange={e=>setFormTitle(e.target.value)} className="mt-1 w-full rounded-md border bg-white p-2 text-sm text-slate-900" placeholder="Enter title or name"/></label>
          <label className="text-xs font-semibold text-slate-600">{section==='people'?'Email (optional)':'Notes (optional)'}
            <input type={section==='people'?'email':'text'} maxLength={1500} value={formExtra} onChange={e=>setFormExtra(e.target.value)} className="mt-1 w-full rounded-md border bg-white p-2 text-sm text-slate-900" placeholder="Optional details"/></label>
          <Button disabled={busy||!showId} type="submit" className="self-end"><Plus className="mr-1 h-4 w-4"/>{busy?'Saving':'Add'}</Button>
        </form>}
        {notice&&<p role="status" className="text-sm text-slate-600">{notice}</p>}
        {current.length===0?<p className="rounded-lg border border-dashed p-8 text-center text-sm text-slate-500">No records yet.</p>:
          <div className="overflow-x-auto"><table className="w-full min-w-[630px] text-left text-sm">
            <thead><tr>{fields[section].map(key=><th key={key} className="border-b p-3 text-xs uppercase tracking-wide text-slate-500">{header[key]??key}</th>)}</tr></thead>
            <tbody>{current.map((row,i)=><tr key={String(row.id??i)} className="border-b last:border-0">
              {fields[section].map(key=><td key={key} className="max-w-[300px] truncate p-3" title={showText(row[key])}>{key.endsWith('_at')||key==='due_at'?formatDate(row[key]):key==='amount_cents'&&typeof row[key]==='number'?('$'+((row[key] as number)/100).toFixed(2)):showText(row[key])}</td>)}
            </tr>)}</tbody>
          </table></div>}
        {section==='stories'&&current.length>0&&<div className="rounded-lg bg-amber-50 p-3 text-sm text-amber-950">Full submitted story text stays in the database. Editing, moderation and publication approval controls will be added next.</div>}
      </CardContent>
    </Card>}
  </div>;
}
