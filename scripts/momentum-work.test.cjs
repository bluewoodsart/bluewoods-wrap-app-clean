const {test}=require('node:test');
const assert=require('node:assert/strict');
const ts=require('typescript');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
function load(file){
 const mod={exports:{}};
 const code=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText;
 vm.runInNewContext(code,{exports:mod.exports,module:mod,require:name=>load(path.resolve(path.dirname(file),name+'.ts')),Intl,Date,Map});
 return mod.exports;
}
const {handoff,linkedWork,workAreas}=load('src/components/admin/momentumWork.ts');
const make=(id,changes={})=>({id,title:id,momentum_state:'open',due_date:'2026-12-18',momentum_history:[],...changes});
test('handoff distinguishes recorded work from scheduling and catches unscheduled blockers',()=>{
 const rows=[make('scheduled',{due_date:'2026-12-17'}),make('edited',{momentum_history:[{at:'2026-12-18T02:00:00Z'}]}),make('done',{momentum_state:'completed',completed_at:'2026-12-17T20:00:00Z'}),make('waiting',{momentum_state:'blocked',due_date:null}),make('today')];
 const h=handoff(rows,'2026-12-18');
 assert.deepEqual(Array.from(h.recorded,r=>r.id),['edited','done']);
 assert.deepEqual(Array.from(h.carryover,r=>r.id),['scheduled']);
 assert.deepEqual(Array.from(h.blocked,r=>r.id),['waiting']);
 assert.deepEqual(Array.from(h.unscheduled,r=>r.id),['waiting']);
});
test('work links use known internal destinations and do not guess from task text',()=>{
 assert.equal(linkedWork(make('bill',{momentum_work_area:'expenses'})).href,'/admin?tab=marketing&section=monthly-expenses');
 for(const invalid of ['https://evil.example','javascript:alert(1)','constructor','unknown',''])assert.equal(linkedWork(make('task',{momentum_work_area:invalid})),null);
 assert.equal(linkedWork(make('quote for a customer')),null);
 for(const area of Object.values(workAreas))assert.ok(area.href.startsWith('/admin?'));
});
