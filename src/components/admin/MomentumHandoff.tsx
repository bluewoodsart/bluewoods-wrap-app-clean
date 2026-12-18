import type { ReactNode } from 'react';
import { handoff } from './momentumWork';
import type { Entry } from './momentumModel';

export default function MomentumHandoff({rows,today,renderRow,expanded}:{rows:Entry[];today:string;renderRow:(row:Entry)=>ReactNode;expanded:boolean}) {
  const report=handoff(rows,today);
  const sections: [string,Entry[]][]=[['Recorded yesterday',report.recorded],['Pick up unfinished work',report.carryover],['Waiting or blocked',report.blocked],['Still needs a date',report.unscheduled],['Still needs a work-area link',report.unlinked]];
  return <section aria-label="Yesterday and today" className="bwb-panel space-y-3 rounded-xl border p-4">
    <h3 className="text-xl font-bold">Yesterday → Pick up today</h3>
    <p className="bwb-muted text-sm">{report.yesterday} · {report.recorded.length} tasks with recorded activity · {report.carryover.length} unfinished carryovers · {report.blocked.length} blocked</p>
    <p className="bwb-muted text-sm">This covers saved Momentum activity, not unrecorded conversations or work in other apps. Older task notes may not have a full edit history.</p>
    {sections.map(([title,items])=><details key={title} open={expanded} className="rounded-lg border p-3"><summary className="cursor-pointer font-semibold">{title} ({items.length})</summary>{items.length?<ul className="mt-3 space-y-3">{items.map(renderRow)}</ul>:<p className="mt-2 text-sm">None recorded.</p>}</details>)}
  </section>;
}
