import type { HeaderSlot } from './PodcastBrandAssets';
import type { Quarter } from './PodcastSeasonPlan';

export const socialPlatforms = [
  { key: 'facebook', name: 'Facebook', hosts: ['facebook.com'] },
  { key: 'instagram', name: 'Instagram', hosts: ['instagram.com'] },
  { key: 'tiktok', name: 'TikTok', hosts: ['tiktok.com'] },
  { key: 'linkedin', name: 'LinkedIn', hosts: ['linkedin.com'] },
  { key: 'x', name: 'X', hosts: ['x.com', 'twitter.com'] },
] as const;

export type SocialKey = typeof socialPlatforms[number]['key'];
export type SocialLinks = Partial<Record<SocialKey, string>>;

export type ShowSetup = {
  show_key: string; is_custom: boolean; show_name: string; premise: string;
  website_url: string | null; youtube_url: string | null; social_links: SocialLinks;
  header_slot: HeaderSlot | null; studio_opened: boolean; first_season_date: string | null; updated_at?: string;
};

function httpsUrl(value: string) {
  const raw = value.trim();
  if (!raw || raw.length > 400 || /\s/.test(raw)) return null;
  try {
    const url = new URL(/^https?:\/\//i.test(raw) ? raw : 'https://' + raw);
    if (url.protocol !== 'https:' || url.username || url.password || url.port) return null;
    return url;
  } catch { return null; }
}
const baseHost = (url: URL) => url.hostname.toLowerCase().replace(/^www\./, '');

export function podcastWebsite(value: string) {
  const url = httpsUrl(value);
  if (!url || !/^[a-z0-9-]+(?:\.[a-z0-9-]+)*\.com$/.test(baseHost(url))) return null;
  return url.href;
}

export function podcastYoutube(value: string) {
  const v = value.trim();
  const url = httpsUrl(v.startsWith('@') ? 'www.youtube.com/' + v : v);
  if (!url || !['youtube.com', 'm.youtube.com'].includes(baseHost(url))) return null;
  const path = url.pathname.replace(/\/$/, '');
  if (!/^\/(?:@[A-Za-z0-9_.-]{3,30}|channel\/UC[A-Za-z0-9_-]{22}|(?:c|user)\/[A-Za-z0-9_.-]{2,100})$/.test(path)) return null;
  return { url: 'https://www.youtube.com' + path, handle: path.split('/').pop()! };
}

export function podcastSocial(key: SocialKey, value: string) {
  const url = httpsUrl(value);
  const expected = socialPlatforms.find((item) => item.key === key);
  if (!url || !expected || !(expected.hosts as readonly string[]).includes(baseHost(url)) || url.pathname === '/') return null;
  return url.href;
}

export function savedSocialDestinations(links?: SocialLinks) {
  return socialPlatforms.flatMap(({key, name}) => {
    const url = typeof links?.[key] === 'string' ? podcastSocial(key, links[key]!) : null;
    return url ? [{name, url}] : [];
  });
}

export function podcastSeasonForDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const day = new Date(value + 'T00:00:00Z');
  if (!Number.isFinite(day.getTime()) || day.toISOString().slice(0, 10) !== value) return null;
  const year = day.getUTCFullYear();
  if (year < 2020 || year > 2100) return null;
  return { year, quarter: (Math.floor(day.getUTCMonth() / 3) + 1) as Quarter };
}
