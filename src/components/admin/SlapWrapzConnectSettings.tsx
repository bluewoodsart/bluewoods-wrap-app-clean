import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { supabase } from '@/lib/supabase';
import { approvedShopContact, connectChannels, connectEditorLinks, normalizeConnectPhone, normalizeConnectUrl, readConnectSettings, type ConnectLink, type ConnectSettings } from '@/lib/slapWrapzConnect';

const settingsTable = 'bwb_connect_settings';

export function SlapWrapzConnectSettings() {
  const [value, setValue] = useState<ConnectSettings>({ ...approvedShopContact, links: connectEditorLinks(approvedShopContact.links) });
  const [loading, setLoading] = useState(true);
  const [ready, setReady] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const { data, error } = await supabase.from(settingsTable).select('phone,sms_enabled,links').eq('id', 1).single();
        if (!active) return;
        if (error || !data) setNotice('Could not load the owner settings. Refresh before making changes.');
        else {
          const saved = readConnectSettings(data);
          setValue({ ...saved, links: connectEditorLinks(saved.links) });
          setReady(true);
        }
      } catch {
        if (active) setNotice('Could not load the owner settings. Refresh before making changes.');
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => { active = false; };
  }, []);

  function editLink(id: ConnectLink['id'], patch: Partial<ConnectLink>) {
    setNotice('');
    setValue(current => ({ ...current, links: current.links.map(link => link.id === id ? { ...link, ...patch } : link) }));
  }

  function move(index: number, direction: -1 | 1) {
    setNotice('');
    setValue(current => {
      const links = [...current.links];
      if (!links[index + direction]) return current;
      [links[index], links[index + direction]] = [links[index + direction], links[index]];
      return { ...current, links };
    });
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (!ready || saving) return;
    const phone = normalizeConnectPhone(value.phone);
    if (!phone) return setNotice('Enter the public shop phone number, including the area code.');
    const links: ConnectLink[] = [];
    for (const link of value.links) {
      if (!link.url.trim() && !link.enabled) continue;
      const url = normalizeConnectUrl(link.id, link.url);
      if (!url) return setNotice('Enter a valid ' + connectChannels.find(channel => channel.id === link.id)?.label + ' link starting with https://, or clear it and switch it off.');
      links.push({ ...link, url });
    }
    setSaving(true);
    setNotice('');
    try {
      const { data, error } = await supabase.from(settingsTable).update({ phone, sms_enabled: value.sms_enabled, links, updated_at: new Date().toISOString() }).eq('id', 1).select('id').single();
      setNotice(error || !data ? 'Settings were not saved. Check that you are signed in as the owner, then retry.' : 'Saved. The public Connect page now uses these settings.');
    } catch {
      setNotice('Settings were not saved. Check your connection and try again.');
    } finally {
      setSaving(false);
    }
  }

  return <section aria-labelledby="connect-settings-heading" className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 text-slate-900 sm:p-5">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div><p className="text-xs font-bold uppercase tracking-widest text-cyan-800">Services</p><h3 id="connect-settings-heading" className="mt-1 text-xl font-black">SlapWrapz Connect</h3></div>
      <a href="/connect" target="_blank" rel="noreferrer" className="text-sm font-bold text-cyan-800 underline underline-offset-4">Open public page</a>
    </div>
    <p className="text-sm text-slate-600">Only enabled links are visible to visitors. Instagram is a nonclickable “Coming soon” label, not a link. Saving publishes changes to the page and contact card. Use a public business number and confirm each destination before enabling it.</p>
    <form onSubmit={save}>
      <fieldset disabled={!ready || saving} className="space-y-4">
        <div>
          <label htmlFor="connect-phone" className="text-sm font-bold">Public business phone</label>
          <Input id="connect-phone" type="tel" className="mt-1 max-w-xs" value={value.phone} onChange={event => setValue({ ...value, phone: event.target.value })} />
          <label className="mt-2 flex items-center gap-2 text-sm"><input type="checkbox" checked={value.sms_enabled} onChange={event => setValue({ ...value, sms_enabled: event.target.checked })} /> Enable text messages (only if this number can receive SMS)</label>
        </div>
        <div className="grid gap-2">
          {value.links.map((link, i) => {
            const channel = connectChannels.find(item => item.id === link.id)!;
            return <div key={link.id} className="rounded-lg border border-slate-200 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label htmlFor={'connect-' + link.id} className="text-sm font-bold">{channel.label}</label>
                <div className="flex items-center gap-1">
                  <Button type="button" variant="ghost" size="sm" disabled={i === 0} aria-label={'Move ' + channel.label + ' up'} onClick={() => move(i, -1)}>↑</Button>
                  <Button type="button" variant="ghost" size="sm" disabled={i === value.links.length - 1} aria-label={'Move ' + channel.label + ' down'} onClick={() => move(i, 1)}>↓</Button>
                  <label className="ml-2 flex items-center gap-2 text-sm"><input type="checkbox" checked={link.enabled} onChange={event => editLink(link.id, { enabled: event.target.checked })} /> Show</label>
                </div>
              </div>
              <Input id={'connect-' + link.id} type="url" maxLength={400} value={link.url} placeholder={channel.example} onChange={event => editLink(link.id, { url: event.target.value })} />
            </div>;
          })}
        </div>
        <Button type="submit">{saving ? 'Saving…' : 'Save public settings'}</Button>
      </fieldset>
      {loading && <p role="status" className="mt-2 text-sm">Loading settings…</p>}
      {notice && <p role="status" className="mt-2 text-sm font-semibold">{notice}</p>}
    </form>
  </section>;
}
