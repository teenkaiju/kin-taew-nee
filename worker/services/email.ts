/**
 * ส่งอีเมลผ่าน HTTP API (Workers ส่ง SMTP ตรงไม่ได้) — ตอนนี้ใช้ส่งรหัสยืนยันสมัคร/ลืมรหัสผ่าน
 * ตั้งค่า: EMAIL_PROVIDER = "brevo" | "resend", secret EMAIL_API_KEY, EMAIL_FROM (ดู docs/RUNBOOK.md)
 * - Brevo: ใช้อีเมลผู้ส่งที่ยืนยันใน Brevo ได้เลย ไม่ต้องมีโดเมน (ฟรีวันละ 300 ฉบับ)
 * - Resend: ต้องยืนยันโดเมนของตัวเองก่อนส่งหาคนอื่นได้
 */
import type { Env } from "../types.ts";

export type Mail = { to: string; subject: string; text: string; html: string };

export function emailConfigured(env: Env): boolean {
  const p = env.EMAIL_PROVIDER;
  return (p === "brevo" || p === "resend") && Boolean(env.EMAIL_API_KEY) && Boolean(parseFrom(env.EMAIL_FROM));
}

/** "ชื่อ <a@b.c>" หรือ "a@b.c" → { name, email } */
export function parseFrom(raw: string | undefined): { name: string; email: string } | null {
  const s = (raw ?? "").trim();
  const m = /^(.*)<([^<>\s]+@[^<>\s]+)>$/.exec(s);
  if (m) return { name: m[1].trim().replace(/^"|"$/g, "") || "กินแถวนี้", email: m[2] };
  return /^[^@\s]+@[^@\s]+$/.test(s) ? { name: "กินแถวนี้", email: s } : null;
}

/** true = ผู้ให้บริการรับไปแล้ว · ไม่ throw (คนเรียกตอบผู้ใช้ว่าส่งไม่สำเร็จเอง) */
export async function sendEmail(env: Env, mail: Mail): Promise<boolean> {
  const from = parseFrom(env.EMAIL_FROM);
  if (!emailConfigured(env) || !from) return false;
  try {
    const res =
      env.EMAIL_PROVIDER === "brevo"
        ? await fetch("https://api.brevo.com/v3/smtp/email", {
            method: "POST",
            headers: { "api-key": env.EMAIL_API_KEY!, "Content-Type": "application/json", Accept: "application/json" },
            body: JSON.stringify({ sender: from, to: [{ email: mail.to }], subject: mail.subject, textContent: mail.text, htmlContent: mail.html }),
          })
        : await fetch("https://api.resend.com/emails", {
            method: "POST",
            headers: { Authorization: `Bearer ${env.EMAIL_API_KEY}`, "Content-Type": "application/json" },
            body: JSON.stringify({ from: `${from.name} <${from.email}>`, to: [mail.to], subject: mail.subject, text: mail.text, html: mail.html }),
          });
    if (!res.ok) console.error("sendEmail", env.EMAIL_PROVIDER, res.status, (await res.text()).slice(0, 300));
    return res.ok;
  } catch (e) {
    console.error("sendEmail", e);
    return false;
  }
}

const esc = (s: string) => s.replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch]!);

/** อีเมลรหัสยืนยัน (ไทย + อังกฤษสั้น ๆ) */
export function codeMail(to: string, code: string, purpose: "signup" | "reset", minutes: number): Mail {
  const what = purpose === "signup" ? "ยืนยันอีเมลเพื่อสมัครสมาชิก" : "ตั้งรหัสผ่านใหม่";
  const whatEn = purpose === "signup" ? "confirm your email to sign up" : "reset your password";
  const subject = `${code} คือรหัส${purpose === "signup" ? "ยืนยันอีเมล" : "ตั้งรหัสผ่านใหม่"} กินแถวนี้`;
  const text = [
    `รหัสสำหรับ${what}ที่กินแถวนี้: ${code}`,
    `ใช้ได้ ${minutes} นาที · อย่าบอกรหัสนี้กับใคร ทีมงานไม่มีวันขอรหัสนี้`,
    `ถ้าคุณไม่ได้ขอ ไม่ต้องทำอะไร บัญชีของคุณปลอดภัย`,
    ``,
    `Your Kin Taew Nee code to ${whatEn}: ${code} (valid ${minutes} minutes).`,
  ].join("\n");
  const html = `<div style="font-family:Tahoma,sans-serif;max-width:420px;margin:auto;color:#1F1A17">
<p style="font-size:16px">รหัสสำหรับ${esc(what)}ที่ <b>กินแถวนี้</b></p>
<p style="font-size:34px;font-weight:700;letter-spacing:8px;color:#C2410C;margin:16px 0">${esc(code)}</p>
<p style="font-size:14px;color:#5B4E46">ใช้ได้ ${minutes} นาที · อย่าบอกรหัสนี้กับใคร ทีมงานไม่มีวันขอรหัสนี้<br>ถ้าคุณไม่ได้ขอ ไม่ต้องทำอะไร บัญชีของคุณปลอดภัย</p>
<p style="font-size:12px;color:#8C7B70">Your Kin Taew Nee code to ${esc(whatEn)}. Valid ${minutes} minutes.</p></div>`;
  return { to, subject, text, html };
}

/** อีเมลบิลค่าบริการ พร้อมลิงก์จ่าย (step 1 = ออกบิล · 2 = ใกล้ครบกำหนด · 3 = เลยกำหนด) */
export function billMail(to: string, b: { shop: string; month: string; orders: number; fee: number; due: string; url: string; step: number }): Mail {
  const lead = b.step === 3 ? "บิลนี้เลยกำหนดแล้ว ร้านไม่แสดงในหน้าแรกและการค้นหาชั่วคราว จ่ายแล้วร้านกลับมาแสดงทันที" : `ครบกำหนด ${b.due}`;
  const subject = `${b.step === 3 ? "เลยกำหนด: " : b.step === 2 ? "ใกล้ครบกำหนด: " : ""}ค่าบริการกินแถวนี้ ${b.month} ${b.fee} บาท`;
  const text = [
    `${b.shop}`,
    `ค่าบริการ ${b.month}: ${b.fee} บาท (ขายสำเร็จ ${b.orders} ออเดอร์)`,
    lead,
    ``,
    `ดูบิลและจ่าย: ${b.url}`,
    `ลิงก์นี้ใช้ดูและจ่ายบิลนี้ได้อย่างเดียว ไม่ต้องใส่รหัสผ่าน ชื่อผู้รับเงินต้องตรงกับที่แสดงในหน้าบิล`,
  ].join("\n");
  const html = `<div style="font-family:Tahoma,sans-serif;max-width:440px;margin:auto;color:#1F1A17">
<p style="font-size:15px;margin:0 0 4px">${esc(b.shop)}</p>
<p style="font-size:26px;font-weight:700;margin:0">ค่าบริการ ${esc(b.month)} ${b.fee} บาท</p>
<p style="font-size:15px;line-height:1.6">ขายสำเร็จ ${b.orders} ออเดอร์<br>${esc(lead)}</p>
<p><a href="${esc(b.url)}" style="display:inline-block;background:#7C2D12;color:#fff;text-decoration:none;font-size:16px;font-weight:700;padding:13px 26px;border-radius:12px">ดูบิลและจ่าย</a></p>
<p style="font-size:13px;color:#5B4E46;line-height:1.6">ลิงก์นี้ใช้ดูและจ่ายบิลนี้ได้อย่างเดียว ไม่ต้องใส่รหัสผ่าน<br>ชื่อผู้รับเงินต้องตรงกับที่แสดงในหน้าบิล</p></div>`;
  return { to, subject, text, html };
}
