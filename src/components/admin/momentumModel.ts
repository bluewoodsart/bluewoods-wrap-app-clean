export const zone = 'America/New_York';
export function dayKey(at = new Date()) {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(at);
  const part = (name: string) => parts.find(p => p.type === name)?.value;
  return [part('year'), part('month'), part('day')].join('-');
}
export function shiftDay(day: string, amount: number) {
  const date = new Date(day + 'T12:00:00Z');
  date.setUTCDate(date.getUTCDate() + amount);
  return date.toISOString().slice(0, 10);
}
export const labels = { open: 'Open', completed: 'Completed', already_completed: 'Already completed', not_needed: 'Not needed', deferred: 'Deferred', blocked: 'Blocked', split: 'Split into smaller steps' } as const;
export type State = keyof typeof labels;
export type Entry = {
  momentum_work_area?: string | null;
  momentum_priority_band?: 'A' | 'B' | 'C' | null; momentum_priority_rank?: number | null;
  momentum_quadrant?: 1 | 2 | 3 | 4 | null;
  id: string; title: string; category: string; details: string | null; due_date: string | null; completed_at: string | null;
  updated_at: string; priority: number; momentum_state: State; momentum_kind: 'task' | 'exercise';
  momentum_parent: string | null; momentum_project: string; momentum_department: string; momentum_role: string;
  momentum_function: string; momentum_goal: string; momentum_skill: string; momentum_person: string;
  momentum_note: string | null; momentum_answer: string | null;
  momentum_history: { state: State; at: string; date: string | null; from_date?: string | null; note?: string }[];
};
export const skills = ['Printing and production', 'Vehicle graphics', 'Digital marketing', 'Software development', 'Podcast production', 'Entrepreneurship', 'Sales', 'Problem-solving'];
export const dimensions = { Person: 'momentum_person', Role: 'momentum_role', Function: 'momentum_function', Project: 'momentum_project', Department: 'momentum_department', Goal: 'momentum_goal', Skill: 'momentum_skill' } as const;
export const pending = (s: State) => ['open', 'deferred', 'blocked'].includes(s);
export const actionable = (s: State) => ['open', 'deferred'].includes(s);
export const isWin = (s: State) => s === 'completed' || s === 'already_completed';
export const quadrantLabels = {1:'Important and urgent',2:'Important, not urgent',3:'Urgent, not important',4:'Neither important nor urgent'} as const;
export function priorityLabel(row: Entry) { return row.momentum_priority_band && row.momentum_priority_rank ? row.momentum_priority_band + row.momentum_priority_rank : 'Unranked'; }
export function order(a: Entry, b: Entry) {
  const rank = (r: Entry) => r.momentum_priority_band && r.momentum_priority_rank ? 'ABC'.indexOf(r.momentum_priority_band) * 1000 + r.momentum_priority_rank : 4000;
  return rank(a) - rank(b) || a.priority - b.priority || (a.due_date ?? '').localeCompare(b.due_date ?? '') || a.title.localeCompare(b.title);
}
export function scheduled(rows: Entry[], date: string, carry = false) {
  return rows.filter(r => r.due_date === date || (carry && r.due_date !== null && r.due_date < date && pending(r.momentum_state))).sort(order);
}
export function victories(rows: Entry[], date: string) {
  return [...new Map(rows.filter(r => isWin(r.momentum_state) && r.completed_at && dayKey(new Date(r.completed_at)) === date).map(r => [r.id, r])).values()];
}
export function groups(rows: Entry[], by: keyof typeof dimensions) {
  const out = new Map<string, Entry[]>();
  for (const row of rows) {
    const key = row[dimensions[by]] || 'Unassigned';
    out.set(key, [...(out.get(key) ?? []), row]);
  }
  return [...out.entries()];
}

export function validDay(value: string | null): value is string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + 'T12:00:00Z');
  return Number.isFinite(date.valueOf()) && date.toISOString().slice(0,10) === value;
}
export function weekStart(day: string) {
  return shiftDay(day, -((new Date(day + 'T12:00:00Z').getUTCDay() + 6) % 7));
}
export function monthShift(day: string, offset: number) {
  const date = new Date(day.slice(0, 7) + '-01T12:00:00Z');
  date.setUTCMonth(date.getUTCMonth() + offset);
  const end = new Date(date);
  end.setUTCMonth(date.getUTCMonth() + 1, 0);
  date.setUTCDate(Math.min(Number(day.slice(-2)), end.getUTCDate()));
  return date.toISOString().slice(0,10);
}
export function calendarDays(day: string, mode: 'week' | 'month') {
  const start = weekStart(mode === 'week' ? day : day.slice(0, 7) + '-01');
  return Array.from({ length: mode === 'week' ? 7 : 42 }, (_, i) => shiftDay(start, i));
}
