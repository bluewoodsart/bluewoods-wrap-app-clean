const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const source = fs.readFileSync('src/pages/Admin.tsx', 'utf8');

function render(code, search, role = 'owner_admin') {
  let index = 0;
  const state = [{user:{id:'fixture',email:'current@example.test'}}, {id:'fixture',email:'current@example.test',role,is_active:true}, false];
  const mod = {exports:{}};
  const output = ts.transpileModule(code, {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,jsx:ts.JsxEmit.ReactJSX}}).outputText;
  const req = name => {
    if (name === 'react') return {Component:class {},useEffect:()=>{},useRef:value=>({current:value}),useState:initial=>[index<state.length?state[index++]:initial,()=>{}]};
    if (name === 'react/jsx-runtime') return {jsx:(type,props)=>({type,props}),jsxs:(type,props)=>({type,props})};
    if (name === 'react-router-dom') return {useLocation:()=>({pathname:'/admin',search}),useNavigate:()=>{},Link:'Link',Navigate:'Navigate'};
    return new Proxy({}, {get:(_,key)=>key==='__esModule'?true:key==='default'?name:String(key)});
  };
  vm.runInNewContext(output,{module:mod,exports:mod.exports,require:req,URLSearchParams});
  return mod.exports.default();
}
test('signed-in owner can render default and Momentum admin pages',()=>{
  for(const search of ['', '?tab=marketing&section=momentum']) assert.ok(render(source,search));
});
test('Introduction routes after parsing the URL; sales reps still redirect',()=>{
  assert.equal(render(source,'?tab=introduction').type,'@/components/admin/WorkspaceIntroductionPreview');
  assert.equal(render(source,'?tab=introduction','sales_rep').props.to,'/rep');
});
test('regression fixture reproduces the live post-login crash',()=>{
  const block="  if (requestedTab === 'introduction' && adminUser.role === 'owner_admin') {\n    return <WorkspaceIntroductionPreview />;\n  }\n\n";
  const broken=source.replace(block,'').replace('  const canViewPricingSandbox =',block+'  const canViewPricingSandbox =');
  assert.throws(()=>render(broken,''),/requestedTab.*initialization/);
});
