import { Hono, type Context } from "hono";
import { SHOP_TERMS_VERSION } from "../../shared/terms.ts";
import type { AppEnv, Order } from "../types.ts";
import { newId, now, requireUser } from "../services/auth.ts";
import { rateLimit } from "../services/ratelimit.ts";
import { notify, statusNote } from "../services/notify.ts";
import { syncLive } from "../services/live.ts";
import { imageUrl } from "../services/shops.ts";
import { ORDER_MOVED, orderView } from "../services/orders.ts";
import { applyStep, holdStep, settleStep, type Step } from "../services/order-step.ts";
import { stepAsk, undoAnswer } from "./shop-steps.ts";
import { shortName } from "./engage.ts";
import { dutyOf, setDuty, warnIfNobody } from "../services/duty.ts";
import { chatLast } from "../services/shop-day.ts";
import { orderChats } from "../services/pick.ts";
import { openChat } from "../lib/chat-crypt.ts";
import { readImageUpload } from "../services/storage.ts";
import { deliveryPhotoBytes, dropDeliveryPhoto, postDeliveryPhoto, storeDeliveryPhoto, tellRoom } from "../services/delivery-photo.ts";
import { chatGate } from "./engage.ts";
import { INVITE_SEC, jobGoneNote, courierOf, inviteCode, isStaffRole, normalizeInvite, releaseDeliveries, staffContext } from "../services/staff.ts";

const ROLE_TH = { front: "พนักงานหน้าร้าน/ครัว", delivery: "พนักงานส่ง" } as const;
const ROLE_EN = { front: "front counter/kitchen staff", delivery: "delivery staff" } as const;

type Invite = { code: string; shop_id: string; role: "front" | "delivery"; expires_at: number; used_at: number | null; revoked_at: number | null };

// ======================================================================
// ฝั่งร้าน (/api/shop/...): ผ่าน requireUser + helpGuard + staffGuard ของ /shop แล้ว
// ======================================================================
export const shopStaff = new Hono<AppEnv>();

const ownerShop = (c: Context<AppEnv>) => (c.var.staff?.role === "owner" && !c.var.help ? c.var.staff.shopId : null);

// รายชื่อพนักงาน + รหัสเชิญที่ยังใช้ได้ (เจ้าของเท่านั้น)
shopStaff.get("/staff", async (c) => {
  const shopId = ownerShop(c);
  if (!shopId) return c.json({ error: "ส่วนนี้เจ้าของร้านเท่านั้น" }, 403);
  const { results: staff } = await c.env.DB.prepare(
    `SELECT st.id, st.user_id, st.role, st.created_at, st.on_duty > 0 AS on_duty, u.name, u.email,
       (SELECT COUNT(*) FROM orders o WHERE o.courier_id = st.user_id AND o.shop_id = st.shop_id AND o.status IN ('preparing','delivering')) AS active_jobs
     FROM shop_staff st JOIN users u ON u.id = st.user_id
     WHERE st.shop_id = ? AND st.removed_at IS NULL ORDER BY st.created_at`
  )
    .bind(shopId)
    .all<{ id: string; user_id: string; role: string; created_at: number; name: string; email: string | null; active_jobs: number; on_duty: number }>();
  const { results: invites } = await c.env.DB.prepare(
    "SELECT code, role, created_at, expires_at FROM staff_invites WHERE shop_id = ? AND used_at IS NULL AND revoked_at IS NULL AND expires_at > ? ORDER BY created_at DESC"
  )
    .bind(shopId, now())
    .all<{ code: string; role: string; created_at: number; expires_at: number }>();
  const owner = await c.env.DB.prepare("SELECT u.name FROM shops s JOIN users u ON u.id = s.owner_id WHERE s.id = ?").bind(shopId).first<{ name: string }>();
  return c.json({ owner: { name: owner?.name ?? "" }, staff, invites, invite_hours: INVITE_SEC / 3600 });
});

// สร้างรหัสเชิญใหม่ (รหัสเดิมของบทบาทเดียวกันที่ยังไม่ใช้จะใช้ไม่ได้อีก)
shopStaff.post("/staff/invites", rateLimit("staff-invite", 20, 3600), async (c) => {
  const shopId = ownerShop(c);
  if (!shopId) return c.json({ error: "ส่วนนี้เจ้าของร้านเท่านั้น" }, 403);
  const role = (await c.req.json<Record<string, unknown>>().catch(() => ({}) as Record<string, unknown>)).role;
  if (!isStaffRole(role)) return c.json({ error: "เลือกบทบาทก่อน" }, 400);
  const t = now();
  for (let i = 0; i < 5; i++) {
    const code = inviteCode();
    try {
      await c.env.DB.batch([
        c.env.DB.prepare("UPDATE staff_invites SET revoked_at = ? WHERE shop_id = ? AND role = ? AND used_at IS NULL AND revoked_at IS NULL").bind(
          t,
          shopId,
          role
        ),
        c.env.DB.prepare("INSERT INTO staff_invites (code, shop_id, role, created_by, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?)").bind(
          code,
          shopId,
          role,
          c.var.user!.id,
          t,
          t + INVITE_SEC
        ),
      ]);
      return c.json({ code, role, expires_at: t + INVITE_SEC });
    } catch {
      // รหัสชนกับของเดิม (โอกาสน้อยมาก) → สุ่มใหม่
    }
  }
  return c.json({ error: "สร้างรหัสไม่สำเร็จ ลองใหม่อีกครั้ง" }, 500);
});

shopStaff.post("/staff/invites/:code/revoke", async (c) => {
  const shopId = ownerShop(c);
  if (!shopId) return c.json({ error: "ส่วนนี้เจ้าของร้านเท่านั้น" }, 403);
  await c.env.DB.prepare("UPDATE staff_invites SET revoked_at = ? WHERE code = ? AND shop_id = ? AND used_at IS NULL AND revoked_at IS NULL")
    .bind(now(), c.req.param("code"), shopId)
    .run();
  return c.json({ ok: true });
});

// เปลี่ยนสิทธิ์
shopStaff.patch("/staff/:id", async (c) => {
  const shopId = ownerShop(c);
  if (!shopId) return c.json({ error: "ส่วนนี้เจ้าของร้านเท่านั้น" }, 403);
  const role = (await c.req.json<Record<string, unknown>>().catch(() => ({}) as Record<string, unknown>)).role;
  if (!isStaffRole(role)) return c.json({ error: "บทบาทไม่ถูกต้อง" }, 400);
  const st = await c.env.DB.prepare("SELECT user_id, role FROM shop_staff WHERE id = ? AND shop_id = ? AND removed_at IS NULL")
    .bind(c.req.param("id"), shopId)
    .first<{ user_id: string; role: string }>();
  if (!st) return c.json({ error: "ไม่พบพนักงาน" }, 404);
  if (st.role === role) return c.json({ ok: true });
  const stmts = [c.env.DB.prepare("UPDATE shop_staff SET role = ? WHERE id = ?").bind(role, c.req.param("id"))];
  if (st.role === "delivery") stmts.push(releaseDeliveries(c.env, shopId, st.user_id));
  await c.env.DB.batch(stmts);
  c.executionCtx.waitUntil(
    notify(c.env, st.user_id, {
      kind: "staff_role",
      title: ["ร้านเปลี่ยนสิทธิ์ของคุณ", "Your shop role changed"],
      body: [`ตอนนี้คุณเป็น${ROLE_TH[role]}`, `You are now ${ROLE_EN[role]}`],
      url: "/shop",
    })
  );
  return c.json({ ok: true });
});

// เอาออกจากร้าน
shopStaff.post("/staff/:id/remove", async (c) => {
  const shopId = ownerShop(c);
  if (!shopId) return c.json({ error: "ส่วนนี้เจ้าของร้านเท่านั้น" }, 403);
  const st = await c.env.DB.prepare("SELECT user_id FROM shop_staff WHERE id = ? AND shop_id = ? AND removed_at IS NULL")
    .bind(c.req.param("id"), shopId)
    .first<{ user_id: string }>();
  if (!st) return c.json({ error: "ไม่พบพนักงาน" }, 404);
  await c.env.DB.batch([
    c.env.DB.prepare("UPDATE shop_staff SET removed_at = ?, removed_by = 'owner' WHERE id = ?").bind(now(), c.req.param("id")),
    releaseDeliveries(c.env, shopId, st.user_id),
  ]);
  return c.json({ ok: true });
});

// พนักงานส่งของร้าน (ไว้เลือกมอบออเดอร์) — เจ้าของและหน้าร้าน
shopStaff.get("/staff/couriers", async (c) => {
  const ctx = c.var.staff;
  if (!ctx || ctx.role === "delivery" || c.var.help) return c.json({ error: "ไม่มีสิทธิ์" }, 403);
  const { results } = await c.env.DB.prepare(
    `SELECT st.user_id AS id, u.name, st.on_duty > 0 AS on_duty,
       (SELECT COUNT(*) FROM orders o WHERE o.courier_id = st.user_id AND o.shop_id = st.shop_id AND o.status IN ('preparing','delivering')) AS active_jobs
     FROM shop_staff st JOIN users u ON u.id = st.user_id
     WHERE st.shop_id = ? AND st.role = 'delivery' AND st.removed_at IS NULL ORDER BY st.on_duty > 0 DESC, u.name`
  )
    .bind(ctx.shopId)
    .all<{ id: string; name: string; active_jobs: number; on_duty: number }>();
  return c.json({ couriers: results.map((r) => ({ ...r, name: shortName(r.name) })) });
});

// มอบออเดอร์ส่งให้พนักงานส่ง (courier_id = null คือร้านส่งเอง)
shopStaff.post("/orders/:id/assign", async (c) => {
  const ctx = c.var.staff;
  if (!ctx || ctx.role === "delivery" || c.var.help) return c.json({ error: "ไม่มีสิทธิ์" }, 403);
  const row = await c.env.DB.prepare("SELECT * FROM orders WHERE id = ? AND shop_id = ?").bind(c.req.param("id"), ctx.shopId).first<Order>();
  if (!row) return c.json({ error: "ไม่พบออเดอร์" }, 404);
  // เพิ่งกดรับออเดอร์ ยังไม่ครบ 10 วินาที: มอบงาน = แน่ใจแล้ว แจ้งลูกค้าเลย
  const { order: o, after } = await settleStep(c.env, row);
  if (after) c.executionCtx.waitUntil(after);
  if (o.method !== "delivery" || !["preparing", "delivering"].includes(o.status)) return c.json({ error: "มอบได้เฉพาะออเดอร์ส่งที่ยังไม่ถึงลูกค้า" }, 409);
  const raw = (await c.req.json<Record<string, unknown>>().catch(() => ({}) as Record<string, unknown>)).courier_id;
  const courierId = typeof raw === "string" && raw ? raw : null;
  if (courierId && courierId !== o.courier_id) {
    const who = await courierOf(c.env, ctx.shopId, courierId);
    if (!who) return c.json({ error: "ไม่พบพนักงานส่งคนนี้ในร้าน" }, 404);
    if (!who.on_duty) return c.json({ error: "พนักงานส่งคนนี้ปิดรับงานอยู่ เลือกคนอื่นหรือส่งเอง" }, 409);
  }
  await c.env.DB.prepare(
    "UPDATE orders SET courier_id = ?1, chat_seen_courier = CASE WHEN courier_id IS ?1 THEN chat_seen_courier ELSE COALESCE(chat_seen_shop, 0) END WHERE id = ?2"
  )
    .bind(courierId, o.id)
    .run();
  if (courierId && courierId !== o.courier_id)
    c.executionCtx.waitUntil(
      notify(c.env, courierId, {
        kind: "staff_job",
        title: ["มีงานส่งใหม่", "New delivery"],
        body: [`#${o.code} ร้านมอบให้คุณไปส่ง`, `#${o.code} was assigned to you`],
        url: "/shop/deliveries",
      })
    );
  // คนเดิมต้องรู้ว่าไม่ต้องไปส่งแล้ว ไม่ใช่งานหายไปเฉย ๆ
  if (o.courier_id && o.courier_id !== courierId) c.executionCtx.waitUntil(notify(c.env, o.courier_id, jobGoneNote(o.code, "moved")));
  return c.json({ ok: true });
});

// พนักงานเปิด/ปิดรับงานเอง · งานที่รับไว้แล้วต้องส่งให้จบ
shopStaff.post("/duty", rateLimit("staff-duty", 60, 3600), async (c) => {
  const ctx = c.var.staff;
  if (!ctx || ctx.role === "owner" || c.var.help) return c.json({ error: "สำหรับพนักงาน" }, 403);
  const on = (await c.req.json<Record<string, unknown>>().catch(() => ({}) as Record<string, unknown>)).on;
  if (typeof on !== "boolean") return c.json({ error: "ข้อมูลไม่ถูกต้อง" }, 400);
  const changed = await setDuty(c.env, ctx.shopId, c.var.user!.id, on);
  if (changed && !on) c.executionCtx.waitUntil(warnIfNobody(c.env, ctx.shopId, ctx.role, now()));
  return c.json({ ok: true, on_duty: on });
});

// งานส่งของฉัน (พนักงานส่ง)
shopStaff.get("/deliveries", async (c) => {
  const ctx = c.var.staff;
  if (ctx?.role !== "delivery") return c.json({ error: "สำหรับพนักงานส่ง" }, 403);
  const me = c.var.user!.id;
  const { results: rows } = await c.env.DB.prepare(
    `SELECT o.*, u.name AS customer_name, st.from_status, st.to_status, st.pressed_at FROM orders o JOIN users u ON u.id = o.customer_id
       LEFT JOIN order_steps st ON st.order_id = o.id
     WHERE o.shop_id = ? AND o.courier_id = ? AND o.method = 'delivery'
       AND (o.status IN ('preparing','delivering') OR (o.status IN ('delivered','completed') AND o.updated_at > ?))
     ORDER BY o.status = 'delivering' DESC, o.created_at`
  )
    .bind(ctx.shopId, me, now() - 6 * 3600)
    .all<Order & { customer_name: string } & Pick<Step, "from_status" | "to_status" | "pressed_at">>();
  // เพิ่งกดออกไปส่ง: คนส่งเห็นว่ากำลังไปส่งแล้ว
  const results = rows.map((o) => applyStep(o, o.from_status && o));
  const ids = results.map((o) => o.id);
  const items = ids.length
    ? (
        await c.env.DB.prepare(`SELECT order_id, name, qty, options_text FROM order_items WHERE order_id IN (${ids.map(() => "?").join(",")})`)
          .bind(...ids)
          .all<{ order_id: string; name: string; qty: number; options_text: string | null }>()
      ).results
    : [];
  const shop = await c.env.DB.prepare("SELECT name, lat, lng FROM shops WHERE id = ?")
    .bind(ctx.shopId)
    .first<{ name: string; lat: number | null; lng: number | null }>();
  const chats = await orderChats(
    c.env,
    results.map((o) => ({ id: o.id, seen: o.chat_seen_courier ?? 0, cleared: o.chat_cleared_shop ?? 0 })),
    "customer"
  );
  const lastOf = async (o: Order) => {
    const m = chats.get(o.id)?.last;
    return m ? chatLast(JSON.stringify({ ...m, body: await openChat(c.env, m.body) }), o.chat_seen_customer ?? null) : null;
  };
  const lasts = new Map(await Promise.all(results.map(async (o) => [o.id, await lastOf(o)] as const)));
  return c.json({
    shop,
    on_duty: await dutyOf(c.env, ctx.shopId, me),
    jobs: results.map((o) => {
      const v = orderView(o);
      return {
        id: v.id,
        code: v.code,
        status: v.status,
        total: v.total,
        paid: Boolean(o.paid_at),
        customer_name: shortName(o.customer_name),
        // เบอร์ลูกค้าเห็นเฉพาะระหว่างไปส่ง ส่งถึงแล้วหายไป (เจ้าของตัดสิน 25 ธ.ค. 2569)
        phone: o.status === "delivering" ? (v.phone ?? null) : null,
        delivery_lat: o.delivery_lat,
        delivery_lng: o.delivery_lng,
        delivery_note: o.delivery_note,
        distance_m: o.distance_m,
        queue_no: o.queue_no ?? null,
        arrived_at: o.arrived_at ?? null,
        updated_at: o.updated_at,
        // แชทกับลูกค้า: ข้อความล่าสุด และที่คนส่งคนนี้ยังไม่อ่าน (หน้าร้านอ่านแล้วไม่นับแทนกัน)
        chat_unread: chats.get(o.id)?.unread ?? 0,
        chat_last: lasts.get(o.id) ?? null,
        // รูปตอนส่งถึง: GET /orders/:id/messages/:photo/photo
        photo: o.delivered_photo ?? null,
        items: items.filter((i) => i.order_id === o.id).map(({ name, qty, options_text }) => ({ name, qty, options_text })),
      };
    }),
  });
});

const NO_JOB = "ไม่พบงานนี้ หรือร้านมอบให้คนอื่นแล้ว";
const myJob = (c: Context<AppEnv>, shopId: string) =>
  c.env.DB.prepare("SELECT * FROM orders WHERE id = ? AND shop_id = ? AND courier_id = ?").bind(c.req.param("id"), shopId, c.var.user!.id).first<Order>();

/** ถึงจุดส่งแล้ว: เรียกลูกค้าออกมารับ · กดซ้ำได้ ลูกค้าได้แจ้งเตือนครั้งเดียว */
shopStaff.post("/deliveries/:id/here", async (c) => {
  const ctx = c.var.staff;
  if (ctx?.role !== "delivery") return c.json({ error: "สำหรับพนักงานส่ง" }, 403);
  const t = now();
  const mine = await myJob(c, ctx.shopId);
  if (!mine) return c.json({ error: NO_JOB }, 404);
  // กดออกไปส่งไว้ยังไม่ครบ 10 วินาที: แจ้งลูกค้าขั้นนั้นก่อน
  const { order: o, after } = await settleStep(c.env, mine);
  if (after) c.executionCtx.waitUntil(after);
  if (o.status !== "delivering") return c.json({ error: "งานนี้ไม่ได้อยู่ระหว่างไปส่ง" }, 409);
  const r = await c.env.DB.prepare("UPDATE orders SET arrived_at = ?, updated_at = ? WHERE id = ? AND status = 'delivering' AND arrived_at IS NULL")
    .bind(t, t, o.id)
    .run();
  if (r.meta.changes) {
    c.executionCtx.waitUntil(
      notify(c.env, o.customer_id, {
        kind: "order_arrived",
        title: ["คนส่งมาถึงแล้ว", "Your delivery is here"],
        body: [`#${o.code} ออกมารับได้เลย`, `#${o.code} please come out to collect it`],
        url: `/o/${o.id}`,
      })
    );
    c.executionCtx.waitUntil(syncLive(c.env, ctx.shopId, t));
    c.executionCtx.waitUntil(tellRoom(c.env, o.id));
  }
  return c.json({ ok: true });
});

const COURIER_STEP = { out: ["preparing", "delivering"], done: ["delivering", "delivered"] } as const;

const hasFile = (c: Context<AppEnv>) => (c.req.header("Content-Type") ?? "").startsWith("multipart/form-data");

/** ออกไปส่ง / ส่งถึงแล้ว · done แนบรูปมาด้วยได้ (multipart ช่อง file) · ไม่แนบ = ส่งถึงโดยไม่มีรูป (แอปรุ่นเก่า) */
shopStaff.post("/deliveries/:id/:step{out|done}", async (c) => {
  const ctx = c.var.staff;
  if (ctx?.role !== "delivery") return c.json({ error: "สำหรับพนักงานส่ง" }, 403);
  const step = c.req.param("step") as "out" | "done";
  const [from, to] = COURIER_STEP[step];
  const mine = await myJob(c, ctx.shopId);
  if (!mine) return c.json({ error: NO_JOB }, 404);
  if (step === "out" && (await stepAsk(c)).undo) {
    const held = mine.status === from ? await holdStep(c.env, mine, to) : null;
    if (!held) return c.json({ error: ORDER_MOVED }, 409);
    if (held.after) c.executionCtx.waitUntil(held.after);
    return c.json({ ok: true, status: to, photo: null, undo: held.undo });
  }
  // ส่งถึงภายใน 10 วินาทีหลังกดออกไปส่ง: แจ้งขั้นแรกก่อน
  const { order: o, after } = await settleStep(c.env, mine);
  if (after) c.executionCtx.waitUntil(after);
  if (o.status !== from) return c.json({ error: ORDER_MOVED }, 409);
  const up = step === "done" && hasFile(c) ? await readImageUpload(c, deliveryPhotoBytes(c.env)) : null;
  if (up && "error" in up) return c.json({ error: up.error }, 400);
  const photo = up ? await storeDeliveryPhoto(c.env, o.id, up) : null;
  const t = now();
  // ออกจากร้าน: เก็บเวลาจริงเหมือนตอนร้านกดเอง (ลูกค้าเห็นว่าออกจากร้านกี่โมง)
  const extra = to === "delivering" ? ", ready_at = COALESCE(ready_at, ?)" : ", delivered_photo = ?";
  const r = await c.env.DB.prepare(`UPDATE orders SET status = ?, updated_at = ?${extra} WHERE id = ? AND status = ? AND courier_id = ?`)
    .bind(to, t, to === "delivering" ? t : (photo?.id ?? null), o.id, from, c.var.user!.id)
    .run();
  if (!r.meta.changes) {
    await dropDeliveryPhoto(c.env, photo);
    return c.json({ error: ORDER_MOVED }, 409);
  }
  if (photo) await postDeliveryPhoto(c.env, o, photo, t);
  const note = statusNote(to, o.code, o.id);
  if (note && photo) note.body = [`#${o.code} ส่งถึงจุดส่งแล้ว มีรูปให้ดู`, `#${o.code} has arrived, with a photo`];
  if (note) c.executionCtx.waitUntil(notify(c.env, o.customer_id, note));
  c.executionCtx.waitUntil(syncLive(c.env, ctx.shopId, t));
  c.executionCtx.waitUntil(tellRoom(c.env, o.id));
  return c.json({ ok: true, status: to, photo: photo?.id ?? null });
});

/** ย้อนกลับ "ออกไปส่ง" ภายใน 10 วินาที */
shopStaff.post("/deliveries/:id/undo", async (c) => {
  const ctx = c.var.staff;
  if (ctx?.role !== "delivery") return c.json({ error: "สำหรับพนักงานส่ง" }, 403);
  const o = await myJob(c, ctx.shopId);
  if (!o) return c.json({ error: NO_JOB }, 404);
  return undoAnswer(c, o);
});

/** ลืมถ่าย หรือถ่ายใหม่: ส่งรูปตามหลังได้จนกว่าแชทจะปิด · รูปล่าสุดขึ้นหน้าออเดอร์ของลูกค้า */
shopStaff.post("/deliveries/:id/photo", rateLimit("delivery-photo", 30, 3600), async (c) => {
  const ctx = c.var.staff;
  if (ctx?.role !== "delivery") return c.json({ error: "สำหรับพนักงานส่ง" }, 403);
  const o = await c.env.DB.prepare("SELECT * FROM orders WHERE id = ? AND shop_id = ? AND courier_id = ?")
    .bind(c.req.param("id"), ctx.shopId, c.var.user!.id)
    .first<Order>();
  if (!o) return c.json({ error: "ไม่พบงานนี้ หรือร้านมอบให้คนอื่นแล้ว" }, 404);
  if (!["delivered", "completed"].includes(o.status)) return c.json({ error: "กดส่งถึงแล้วก่อน จึงส่งรูปได้" }, 409);
  if ((await chatGate(c.env, o)).closed) return c.json({ error: "ออเดอร์จบเกิน 24 ชม. แล้ว ส่งรูปไม่ได้" }, 409);
  if (!hasFile(c)) return c.json({ error: "กรุณาเลือกรูป" }, 400);
  const up = await readImageUpload(c, deliveryPhotoBytes(c.env));
  if ("error" in up) return c.json({ error: up.error }, 400);
  const photo = await storeDeliveryPhoto(c.env, o.id, up);
  // ไม่ขยับ updated_at: ใช้นับเวลาปิดแชทและลบข้อมูล
  await c.env.DB.prepare("UPDATE orders SET delivered_photo = ? WHERE id = ?").bind(photo.id, o.id).run();
  await postDeliveryPhoto(c.env, o, photo, now());
  c.executionCtx.waitUntil(
    notify(c.env, o.customer_id, {
      kind: "order_photo",
      title: ["มีรูปตอนส่งถึง", "Delivery photo"],
      body: [`#${o.code} คนส่งส่งรูปจุดที่วางของให้แล้ว`, `#${o.code} the courier sent a photo`],
      url: `/o/${o.id}`,
    })
  );
  c.executionCtx.waitUntil(tellRoom(c.env, o.id));
  return c.json({ ok: true, photo: photo.id });
});

// ======================================================================
// เข้าร่วมร้านด้วยรหัสเชิญ (/api/staff/...): ผู้ใช้ทั่วไปที่เข้าสู่ระบบแล้ว
// ======================================================================
export const staffJoin = new Hono<AppEnv>();
staffJoin.use("/staff/*", requireUser);

async function findInvite(c: Context<AppEnv>, raw: unknown) {
  const code = normalizeInvite(raw);
  if (!code) return { error: "รหัสเชิญมี 6 ตัว ตัวอักษรและตัวเลข" };
  const inv = await c.env.DB.prepare("SELECT * FROM staff_invites WHERE code = ?").bind(code).first<Invite>();
  if (!inv || inv.revoked_at) return { error: "ไม่พบรหัสนี้ เช็กตัวอักษรอีกครั้ง" };
  if (inv.used_at) return { error: "รหัสนี้มีคนใช้แล้ว ขอรหัสใหม่จากเจ้าของร้าน" };
  if (inv.expires_at <= now()) return { error: "รหัสนี้หมดอายุแล้ว ขอรหัสใหม่จากเจ้าของร้าน (รหัสใช้ได้ 48 ชั่วโมง และครั้งเดียว)" };
  return { inv };
}

// ร้านของฉัน (ถ้าเป็นพนักงานอยู่)
staffJoin.get("/staff/me", async (c) => {
  const ctx = await staffContext(c.env, c.var.user!.id);
  if (!ctx) return c.json({ shop: null, role: null });
  const s = await c.env.DB.prepare("SELECT id, name, image_key FROM shops WHERE id = ?")
    .bind(ctx.shopId)
    .first<{ id: string; name: string; image_key: string | null }>();
  return c.json({ shop: s ? { id: s.id, name: s.name, image_url: imageUrl(s.image_key) } : null, role: ctx.role });
});

// ดูว่ารหัสนี้เป็นของร้านไหน บทบาทอะไร (ก่อนกดเข้าร่วม)
staffJoin.post("/staff/preview", rateLimit("staff-code", 15, 600), async (c) => {
  const b = await c.req.json<Record<string, unknown>>().catch(() => ({}) as Record<string, unknown>);
  const f = await findInvite(c, b.code);
  if (!f.inv) return c.json({ error: f.error }, 404);
  const s = await c.env.DB.prepare("SELECT name, image_key FROM shops WHERE id = ?").bind(f.inv.shop_id).first<{ name: string; image_key: string | null }>();
  return c.json({ shop: { name: s?.name ?? "", image_url: imageUrl(s?.image_key ?? null) }, role: f.inv.role, expires_at: f.inv.expires_at });
});

staffJoin.post("/staff/join", rateLimit("staff-code", 15, 600), async (c) => {
  const user = c.var.user!;
  if (user.shop_terms_version !== SHOP_TERMS_VERSION) return c.json({ error: "กดยอมรับข้อกำหนดสำหรับร้านค้าก่อนเข้าร่วมร้าน", needs: "shop_terms" }, 403);
  const b = await c.req.json<Record<string, unknown>>().catch(() => ({}) as Record<string, unknown>);
  const current = await staffContext(c.env, user.id);
  if (current?.role === "owner") return c.json({ error: "บัญชีนี้เป็นเจ้าของร้านอยู่แล้ว ใช้บัญชีอื่นเข้าร่วมเป็นพนักงาน" }, 409);
  if (current) return c.json({ error: "คุณเป็นพนักงานร้านอื่นอยู่ ออกจากร้านเดิมก่อน" }, 409);
  const f = await findInvite(c, b.code);
  if (!f.inv) return c.json({ error: f.error }, 404);
  const t = now();
  // ใช้รหัสได้ครั้งเดียว: จองรหัสก่อน แล้วค่อยเพิ่มพนักงาน
  const used = await c.env.DB.prepare(
    "UPDATE staff_invites SET used_by = ?, used_at = ? WHERE code = ? AND used_at IS NULL AND revoked_at IS NULL AND expires_at > ?"
  )
    .bind(user.id, t, f.inv.code, t)
    .run();
  if (!used.meta.changes) return c.json({ error: "รหัสนี้มีคนใช้แล้ว ขอรหัสใหม่จากเจ้าของร้าน" }, 409);
  try {
    await c.env.DB.prepare("INSERT INTO shop_staff (id, shop_id, user_id, role, invite_code, created_at) VALUES (?, ?, ?, ?, ?, ?)")
      .bind(newId(), f.inv.shop_id, user.id, f.inv.role, f.inv.code, t)
      .run();
  } catch {
    await c.env.DB.prepare("UPDATE staff_invites SET used_by = NULL, used_at = NULL WHERE code = ?").bind(f.inv.code).run();
    return c.json({ error: "คุณเป็นพนักงานร้านอื่นอยู่ ออกจากร้านเดิมก่อน" }, 409);
  }
  const owner = await c.env.DB.prepare("SELECT owner_id FROM shops WHERE id = ?").bind(f.inv.shop_id).first<{ owner_id: string }>();
  if (owner)
    c.executionCtx.waitUntil(
      notify(c.env, owner.owner_id, {
        kind: "staff_joined",
        title: ["มีพนักงานเข้าร่วมร้าน", "A staff member joined"],
        body: [`${shortName(user.name)} เข้าร่วมเป็น${ROLE_TH[f.inv.role]}`, `${shortName(user.name)} joined as ${ROLE_EN[f.inv.role]}`],
        url: "/shop/staff",
      })
    );
  return c.json({ ok: true, role: f.inv.role });
});

// ออกจากร้าน (พนักงานกดเอง)
staffJoin.post("/staff/leave", async (c) => {
  const st = await c.env.DB.prepare("SELECT id, shop_id FROM shop_staff WHERE user_id = ? AND removed_at IS NULL")
    .bind(c.var.user!.id)
    .first<{ id: string; shop_id: string }>();
  if (!st) return c.json({ ok: true });
  await c.env.DB.batch([
    c.env.DB.prepare("UPDATE shop_staff SET removed_at = ?, removed_by = 'self' WHERE id = ?").bind(now(), st.id),
    releaseDeliveries(c.env, st.shop_id, c.var.user!.id),
  ]);
  return c.json({ ok: true });
});
