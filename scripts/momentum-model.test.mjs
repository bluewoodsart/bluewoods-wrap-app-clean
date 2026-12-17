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

test('calendar ranges start Monday and span month and year boundaries', async () => {
  const {calendarDays,monthShift,validDay}=await import('../src/components/admin/momentumModel.ts');
  assert.deepEqual(calendarDays('2026-12-16','week'),['2026-12-14','2026-12-15','2026-12-16','2026-12-17','2026-12-18','2026-12-19','2026-12-20']);
  const month=calendarDays('2026-12-16','month');
  assert.equal(month[0],'2026-11-30');
  assert.equal(month[41],'2027-01-10');
  assert.equal(monthShift('2027-01-31',1),'2027-02-28');
  assert.equal(validDay('2027-02-29'),false);
  assert.equal(validDay('2028-02-29'),true);
});

test('an unscheduled catch-up task stays off the calendar and Today until it has a date', () => {
  const task=make('Later','open',null);
  assert.equal(scheduled([task],date,true).length,0);
  assert.equal(scheduled([{...task,due_date:date}],date,true).length,1);
});
test('personal and business goals with the same title stay separate without counting goal anchors', async()=>{
  const {goalGroups}=await import('../src/components/admin/momentumGoalsModel.ts');
  const title='Review upcoming bills';
  const meta={momentum_goal:title,momentum_department:'Personal',category:'goal:finance',details:null};
  const open=make('Review receipts','open',null,{...meta,category:'backlog:finance'});
  const acc=goalGroups([make('Goal row','open',null,meta),open,make('Business step','open',null,{...meta,category:'backlog:finance',momentum_department:'Business'})]);
  assert.deepEqual(acc.map(g=>[g.area,g.category,g.tasks.length]),[['Personal','finance',1],['Business','finance',1]]);
});


test('chosen A1 beats overdue B1; A2 beats B1 and unranked work', async () => {
  const {order,priorityLabel}=await import('../src/components/admin/momentumModel.ts');
  const rows=[make('overdue','open','2026-01-01',{momentum_priority_band:'B',momentum_priority_rank:1}),make('future-building','open',date,{momentum_priority_band:'A',momentum_priority_rank:1,momentum_quadrant:2}),make('second','open',date,{momentum_priority_band:'A',momentum_priority_rank:2}),make('legacy','open','2025-01-01',{priority:1})];
  assert.deepEqual(rows.sort(order).map(r=>r.id),['future-building','second','overdue','legacy']);
  assert.equal(priorityLabel(rows[0]),'A1');
  assert.equal(priorityLabel(rows[3]),'Unranked');
});

test('future and unscheduled A1 tasks stay outside today; blocked work is not actionable', () => {
  const rows=[make('future','open','2026-12-20',{momentum_priority_band:'A',momentum_priority_rank:1}),make('backlog','open',null,{momentum_priority_band:'A',momentum_priority_rank:1}),make('blocked','blocked'),make('ready','open')];
  assert.deepEqual(scheduled(rows,date,true).filter(r=>actionable(r.momentum_state)).map(r=>r.id),['ready']);
});
