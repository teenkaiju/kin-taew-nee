/** แจ้งเตือนสด (Dynamic Island · หน้าจอล็อก · Android Live Update): ออเดอร์อยู่ขั้นไหนและโชว์อะไร
 *  กติกาหน้าตา docs/LIVE-NOTIFICATIONS.md · ไม่มีเวลาคาดการณ์ มีแต่ข้อมูลจริง (เจ้าของตัดสิน 26 ธ.ค. 2569) */
import { SCHEDULED_QUEUE_LEAD } from "./queue.ts";

/** ชื่อขั้นที่ส่งให้แอป · เพิ่มได้ ห้ามเปลี่ยนชื่อ (แอปที่ลงไปแล้วอ่านอยู่) */
export const LIVE_PHASES = ["waiting", "answer", "cooking", "next", "ready", "out", "here", "done", "cancelled"] as const;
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
};

/** รอร้านรับนานเท่านี้ถึงเริ่มบอกว่ารอมากี่นาที */
export const LIVE_SLOW_MIN = 10;
/** จบแล้วการ์ดบนหน้าจอล็อกอยู่ต่อกี่วินาที */
export const LIVE_LINGER = 15 * 60;

export type LiveInput = {
  method: string;
  status: string;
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

/** null = ออเดอร์นี้ไม่ต้องมีแจ้งเตือนสด (ยังไม่จ่าย หรือนัดรับที่ยังไม่ใกล้เวลา) */
export function liveState(o: LiveInput, t: number): LiveState | null {
  const s = (phase: LivePhase, more: Partial<LiveState> = {}): LiveState => ({ phase, ahead: null, pin: null, left: null, waited: null, ...more });
  switch (o.status) {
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
