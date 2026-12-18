const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const path = require('node:path');

function harness(result, editing) {
  const calls = [];
  const states = [];
  let index = 0;
  const query = {};
  for (const method of ['insert','update','eq','select']) query[method] = (...args) => {calls.push([method,...args]);return query;};
  query.single = query.maybeSingle = async () => result;
  const db = {from: table => {calls.push(['from',table]);return query;},auth:{getUser:async()=>({data:{user:{id:'owner'}}})}};
  const react = {useState: initial => {
    const i = index++;
    states[i] = typeof initial === 'function' ? initial() : initial;
    if (i === 6) states[i] = false;
    if (i === 10 && editing) states[i] = editing;
    return [states[i], value => {states[i] = typeof value === 'function' ? value(states[i]) : value;}];
  },useEffect:()=>{},useCallback:f=>f,useRef:value=>({current:value})};
  const load = file => {
    const mod = {exports:{}};
    const output = ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText;
    const req = name => {
      if(name === 'react') return react;
      if(name === 'react/jsx-runtime') return {jsx:(type,props)=>({type,props}),jsxs:(type,props)=>({type,props}),Fragment:'fragment'};
      if(name === 'react-router-dom') return {useSearchParams:()=>[new URLSearchParams(),()=>{}],Link:'a'};
      if(name === '@/lib/supabase') return {supabase:db};
      if(name.endsWith('momentumModel') || name.endsWith('momentumGoalsModel') || name.endsWith('momentumWork')) return load(path.resolve(path.dirname(file),name+'.ts'));
      return new Proxy({}, {get:(_,key)=>key === '__esModule' ? true : String(key)});
    };
    vm.runInNewContext(output,{module:mod,exports:mod.exports,require:req,URLSearchParams,crypto:{randomUUID:()=> 'unique'},Date,Intl});
    return mod.exports;
  };
  const tree = load('src/components/admin/MomentumEngine.tsx').default({appearance:{}});
  function find(node) {
    if(!node || typeof node !== 'object') return;
    if(node.props?.onSave && node.props?.today) return node;
    for(const child of [node.props?.children].flat(Infinity)) {const found=find(child);if(found)return found;}
  }
  return {form:find(tree),calls,states};
}
const input = {workArea:'quotes',title:'  Relax Wax  ',details:'Door lettering',date:'',project:'Relax Wax',note:'Confirm contact',goal:'Improve storefront',band:'A',rank:'1',quadrant:'2'};
test('new unscheduled work saves under the signed-in owner and appears in Backlog',async()=>{
  const h=harness({data:{id:'new',title:'Relax Wax'},error:null});
  assert.equal(await h.form.props.onSave(input),true);
  const payload=h.calls.find(c=>c[0]==='insert')[1];
  assert.equal(payload.title,'Relax Wax');
  assert.equal(payload.momentum_work_area,'quotes');
  assert.equal(payload.momentum_priority_band,'A');
  assert.equal(payload.momentum_priority_rank,1);
  assert.equal(payload.momentum_quadrant,2);
  assert.equal(payload.momentum_goal,'Improve storefront');
  assert.equal(payload.due_date,null);
  assert.equal(payload.category,'backlog:other');
  assert.equal(payload.momentum_owner,'owner');
  assert.equal(h.states[5][0].id,'new');
});
test('editing preserves task identity and uses the prior update timestamp',async()=>{
  const row={id:'existing',updated_at:'previous',category:'appointment',momentum_goal:'',momentum_department:'Personal'};
  const h=harness({data:{...row,title:'Revised'},error:null},row);
  assert.equal(await h.form.props.onSave({...input,date:'2026-12-20'}),true);
  assert.ok(h.calls.some(c=>c[0]==='eq'&&c[1]==='updated_at'&&c[2]==='previous'));
  const payload=h.calls.find(c=>c[0]==='update')[1];
  assert.equal(payload.category,'appointment');
  assert.equal(payload.momentum_owner,undefined);
  assert.equal(payload.momentum_state,undefined);
});
test('conflicting saves retain the editor and report failure',async()=>{
  const row={id:'existing',updated_at:'old',category:'momentum'};
  const h=harness({data:null,error:null},row);
  assert.equal(await h.form.props.onSave({...input,date:'2026-12-20'}),false);
  assert.equal(h.states[10],row);
  assert.match(h.states[7],/Could not confirm/);
});


test('invalid priority order is rejected before database access',async()=>{
  for(const rank of ['0','1.5','1000','bad']) {
    const h=harness({data:{id:'new'},error:null});
    assert.equal(await h.form.props.onSave({...input,rank}),false);
    assert.equal(h.calls.length,0);
  }
});

test('clearing a rank and quadrant writes null without leaving an orphaned order',async()=>{
  const h=harness({data:{id:'new'},error:null});
  assert.equal(await h.form.props.onSave({...input,band:'',quadrant:''}),true);
  const payload=h.calls.find(c=>c[0]==='insert')[1];
  assert.equal(payload.momentum_priority_band,null);
  assert.equal(payload.momentum_priority_rank,null);
  assert.equal(payload.momentum_quadrant,null);
});
