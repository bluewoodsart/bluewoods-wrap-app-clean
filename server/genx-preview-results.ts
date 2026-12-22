import { createHmac, createHash, randomBytes, timingSafeEqual } from "node:crypto";

interface Request { method?: string; body: unknown }
interface Response { setHeader(name:string,value:string):void;status(code:number):{json(body:Record<string,unknown>):void} }
const secret = () => process.env.GENX_PREVIEW_RESULTS_SECRET || "";
const origin = () => {
  const host = process.env.VERCEL_URL || "";
  return /^[a-z0-9-]+\.vercel\.app$/i.test(host) ? "https://" + host : "";
};
const hash = (token:string) => createHash("sha256").update(token).digest("hex");
const sign = (value:string) => createHmac("sha256", secret()).update(value).digest("hex");
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const HEX = /^[0-9a-f]{64}$/;
function inviteReceipt(token:string) {
  const [receipt,expires,signature,...rest] = token.split(".");
  if (rest.length || !UUID.test(receipt || "") || !/^\d{10,13}$/.test(expires || "") || !HEX.test(signature || "") || Number(expires)<=Date.now()) return null;
  return timingSafeEqual(Buffer.from(signature,"hex"),Buffer.from(sign(receipt+"."+expires),"hex")) ? receipt : null;
}
export function genxResultsInviteUrl(receipt:string) {
  if (!secret() || !origin() || process.env.VERCEL_ENV!=="preview" || !UUID.test(receipt)) return "";
  const value=receipt+"."+(Date.now()+7*24*60*60*1000);
  return origin()+"/genx-yurstory?view=winner-results#"+value+"."+sign(value);
}
async function rpc(name:string,params:Record<string,unknown>) {
  const base=process.env.VITE_SUPABASE_URL?.replace(/\/$/,""),key=process.env.VITE_SUPABASE_ANON_KEY;
  if(!base || !key || !secret()) throw Error("Unconfigured");
  const r=await fetch(base+"/rest/v1/rpc/"+name,{method:"POST",headers:{apikey:key,Authorization:"Bearer "+key,"Content-Type":"application/json"},body:JSON.stringify({p_secret:secret(),...params}),signal:AbortSignal.timeout(12000)});
  if(!r.ok){console.error("GenX results preview RPC error",name,r.status);throw Error("RPC failed")}
  return r.json();
}
export async function handleGenXResultsOptIn(req:Request,res:Response) {
  res.setHeader("Cache-Control","no-store");
  if(req.method!=="POST" || process.env.VERCEL_ENV!=="preview" || !secret() || !origin()) return res.status(403).json({error:"This test subscription page is unavailable."});
  let body:Record<string,unknown>;
  try{body=(typeof req.body==="string"?JSON.parse(req.body):req.body) as Record<string,unknown>}catch{return res.status(400).json({error:"Invalid request."})}
  const token=typeof body?.token==="string"?body.token:"";
  if(token.length>200) return res.status(400).json({error:"Invalid link."});
  try {
    if(body?.action==="request") {
      const receipt=inviteReceipt(token);
      if(!receipt) return res.status(400).json({error:"This invitation is invalid or expired. Submit a new preview story to receive a fresh invitation."});
      const newToken=randomBytes(32).toString("hex");
      const rows=await rpc("genx_preview_results_request_v1",{p_receipt:receipt,p_confirmation_hash:hash(newToken)});
      const result=rows?.[0]?.result;
      if(result==="already") return res.status(200).json({status:"already"});
      if(result==="pending") return res.status(200).json({status:"pending"});
      if(result!=="send") return res.status(400).json({error:"This invitation is no longer available."});
      const recipient=rows[0].recipient as string;
      const allow=(process.env.GENX_PREVIEW_EMAIL_RECIPIENTS||"").toLowerCase().split(",").map(v=>v.trim());
      const apiKey=process.env.RESEND_API_KEY;
      if(!allow.includes(recipient)||!apiKey) return res.status(503).json({error:"Confirmation email is unavailable for this test address."});
      const link=origin()+"/genx-yurstory?view=confirm-winner-results#"+newToken;
      const subject="GenX YurStory — confirm winner results emails (test)";
      const bodyText="You asked to receive GenX YurStory winning-story results by email. Please confirm to complete your subscription. This is optional, and it will not affect your story or voting. You can unsubscribe at any time. No public result emails are sent from this preview.";
      const response=await fetch("https://api.resend.com/emails",{method:"POST",headers:{Authorization:"Bearer "+apiKey,"Content-Type":"application/json","Idempotency-Key":"genx-results-confirm-"+hash(newToken)},signal:AbortSignal.timeout(12000),body:JSON.stringify({from:"GenX YurStory <quotes@slapwrapz.com>",to:[recipient],subject,html:'<div style="font-family:Arial,sans-serif;background:#f5efe5;padding:24px;color:#171218"><div style="max-width:600px;margin:auto;background:white;padding:28px;border-radius:12px"><h1 style="color:#a8201b">GenX YurStory</h1><h2>Confirm your winner results subscription</h2><p>'+bodyText+'</p><p><a style="display:inline-block;background:#be2622;color:white;padding:14px 20px;border-radius:6px;text-decoration:none;font-weight:bold" href="'+link+'">Confirm my subscription</a></p><p>If you did not request this, simply ignore this email. You will not be subscribed.</p><p>This confirmation link expires in 48 hours.</p></div></div>',text:bodyText+"\n\nConfirm: "+link+"\n\nIf you did not request this, ignore this email. Your subscription remains inactive. Link expires in 48 hours."})});
      if(!response.ok){console.error("GenX results confirmation email error",response.status);return res.status(502).json({error:"The confirmation email could not be sent. You are not subscribed. Please try again in ten minutes."})}
      return res.status(200).json({status:"pending"});
    }
    if((body?.action==="confirm" || body?.action==="unsubscribe")&&HEX.test(token)) {
      const result=await rpc(body.action==="confirm"?"genx_preview_results_confirm_v1":"genx_preview_results_unsubscribe_v1",{p_confirmation_hash:hash(token)});
      if(result==="confirmed"||result==="unsubscribed") return res.status(200).json({status:result});
      return res.status(400).json({error:"This link is no longer valid. Return to your most recent email."});
    }
    return res.status(400).json({error:"Invalid link."});
  } catch {return res.status(502).json({error:"The request could not be completed. Please try again in a few minutes."})}
}
