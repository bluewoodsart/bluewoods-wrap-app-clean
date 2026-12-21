// GenX owner preview; uses existing Resend credentials, never exposes them to the browser.
import { genxResultsInviteUrl } from './genx-preview-results.js';
interface GenXRequest { method?: string; body: unknown }
interface GenXResponse { setHeader(name: string, value: string): void; status(code: number): { json(body: Record<string, unknown>): void } }
const AGREEMENT_VERSION = "genx-intake-preview-v1-2026-12-21";
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const esc = (s: string) => s.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;");
const str = (v: unknown) => typeof v === "string" ? v.trim() : "";
interface Receipt { receipt_id: string; receipt_accepted_at: string; receipt_agreement_text: string }

export async function submitGenXPreviewStory(req: GenXRequest, res: GenXResponse) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
  // Never send from production, even if this code is later copied there.
  if (process.env.VERCEL_ENV !== "preview") return res.status(403).json({ error: "This is an owner preview only." });
  let body: Record<string, unknown>;
  try { body = (typeof req.body === "string" ? JSON.parse(req.body) : req.body) as Record<string, unknown>; }
  catch { return res.status(400).json({ error: "Invalid submission." }); }
  if (!body || typeof body !== "object") return res.status(400).json({error:"Invalid submission."});
  const name = str(body.name), email = str(body.email).toLowerCase(), title = str(body.title), story = str(body.story);
  const doorway = str(body.story_doorway), hero = doorway === "hero" ? str(body.hero_name) : null;
  const valid = name.length >= 1 && name.length <= 100 && email.length <= 254 && EMAIL_PATTERN.test(email) &&
    title.length >= 1 && title.length <= 140 && story.length >= 40 && story.length <= 8000 &&
    (doorway === "general" || (doorway === "hero" && !!hero && hero.length <= 140)) &&
    body.agreement_accepted === true && body.agreement_version === AGREEMENT_VERSION;
  if (!valid) return res.status(400).json({error:"Please complete the required information and accept the agreement."});
  const url = process.env.VITE_SUPABASE_URL?.replace(/\/$/,"");
  const key = process.env.VITE_SUPABASE_ANON_KEY;
  if (!url || !key) return res.status(503).json({error:"Story service is temporarily unavailable."});
  let receipt: Receipt;
  try {
    const response = await fetch(url + "/rest/v1/rpc/genx_preview_submit_receipt_v1", {
      method:"POST", headers:{apikey:key,Authorization:"Bearer " + key,"Content-Type":"application/json"},
      signal:AbortSignal.timeout(12000),
      body:JSON.stringify({p_name:name,p_email:email,p_title:title,p_story:story,p_story_doorway:doorway,p_hero_name:hero,p_agreement_accepted:true,p_agreement_version:AGREEMENT_VERSION})
    });
    if (!response.ok) {
      const failure = await response.json().catch(()=>({}));
      if (failure.code === "P0001") return res.status(429).json({error:"The owner preview has reached its hourly submission limit. Your draft is still here. Wait for a previous test to age out, then try again."});
      console.error("GenX preview database error", response.status, failure.code);
      return res.status(502).json({error:"Your story was not confirmed as saved."});
    }
    const rows = await response.json() as Receipt[];
    if (!rows[0]?.receipt_id || !rows[0].receipt_accepted_at || !rows[0].receipt_agreement_text) throw new Error("Missing receipt");
    receipt = rows[0];
  } catch {
    return res.status(502).json({error:"Your story was not confirmed as saved. Please try again later."});
  }
  // A saved story is never treated as failed just because its confirmation email fails.
  const allowlist = (process.env.GENX_PREVIEW_EMAIL_RECIPIENTS || "").toLowerCase().split(",").map(v=>v.trim()).filter(Boolean);
  if (!allowlist.includes(email)) return res.status(200).json({ok:true,receipt:receipt.receipt_id,confirmation:"restricted"});
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return res.status(200).json({ok:true,receipt:receipt.receipt_id,confirmation:"unavailable"});
  const subject = "GenX YurStory — your test story was received";
  const acceptedAt = new Date(receipt.receipt_accepted_at).toISOString();
  const message = "Thank you for sharing your story with GenX YurStory. Your test submission and agreement acceptance have been saved. We will review submissions privately. Video recording and publication permissions will be handled separately. This is a preview receipt, not a contest entry, selection notice, or publication release.";
  const inviteUrl = genxResultsInviteUrl(receipt.receipt_id);
  const invitation = inviteUrl ? '<div style="margin:24px 0;padding:18px;border:1px solid #ecd3ca;border-radius:8px;background:#fff8f2"><h2 style="font-size:18px;margin-top:0">Would you like to receive the winning story results?</h2><p>Optional. Get the winning story announcement by email when results are available. Your story submission is not affected if you decline.</p><p><a href="'+esc(inviteUrl)+'" style="display:inline-block;background:#be2622;color:#fff;font-weight:bold;text-decoration:none;padding:12px 18px;border-radius:6px">Yes, send me the results</a></p><p style="font-size:13px;color:#57535a">You can confirm your preference on our website. This does not subscribe you until you complete verification.</p></div>' : "";
  const html = '<div style="background:#f5efe5;padding:24px;font-family:Arial,sans-serif;color:#18141a;line-height:1.6"><div style="max-width:640px;margin:auto;background:white;border-radius:12px;overflow:hidden"><div style="background:#171218;color:#fff;padding:24px"><div style="font-size:28px;font-weight:bold">GEN<span style="color:#ff817a">X</span> YURSTORY</div><h1 style="font-size:24px;line-height:1.2;margin:12px 0 0">We received your test story.</h1></div><div style="padding:24px"><p>'+esc(message)+'</p><p><strong>Receipt:</strong> '+esc(receipt.receipt_id)+'<br><strong>Accepted (UTC):</strong> '+esc(acceptedAt)+'<br><strong>Agreement version:</strong> '+esc(AGREEMENT_VERSION)+'</p><h2 style="font-size:18px">Your submission agreement</h2><div style="white-space:pre-wrap;font-size:14px">'+esc(receipt.receipt_agreement_text)+'</div>'+invitation+'<p style="margin-top:24px">We lived it. We survived it. Now let\'s pass it on.</p><p style="color:#57535a;font-size:13px">Test receipt from the GenX YurStory owner preview, sent using Blue Woods Brands’ existing SlapWrapz email service. If you did not submit a test, you may ignore this message.</p></div></div></div>';
  try {
    const result = await fetch("https://api.resend.com/emails",{
      method:"POST",headers:{Authorization:"Bearer "+apiKey,"Content-Type":"application/json","Idempotency-Key":"genx-preview-"+receipt.receipt_id},
      signal:AbortSignal.timeout(12000),
      body:JSON.stringify({from:"GenX YurStory <quotes@slapwrapz.com>",to:[email],subject,html,
      text:message+"\n\nReceipt: "+receipt.receipt_id+"\nAccepted (UTC): "+acceptedAt+"\nAgreement version: "+AGREEMENT_VERSION+"\n\nYour submission agreement:\n"+receipt.receipt_agreement_text+(inviteUrl?"\n\nWould you like to receive the winning story results? Optional. Visit "+inviteUrl+" to request verification.":"")+"\n\nThis is a test receipt sent using the existing SlapWrapz email service. If you did not submit a test, ignore this message."})
    });
    if (result.ok) return res.status(200).json({ok:true,receipt:receipt.receipt_id,confirmation:"accepted"});
    console.error("GenX preview confirmation provider error", result.status);
  } catch { console.error("GenX preview confirmation request failed"); }
  return res.status(200).json({ok:true,receipt:receipt.receipt_id,confirmation:"failed"});
}
