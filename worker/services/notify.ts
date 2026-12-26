import { CHAT_NOTES, sealChat } from "../lib/chat-crypt.ts";
import type { Env } from "../types.ts";
import { newId, now } from "./auth.ts";
import { sendTickle } from "../lib/vapid.ts";
import { sendFcmToUser } from "./fcm.ts";
import { siteOfOrigin } from "../../shared/sites.ts";
import { inboxSql, noteSite } from "../../shared/inbox.ts";
import { parseShopPrefs, shopNoteCategory } from "../../shared/shop-notes.ts";
import { notifyCategory, parseNotifyPrefs } from "../../shared/notify-prefs.ts";

/** เงื่อนไขกล่องแจ้งเตือนของเว็บที่เรียกมา (ดูจากที่อยู่ของคำขอ) · ไม่รู้จักเว็บ = ไม่กรอง */
export function inboxScope(requestUrl: string): string {
  try {
    return inboxSql(siteOfOrigin(new URL(requestUrl).origin));
  } catch {
    return "";
  }
}

/** push service ที่ยอมส่งไป (กันคนส่ง endpoint แปลก ๆ ให้เซิร์ฟเวอร์เรายิงออกไป) */
const PUSH_HOSTS = [/\.googleapis\.com$/, /\.push\.apple\.com$/, /\.mozilla\.com$/, /\.notify\.windows\.com$/, /\.mozaws\.net$/];
export function allowedPushEndpoint(endpoint: string): boolean {
  try {
    const u = new URL(endpoint);
    return u.protocol === "https:" && PUSH_HOSTS.some((re) => re.test(u.hostname)) && endpoint.length <= 1000;
  } catch {
    return false;
  }
}

/** กล่องแจ้งเตือนเก็บกี่วัน (cron ลบเก่ากว่านี้) */
export const INBOX_DAYS = 7;

export const pushConfigured = (env: Env) => Boolean(env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_JWK);

export type Note = { kind: string; title: [th: string, en: string]; body: [th: string, en: string]; url: string };

/** เก็บแจ้งเตือนลงกล่อง แล้วส่งสัญญาณ push ไปทุกเครื่องของผู้ใช้ (ไม่ throw — แจ้งเตือนพลาดต้องไม่ทำให้งานหลักพัง)
 *  push: false = เก็บในกล่องอย่างเดียว (เช่น ช่วงไม่รบกวนของแอดมิน) */
export async function notify(env: Env, userId: string, note: Note, opts: { push?: boolean } = {}): Promise<void> {
  try {
    const t = now();
    // ตัวอย่างข้อความแชทเข้ารหัสเหมือนข้อความในห้อง
    const [body, bodyEn] = CHAT_NOTES.includes(note.kind) ? await Promise.all(note.body.map((b) => sealChat(env, b))) : note.body;
    await env.DB.prepare("INSERT INTO notifications (id, user_id, kind, title, body, title_en, body_en, url, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)")
      .bind(newId(), userId, note.kind, note.title[0], body, note.title[1], bodyEn, note.url, t)
      .run();
    if (opts.push === false) return;
    // ลูกค้าปิดหมวดนี้ไว้ (หน้า "การแจ้งเตือน") → เก็บในกล่องอย่างเดียว ไม่ส่ง Push
    // เรื่องของร้าน (/shop…) ใช้สวิตช์ฝั่งร้าน แยกจากสวิตช์ฝั่งลูกค้า · ออเดอร์ปิดไม่ได้
    const site = noteSite(note.url);
    // เปลี่ยนบัญชีรับเงินของร้าน = เรื่องความปลอดภัย ปิดไม่ได้
    const must = note.kind === "payout_changed";
    const shopCat = !must && site === "shop" ? shopNoteCategory(note.kind) : null;
    const cat = must || shopCat ? null : notifyCategory(note.kind);
    if (cat || (shopCat && shopCat !== "order")) {
      const u = await env.DB.prepare("SELECT notify_prefs, promo_opt_in FROM users WHERE id = ?")
        .bind(userId)
        .first<{ notify_prefs: string | null; promo_opt_in: number }>();
      if (shopCat && !parseShopPrefs(u?.notify_prefs)[shopCat]) return;
      if (cat && !parseNotifyPrefs(u?.notify_prefs, u?.promo_opt_in)[cat]) return;
    }
    await sendFcmToUser(env, userId, { title: note.title[0], body: note.body[0], url: note.url });
    if (!pushConfigured(env)) return;
    const { results } = await env.DB.prepare("SELECT endpoint FROM push_subscriptions WHERE user_id = ?").bind(userId).all<{ endpoint: string }>();
    const keys = { publicKey: env.VAPID_PUBLIC_KEY!, privateJwk: env.VAPID_PRIVATE_JWK!, subject: env.APP_URL };
    const gone: string[] = [];
    await Promise.all(
      results.map(async ({ endpoint }) => {
        const r = await sendTickle(endpoint, keys, t).catch(() => "error" as const);
        if (r === "gone") gone.push(endpoint);
      })
    );
    if (gone.length)
      await env.DB.prepare(`DELETE FROM push_subscriptions WHERE endpoint IN (${gone.map(() => "?").join(",")})`)
        .bind(...gone)
        .run();
  } catch (e) {
    console.error("notify failed", e);
  }
}

/** ข้อความแจ้งเตือนลูกค้าเมื่อสถานะออเดอร์เปลี่ยน (null = ไม่ต้องแจ้ง) */
export function statusNote(status: string, code: string, orderId: string, reason?: string | null): Note | null {
  const url = `/o/${orderId}`;
  const m: Record<string, [string, string, string, string]> = {
    preparing: ["ร้านรับออเดอร์แล้ว", "Order accepted", `#${code} ร้านยืนยันเงินเข้าแล้ว กำลังทำอาหาร`, `#${code} payment confirmed, the shop is cooking`],
    ready: ["อาหารพร้อมแล้ว 🍽️", "Your food is ready 🍽️", `#${code} มารับที่ร้านได้เลย`, `#${code} is ready for pickup`],
    delivering: ["ร้านกำลังไปส่ง 🛵", "On the way 🛵", `#${code} ร้านออกไปส่งแล้ว`, `#${code} is out for delivery`],
    delivered: ["ส่งถึงแล้ว", "Delivered", `#${code} ส่งถึงจุดส่งแล้ว`, `#${code} has arrived`],
    served: ["เสิร์ฟแล้ว", "Served", `#${code} เสิร์ฟที่โต๊ะแล้ว`, `#${code} has been served`],
    rejected: [
      "ร้านยกเลิกออเดอร์",
      "Order cancelled by shop",
      `#${code} ${reason ?? ""}`.trim(),
      `#${code} was cancelled by the shop${reason ? ` (${reason})` : ""}`,
    ],
  };
  const v = m[status];
  return v ? { kind: `order_${status}`, title: [v[0], v[1]], body: [v[2], v[3]], url } : null;
}

const bahtOf = (satang: number) => [`${(satang / 100).toLocaleString("th-TH")}฿`, `${(satang / 100).toLocaleString("en-US")}฿`] as const;

/** สลิปผ่านการตรวจอัตโนมัติ · ร้านยังต้องกดรับออเดอร์เอง จึงไม่บอกว่าเริ่มทำแล้ว */
export function slipPassedNote(shopName: string, code: string, orderId: string, total: number): Note {
  const b = bahtOf(total);
  return {
    kind: "slip_passed",
    title: [`สลิปผ่านแล้ว ${b[0]}`, `Slip checked ${b[1]}`],
    body: [`${shopName} · #${code} รอร้านกดรับออเดอร์`, `${shopName} · #${code} waiting for the shop to accept`],
    url: `/o/${orderId}`,
  };
}

/** ร้านแนบสลิปโอนคืนแล้ว · ลูกค้าต้องเช็กบัญชีและกดยืนยันเอง (ไม่กดใน 3 วันระบบปิดเรื่องให้) */
export function refundSentNote(shopName: string, code: string, orderId: string, amount: number): Note {
  const b = bahtOf(amount);
  return {
    kind: "refund_sent",
    title: [`ร้านโอนคืนแล้ว ${b[0]}`, `Refund sent ${b[1]}`],
    body: [`${shopName} · #${code} เช็กบัญชีแล้วกดยืนยัน`, `${shopName} · #${code} check your account, then confirm`],
    url: `/o/${orderId}`,
  };
}

/** รหัสอ้างอิงข้อผิดพลาด เช่น E-7K2Q (ให้ลูกค้าบอกทีมงาน แล้วค้นใน log) */
export function errorRef(): string {
  const a = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const b = crypto.getRandomValues(new Uint8Array(4));
  return "E-" + Array.from(b, (x) => a[x % a.length]).join("");
}
