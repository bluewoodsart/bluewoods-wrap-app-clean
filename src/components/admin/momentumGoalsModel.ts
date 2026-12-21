import type { Entry } from './momentumModel';
export const categoryTitles = {
  finance:'Finance',taxes:'Taxes',health:'Health',home:'Home & Family',legal:'Accident & Admin',
  sales:'Sales & Customers',production:'Production',media:'Marketing & Media',
  tech:'Technology & Systems',learning:'Learning',other:'Other'
} as const;
export type Category = keyof typeof categoryTitles;
export type Area = 'Personal' | 'Business';
export const allowed: Record<Area,Category[]> = {
  Personal:['finance','taxes','health','home','legal','learning','other'],
  Business:['finance','taxes','sales','production','media','tech','learning','other']
};
export const isGoalRow = (r: Entry) => r.category.startsWith('goal:');
export const isBacklog = (r: Entry) => !r.due_date && r.category.startsWith('backlog:');
export function areaOf(r: Entry): Area {
  return r.momentum_department === 'Personal' ? 'Personal' : 'Business';
}
export function categoryOf(r: Entry): Category {
  const declared = r.category.split(':')[1];
  if (declared && Object.prototype.hasOwnProperty.call(categoryTitles,declared)) return declared as Category;
  if (r.category === 'appointment' || r.momentum_goal === 'Keep appointments organized') return 'health';
  if (r.momentum_goal === 'Finish the truck partial wrap') return 'production';
  if (r.momentum_department === 'BWB Media') return 'media';
  if (r.momentum_department === 'Business Development') return 'sales';
  return 'other';
}
export function goalGroups(rows: Entry[]) {
  const out = new Map<string, {area:Area; category:Category; title:string; description:string|null; tasks:Entry[]}>();
  function add(row: Entry) {
    const title = row.momentum_goal.trim();
    if (!title) return;
    const area = areaOf(row), category = categoryOf(row), key = area+':'+category+':'+title.toLowerCase();
    const former=out.get(key) ?? {area,category,title,description:null,tasks:[]};
    if(isGoalRow(row)) former.description=row.details;
    else former.tasks.push(row);
    out.set(key,former);
  }
  rows.filter(isGoalRow).forEach(add);
  rows.filter(r=>!isGoalRow(r)).forEach(add);
  return [...out.values()];
}
