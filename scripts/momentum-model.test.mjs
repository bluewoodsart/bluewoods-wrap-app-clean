import { test } from 'node:test';
import assert from 'node:assert/strict';
import { actionable, dayKey, groups, scheduled, shiftDay, victories } from '../src/components/admin/momentumModel.ts';
const date = '2026-12-09';
const make = (id, status, due_date = date, props = {}) => ({id,title:id,due_date,priority:2,momentum_state:status,momentum_project:'Production',completed_at:'2026-12-10T02:00:00Z',...props});
test('shop day is Eastern across UTC midnight and daylight transitions', () => {
  assert.equal(dayKey(new Date('2026-12-10T02:00:00Z')),date);
  assert.equal(shiftDay('2026-12-31',1),'2027-01-01');
  assert.equal(shiftDay('2026-11-01',1),'2026-11-02');
});
test('today carries unfinished work and tomorrow is date-specific', () => {
  const all = [make('old','open','2026-12-08'),make('done','completed','2026-12-08'),make('later','deferred','2026-12-10')];
  assert.deepEqual(scheduled(all,date,true).map(r=>r.id),['old']);
  assert.deepEqual(scheduled(all,'2026-12-10').map(r=>r.id),['later']);
  assert.equal(actionable('blocked'),false);
});
test('the report counts a task once and preserves distinct outcomes', () => {
  const done = make('done','completed');
  const win = victories([done,done,make('already','already_completed'),make('skip','not_needed'),make('split','split'),make('future','completed',date,{completed_at:'2026-12-10T06:00:00Z'})],date);
  assert.deepEqual(win.map(r=>r.id),['done','already']);
  assert.equal(groups(win,'Project')[0][1].length,2);
});
