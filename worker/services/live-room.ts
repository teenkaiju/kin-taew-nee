import type { Context } from "hono";
import type { AppEnv, Env } from "../types.ts";
import { chatSignal, type ChatMsg } from "../lib/chat-signal.ts";
import { isOwnOrigin } from "./security.ts";

/** ห้องสายสดที่ไม่ใช่แชทออเดอร์ (แชทออเดอร์ใช้รหัสออเดอร์เป็นชื่อห้อง) · docs/CHAT-REALTIME.md */
export const supportRoom = (shopId: string) => `support:${shopId}`;
export const teamRoom = (userId: string) => `team:${userId}`;
export const askRoom = (shopId: string, customerId: string) => `ask:${shopId}:${customerId}`;
/** แอดมินทุกคนที่เปิดเว็บอยู่: มีร้านหรือลูกค้าทักมา */
export const ADMIN_INBOX = "admin-inbox";
/** ทุกเครื่องของร้าน (เจ้าของ หน้าร้าน คนส่ง): ออเดอร์ แชท เมนู หรือแจ้งเตือนของร้านมีของใหม่ → แต่ละหน้าโหลดของตัวเองใหม่ */
export const shopRoom = (shopId: string) => `shop:${shopId}`;
export const shopChanged = (env: Env, shopId: string) => chatSignal(env, shopRoom(shopId), { t: "changed" });
const shopOfRoom = (name: string) => (name.startsWith("support:") ? name.slice("support:".length) : null);

export type RoomRole = "customer" | "shop" | "team";

/** เปิดสาย WebSocket เข้าห้อง · ผู้เรียกต้องตรวจสิทธิ์มาก่อนแล้ว */
export async function openRoom(c: Context<AppEnv>, name: string, role: RoomRole): Promise<Response> {
  if (c.req.header("Upgrade")?.toLowerCase() !== "websocket") return c.json({ error: "ต้องเปิดแบบ WebSocket" }, 426);
  const origin = c.req.header("Origin");
  if (origin && origin !== new URL(c.req.url).origin && !isOwnOrigin(origin)) return c.json({ error: "ไม่อนุญาต" }, 403);
  if (!c.env.CHAT) return c.json({ error: "ยังไม่เปิดแชทเรียลไทม์" }, 503);
  const stub = c.env.CHAT.get(c.env.CHAT.idFromName(name));
  const res = await stub.fetch("https://chat/connect", { headers: { Upgrade: "websocket", "X-Chat-Role": role } });
  if (!res.webSocket) return c.json({ error: "เปิดสายไม่สำเร็จ" }, 502);
  // Response ใหม่ (หัวแก้ได้) ให้ middleware ใส่หัวความปลอดภัยได้
  return new Response(null, { status: 101, webSocket: res.webSocket });
}

/** มีข้อความใหม่ในห้องของทีมงาน: บอกคนในห้อง และรายการแชทของแอดมิน */
export const teamRoomChanged = (env: Env, name: string, msg?: ChatMsg) => {
  const shop = shopOfRoom(name);
  return Promise.all([chatSignal(env, name, { t: "changed", msg }), chatSignal(env, ADMIN_INBOX, { t: "changed" }), ...(shop ? [shopChanged(env, shop)] : [])]);
};

/** เปิดอ่านแล้ว: บอกอีกฝั่งในห้อง · ร้านหรือลูกค้าอ่าน = รายการแชทของแอดมินขึ้น "อ่านแล้ว" ด้วย */
export const roomSeen = (env: Env, name: string, who: string) =>
  Promise.all([
    chatSignal(env, name, { t: "seen", role: who }, who),
    ...(who === "team" ? [] : [chatSignal(env, ADMIN_INBOX, { t: "seen", role: who })]),
    ...(who === "shop" && shopOfRoom(name) ? [shopChanged(env, shopOfRoom(name)!)] : []),
  ]);
