/** แจ้งเตือนสด (Dynamic Island · หน้าจอล็อก · Android Live Update): ออเดอร์อยู่ขั้นไหนและโชว์อะไร
 *  กติกาหน้าตา docs/LIVE-NOTIFICATIONS.md · ไม่มีเวลาคาดการณ์ มีแต่ข้อมูลจริง (เจ้าของตัดสิน 26 ธ.ค. 2569) */
import { SCHEDULED_QUEUE_LEAD } from "./queue.ts";

/** ชื่อขั้นที่ส่งให้แอป · เพิ่มได้ ห้ามเปลี่ยนชื่อ (แอปที่ลงไปแล้วอ่านอยู่) */
export const LIVE_PHASES = ["pay", "payshop", "slip", "waiting", "answer", "cooking", "next", "ready", "out", "here", "done", "cancelled"] as const;
export type LivePhase = (typeof LIVE_PHASES)[number];

export type LiveState = {
  phase: LivePhase;
  /** คิวก่อนหน้า (เฉพาะ cooking) */
  ahead: number | null;
  /** รหัสรับ (เฉพาะ ready) */
  pin: string | null;
  /** เวลาที่ออกจากร้านจริง วินาที (เฉพาะ out) */
  left: number | null;
  /** รอร้านรับมากี่นาทีแล้ว ปัดลงทีละ 5 เริ่มบอกเมื่อครบ LIVE_SLOW_MIN */
  waited: number | null;
  /** QR จ่ายเงินใช้ได้ถึงเมื่อไหร่ วินาที (เฉพาะ pay · เป็นเวลาหมดอายุจริง เครื่องนับถอยหลังเองได้โดยไม่ต้องมี Push) */
  until: number | null;
  /** ยอดที่ต้องจ่าย สตางค์ (เฉพาะก่อนจ่าย · เจ้าของตัดสิน 26 ธ.ค. 2569 จ่ายแล้วห้ามโชว์) */
  total: number | null;
  /** QR หมดอายุแล้วขอใหม่ได้ (pay = จะขอได้เมื่อหมดอายุ) */
  renew: boolean;
};

/** รอร้านรับนานเท่านี้ถึงเริ่มบอกว่ารอมากี่นาที */
export const LIVE_SLOW_MIN = 10;
/** QR หมดอายุแล้วยังชวนแนบสลิปต่ออีกกี่วินาที · เกินนี้ถือว่าไม่ได้จ่าย เอาการ์ดออก (แนบในแอปได้ตามเดิม) */
export const LIVE_SLIP_WAIT = 30 * 60;
/** ขอ QR ใหม่ได้ภายในกี่วินาทีหลังสั่ง · เท่ากับที่โค้ดส่วนลดและช่วงนัดรับกันสิทธิ์ไว้ให้ออเดอร์ที่ยังไม่จ่าย */
export const QR_RENEW_WINDOW = 30 * 60;
export const canRenewQr = (o: { pay_method?: string | null; created_at?: number }, t: number) =>
  o.pay_method !== "payshop" && t < (o.created_at ?? 0) + QR_RENEW_WINDOW;
/** จบแล้วการ์ดบนหน้าจอล็อกอยู่ต่อกี่วินาที */
export const LIVE_LINGER = 15 * 60;

export type LiveInput = {
  method: string;
  status: string;
  pay_method?: string | null;
  qr_expires_at?: number | null;
  created_at?: number;
  total?: number;
  pickup_code?: string | null;
  pickup_at?: number | null;
  ready_at?: number | null;
  slip_uploaded_at?: number | null;
  arrived_at?: number | null;
  /** คิวก่อนหน้า · null = ไม่มีเลขคิว */
  ahead: number | null;
  /** ร้านเสนอเมนูแทนแล้วรอลูกค้าตอบ */
  asking: boolean;
};

/** null = ออเดอร์นี้ไม่ต้องมีแจ้งเตือนสด (ทิ้งไว้ไม่จ่าย หรือนัดรับที่ยังไม่ใกล้เวลา) */
export function liveState(o: LiveInput, t: number): LiveState | null {
  const s = (phase: LivePhase, more: Partial<LiveState> = {}): LiveState => ({
    phase,
    ahead: null,
    pin: null,
    left: null,
    waited: null,
    until: null,
    total: null,
    renew: false,
    ...more,
  });
  switch (o.status) {
    // ออกไปจ่ายในแอปธนาคารแล้วกดกลับมาแนบสลิปได้ (เจ้าของเสนอ 26 ธ.ค. 2569)
    case "pending_payment":
    case "awaiting_slip": {
      if (o.pay_method === "payshop") return t < (o.created_at ?? 0) + LIVE_SLIP_WAIT ? s("payshop", { total: o.total ?? null }) : null;
      const end = o.qr_expires_at ?? 0;
      return t < end
        ? s("pay", { until: end, total: o.total ?? null, renew: canRenewQr(o, end) })
        : t < end + LIVE_SLIP_WAIT
          ? s("slip", { total: o.total ?? null, renew: canRenewQr(o, t) })
          : null;
    }
    case "slip_review":
    case "preparing": {
      if (o.pickup_at && o.pickup_at > t + SCHEDULED_QUEUE_LEAD) return null;
      if (o.asking) return s("answer");
      if (o.status === "slip_review") {
        const min = o.slip_uploaded_at ? Math.floor((t - o.slip_uploaded_at) / 60) : 0;
        return s("waiting", { waited: min >= LIVE_SLOW_MIN ? min - (min % 5) : null });
      }
      return o.ahead === 0 ? s("next") : s("cooking", { ahead: o.ahead });
    }
    case "ready":
      return s("ready", { pin: o.pickup_code ?? null });
    case "delivering":
      return o.arrived_at ? s("here") : s("out", { left: o.ready_at ?? null });
    case "delivered":
    case "served":
    case "completed":
      return s("done");
    case "cancelled":
    case "rejected":
      return s("cancelled");
    default:
      return null;
  }
}

/** ขั้นที่ลูกค้าต้องรู้ทันที = เครื่องสั่นและจอติด · ขั้นอื่นเปลี่ยนเงียบๆ */
export function liveAlert(phase: LivePhase): { title: string; body: string } | null {
  switch (phase) {
    case "ready":
      return { title: "พร้อมรับแล้ว", body: "ไปรับที่ร้านได้เลย" };
    case "answer":
      return { title: "ร้านรอคำตอบจากคุณ", body: "ร้านเสนอเปลี่ยนเมนู กดดูและตอบ" };
    case "out":
      return { title: "กำลังไปส่ง", body: "อาหารออกจากร้านแล้ว" };
    case "here":
      return { title: "คนส่งมาถึงแล้ว", body: "ออกมารับได้เลย" };
    case "cancelled":
      return { title: "ออเดอร์ถูกยกเลิก", body: "กดดูรายละเอียด" };
    default:
      return null;
  }
}

export const liveEnded = (phase: LivePhase) => phase === "done" || phase === "cancelled";
