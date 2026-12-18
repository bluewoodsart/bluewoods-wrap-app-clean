import { dayKey, pending, shiftDay, type Entry } from './momentumModel';

export const workAreas = {
  expenses: { label: 'Monthly expenses', href: '/admin?tab=marketing&section=monthly-expenses' },
  quotes: { label: 'Customer quotes', href: '/admin?tab=quotes' },
  clients: { label: 'Customer records', href: '/admin?tab=clients' },
  production: { label: 'Production', href: '/admin?tab=production' },
  stickers: { label: 'Sticker store', href: '/admin?tab=stickers' },
  podcasts: { label: 'Podcast Central', href: '/admin?tab=marketing&section=podcasts' },
  websites: { label: 'Websites & SEO', href: '/admin?tab=marketing&section=website-seo' },
  social: { label: 'Social media', href: '/admin?tab=marketing&section=social-media' },
  networking: { label: 'Networking', href: '/admin?tab=networking' },
  projects: { label: 'Projects', href: '/admin?tab=projects' },
} as const;
export type WorkArea = keyof typeof workAreas;
export function linkedWork(row: Entry) {
  const key = row.momentum_work_area;
  return key && Object.prototype.hasOwnProperty.call(workAreas, key) ? workAreas[key as WorkArea] : null;
}
export function handoff(rows: Entry[], today: string) {
  const yesterday = shiftDay(today, -1);
  return {
    yesterday,
    recorded: rows.filter(r => (r.completed_at && dayKey(new Date(r.completed_at)) === yesterday) || r.momentum_history.some(h => dayKey(new Date(h.at)) === yesterday)),
    carryover: rows.filter(r => pending(r.momentum_state) && r.due_date && r.due_date < today),
    blocked: rows.filter(r => r.momentum_state === 'blocked'),
    unscheduled: rows.filter(r => pending(r.momentum_state) && !r.due_date),
    unlinked: rows.filter(r => pending(r.momentum_state) && !linkedWork(r)),
  };
}
