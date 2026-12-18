const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const ts=require('typescript');
function harness(){
  const states=[];let cursor=0;const saves=[];
  const react={useState:initial=>{const i=cursor++;if(!(i in states))states[i]=initial;return [states[i],value=>{states[i]=typeof value==='function'?value(states[i]):value;}];}};
  const mod={exports:{}};
  const code=ts.transpileModule(fs.readFileSync('src/components/admin/MomentumTaskForm.tsx','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText;
  vm.runInNewContext(code,{exports:mod.exports,module:mod,require:name=>{
    if(name==='react')return react;
    if(name==='react/jsx-runtime')return {jsx:(type,props)=>({type,props}),jsxs:(type,props)=>({type,props})};
    if(name.includes('voice-dictation'))return {default:'voice',__esModule:true};
    if(name.endsWith('momentumModel'))return {validDay:()=>true,quadrantLabels:{}};
    if(name.endsWith('momentumWork'))return {workAreas:{}};
    return {Button:'button'};
  }});
  const render=()=>{cursor=0;return mod.exports.default({today:'2026-12-18',busy:false,onSave:async input=>{saves.push(input);return true;}});};
  function all(node,out=[]){if(node&&typeof node==='object'){out.push(node);for(const child of [node.props?.children].flat(Infinity))all(child,out);}return out;}
  return {render,all,states,saves};
}
test('voice chunks append to the latest task text and do not submit automatically',async()=>{
  const h=harness();let form=h.render();let nodes=h.all(form);
  nodes.find(n=>n.props?.id==='momentum-title').props.onChange({target:{value:'Quote Steve'}});
  const mic=nodes.find(n=>n.type==='voice'&&n.props.fieldName==='Task');
  mic.props.onTranscript('for his Tacoma');mic.props.onTranscript('today');
  assert.equal(h.states[0].title,'Quote Steve for his Tacoma today');assert.equal(h.saves.length,0);
  form=h.render();await form.props.onSubmit({preventDefault(){}});
  assert.equal(h.saves[0].title,'Quote Steve for his Tacoma today');
});
test('dictated details and notes stay in their own fields; long speech is preserved but cannot save',async()=>{
  const h=harness();let form=h.render();const nodes=h.all(form);
  nodes.find(n=>n.type==='voice'&&n.props.fieldName==='Details').props.onTranscript('Confirm material size');
  nodes.find(n=>n.type==='voice'&&n.props.fieldName==='Progress note').props.onTranscript('Waiting for measurements');
  nodes.find(n=>n.type==='voice'&&n.props.fieldName==='Task').props.onTranscript('x'.repeat(241));
  form=h.render();await form.props.onSubmit({preventDefault(){}});
  assert.equal(h.saves.length,0);assert.equal(h.states[0].title.length,241);
  assert.equal(h.states[0].details,'Confirm material size');assert.equal(h.states[0].note,'Waiting for measurements');assert.match(h.states[1],/dictated text is kept/);
});
