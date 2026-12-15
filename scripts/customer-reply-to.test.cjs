const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const ts=require('typescript');
const {EventEmitter}=require('node:events');
function load(file,captured){
 const mod={exports:{}};
 const fakeFetch=async(url,options)=>{
  if(String(url).includes('/auth/v1/user')) return {ok:true};
  if(String(url).endsWith('.pdf')) return {ok:true,arrayBuffer:async()=>Buffer.from('%PDF-test')};
  assert.equal(String(url),'https://api.resend.com/emails');
  captured.push(JSON.parse(options.body));
  return {ok:true,json:async()=>({id:'test-email'})};
 };
 const scopedRequire=name=>name==='node:https'?{request:(url,options,callback)=>{
  assert.equal(String(url),'https://api.resend.com/emails');
  const req=new EventEmitter();
  req.write=body=>captured.push(JSON.parse(body));
  req.end=()=>{const res=new EventEmitter();res.statusCode=200;res.setEncoding=()=>{};callback(res);res.emit('data','{"id":"test-email"}');res.emit('end');};
  return req;
 }}:name==='@supabase/supabase-js'?{}:require(name);
 vm.runInNewContext(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{module:mod,exports:mod.exports,require:scopedRequire,URL,Buffer,console,fetch:fakeFetch,process:{env:{RESEND_API_KEY:'test-only',VITE_SUPABASE_URL:'https://test.supabase.co',VITE_SUPABASE_ANON_KEY:'test-only'}}});
 return mod.exports.default;
}
for(const [label,file,body] of [
 ['customer notes','api/send-customer-action-request.ts',{customerEmail:'customer@example.com',requestTypes:['other'],message:'Current scope only'}],
 ['proof notification','api/send-customer-action-request.ts',{customerEmail:'customer@example.com',proofUrl:'https://www.slapwrapz.com/proof/test'}],
 ['PDF proposal','api/send-pdf-proposal.ts',{customerEmail:'customer@example.com',fileUrl:'https://www.slapwrapz.com/test.pdf'}]
]) test(label+' sends replies to the owner while retaining customer recipient',async()=>{
 const sent=[];const handler=load(file,sent);let status;const res={setHeader(){},status(code){status=code;return{json(){}}}};
 await handler({method:'POST',headers:{authorization:'Bearer test-only'},body},res);
 assert.equal(status,200);assert.equal(sent.length,1);assert.equal(sent[0].reply_to,'abussey@gmail.com');assert.equal(sent[0].to,'customer@example.com');assert.equal(sent[0].from,'SlapWrapz <quotes@slapwrapz.com>');
});
