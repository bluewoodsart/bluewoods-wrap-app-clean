export const connectPath = '/connect';
export const connectUrl = 'https://www.slapwrapz.com/connect';
export const connectChannels = [
  { id: 'tiktok', label: 'TikTok', detail: 'Watch what we’re working on', example: 'https://www.tiktok.com/@…' },
  { id: 'facebook', label: 'Blue Woods Brands Facebook', detail: 'See recent projects and updates', example: 'https://www.facebook.com/…' },
  { id: 'pressplay-tiktok', label: 'Press Play TikTok', detail: 'Watch clips from Press Play', example: 'https://www.tiktok.com/@…' },
  { id: 'whatsapp', label: 'WhatsApp', detail: 'Message the shop', example: 'https://wa.me/1…' },
  { id: 'youtube', label: 'YouTube', detail: 'More from Blue Woods', example: 'https://www.youtube.com/@…' },
] as const;

type Channel = typeof connectChannels[number]['id'];
export type ConnectLink = { id: Channel; url: string; enabled: boolean };
export type ConnectSettings = { phone: string; sms_enabled: boolean; links: ConnectLink[] };

export const approvedShopContact: ConnectSettings = {
  phone: '+17706690861',
  sms_enabled: false,
  links: [{ id: 'tiktok', url: 'https://www.tiktok.com/@bluewoodsart', enabled: true }],
};

export function normalizeConnectPhone(input: string) {
  const raw = input.trim();
  if (!/^\+?[\d ()-]+$/.test(raw)) return null;
  const digits = raw.replace(/\D/g, '');
  if (!raw.startsWith('+') && digits.length === 10) return '+1' + digits;
  return /^[1-9]\d{9,14}$/.test(digits) ? '+' + digits : null;
}

export function displayConnectPhone(phone: string) {
  return phone.replace(/^\+1(\d{3})(\d{3})(\d{4})$/, '$1-$2-$3');
}

const hosts: Record<Channel, string[]> = {
  whatsapp: ['wa.me', 'api.whatsapp.com'],
  tiktok: ['www.tiktok.com', 'tiktok.com', 'vm.tiktok.com'],
  'pressplay-tiktok': ['www.tiktok.com', 'tiktok.com', 'vm.tiktok.com'],
  facebook: ['www.facebook.com', 'facebook.com', 'm.facebook.com', 'fb.com'],
  youtube: ['www.youtube.com', 'youtube.com', 'm.youtube.com'],
};

export function normalizeConnectUrl(id: Channel, input: string) {
  if (input.length > 400) return null;
  try {
    const url = new URL(input.trim());
    if (url.protocol !== 'https:' || url.username || url.password || url.port || !hosts[id].includes(url.hostname) || url.pathname === '/') return null;
    return url.href;
  } catch {
    return null;
  }
}

export function readConnectSettings(value: unknown, fallback = approvedShopContact): ConnectSettings {
  if (!value || typeof value !== 'object') return fallback;
  const row = value as Partial<ConnectSettings>;
  const links: ConnectLink[] = [];
  if (Array.isArray(row.links)) {
    for (const link of row.links) {
      if (!link || typeof link.url !== 'string' || !connectChannels.some(channel => channel.id === link.id) || links.some(item => item.id === link.id)) continue;
      const url = normalizeConnectUrl(link.id, link.url);
      if (url) links.push({ id: link.id, url, enabled: link.enabled === true });
    }
  }
  return { phone: typeof row.phone === 'string' ? normalizeConnectPhone(row.phone) ?? fallback.phone : fallback.phone, sms_enabled: row.sms_enabled === true, links };
}

export function connectEditorLinks(links: ConnectLink[]) {
  return [...links, ...connectChannels.filter(channel => !links.some(link => link.id === channel.id)).map(channel => ({ id: channel.id, url: '', enabled: false }))];
}

export function buildConnectVCard(phone: string) {
  const number = normalizeConnectPhone(phone);
  if (!number) throw new Error('A valid public business number is required.');
  return ['BEGIN:VCARD', 'VERSION:3.0', 'N:;Ashley;;;', 'FN:Ashley at SlapWrapz', 'ORG:SlapWrapz', 'TEL;TYPE=WORK,VOICE:' + number, 'URL:' + connectUrl, 'END:VCARD', ''].join('\r\n');
}


const instagramPlaceholder = { id: 'instagram-placeholder' } as const;
const featuredChannels: Channel[] = ['tiktok', 'facebook', 'pressplay-tiktok'];

export function connectPublicRows(saved: ConnectLink[]) {
  const links = saved.filter(link => link.enabled);
  const afterFeatured = links.reduce((last, link, index) => featuredChannels.includes(link.id) ? index + 1 : last, 0);
  return [...links.slice(0, afterFeatured), instagramPlaceholder, ...links.slice(afterFeatured)];
}
