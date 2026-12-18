const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const React = require('react');
const { renderToString } = require('react-dom/server');
const ts = require('typescript');

const source = fs.readFileSync('src/components/RepMomentumPilot.tsx', 'utf8');
const output = ts.transpileModule(source, { compilerOptions: {
  module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX
}}).outputText;
const mod = { exports: {} };
vm.runInNewContext(output, { module: mod, exports: mod.exports, require: (name) => {
  if (name === '@/lib/supabase') return { supabase: new Proxy({}, { get() { throw new Error('Render must not persist anything'); } }) };
  if (name === '@/components/ui/button') return { Button: 'button' };
  return require(name);
}});
const { default: RepMomentumPilot } = mod.exports;
const render = (jobs, loading=false) => renderToString(React.createElement(RepMomentumPilot, { jobs, loading, onRefresh: async () => {} }));
const base = { id:'q1', reference:'JOB-1', name:'Fixture Client', email:'fixture@example.test', phone:null, label:'Truck A', status:'new', due:null, followUp:null };

test('an empty pilot gives the rep a next step and an intake action, not unrelated tools', () => {
  const html = render([]);
  assert.match(html, /Add your first referral/);
  assert.match(html, /Add a referral/);
  assert.doesNotMatch(html, /Staff Feed|Publish|Payout/);
});
test('two jobs for the same verified contact share one card without merging the jobs', () => {
  const html = render([base, {...base,id:'q2',label:'Truck B',status:'quote_sent'}]);
  assert.equal((html.match(/Fixture Client/g)||[]).length,1);
  assert.match(html,/Truck A/); assert.match(html,/Truck B/);
  assert.match(html,/1<!-- --> waiting on customer/);
});
test('a customer name alone does not merge unrelated jobs', () => {
  const html = render([{...base, email:null}, {...base,id:'q2',email:null}]);
  assert.equal((html.match(/Fixture Client/g)||[]).length,2);
});
test('the earliest open due action wins and closed tasks are ignored', () => {
  const html = render([{...base, status:'completed', followUp:'Old completed action', due:'2000-01-01'},
    {...base,id:'q2',followUp:'Check newest wrap',due:'2030-01-03'},
    {...base,id:'q3',followUp:'Get the measurements',due:'2030-01-02'}]);
  assert.match(html, /<p class="mt-2">Get the measurements<\/p>/);
});

test('Momentum exposes an accessible collapsed work view', () => {
  const html = render([]);
  assert.match(html, /aria-expanded="false" aria-controls="rep-momentum-work"/);
  assert.match(html, /Open work view/);
  assert.match(html, /id="rep-momentum-work" hidden=""/);
});
