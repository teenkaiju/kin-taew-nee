/** ร้านเลื่อนสถานะแล้วย้อนกลับได้ 10 วินาที (#214) · เซิร์ฟเวอร์เป็นคนนับและแจ้งลูกค้า เครื่องนี้แค่แสดงเวลาที่เหลือ */
import { useSyncExternalStore } from "react";
import { api } from "@/lib/api.ts";
import { t } from "@/lib/i18n.ts";
import { toast } from "@/lib/motion.tsx";
import { playSound } from "@/lib/sound.ts";
import { BOARD_EVENT } from "@/features/shop/components/WalkinPanel.tsx";

export type Held = {
  order: string;
  code: string;
  id: string;
  to: string;
  ends: number;
  /** ที่อยู่คำสั่งย้อนกลับ: หน้าร้านหรือคนส่ง */
  path: string;
};
type State = {
  held: Held[];
  /** ออเดอร์ที่เพิ่งย้อนกลับ: ห้องแชทบอกว่ายังไม่ได้แจ้งลูกค้า */
  undone: string | null;
  /** ย้อนไม่ทัน: ลูกค้าได้รับแจ้งแล้ว */
  late: Held | null;
};
type Answer = { status?: string; undo?: { id: string; to: string; left_ms: number } | null };

let state: State = { held: [], undone: null, late: null };
const subs = new Set<() => void>();
function set(next: Partial<State>) {
  state = { ...state, ...next };
  subs.forEach((f) => f());
}
export const useUndo = () =>
  useSyncExternalStore(
    (f) => (subs.add(f), () => void subs.delete(f)),
    () => state
  );

const drop = (id: string) => set({ held: state.held.filter((h) => h.id !== id) });

/** ส่งไปกับคำสั่งเลื่อนสถานะ · from = สถานะบนจอ: อีกเครื่องกดไปก่อนแล้วจะไม่ข้ามขั้น */
export const stepBody = (from: string) => ({ undo: true, from });

/** จำคำตอบของคำสั่งเลื่อนสถานะ · ไม่มี undo = แจ้งลูกค้าไปแล้ว ย้อนไม่ได้ */
export function hold(o: { id: string; code: string }, r: Answer, path = `/shop/orders/${o.id}/undo`) {
  const others = state.held.filter((h) => h.order !== o.id);
  if (!r?.undo) return set({ held: others, undone: null });
  const { id, to, left_ms } = r.undo;
  set({ held: [...others, { order: o.id, code: o.code, id, to, ends: Date.now() + left_ms, path }], undone: null });
  setTimeout(() => drop(id), left_ms);
}

/** ย้อนกลับ 1 ออเดอร์หรือทั้งชุด */
export async function undo(list: Held[]) {
  const back: Held[] = [];
  await Promise.all(
    list.map(async (h) => {
      drop(h.id);
      try {
        await api(h.path, { method: "POST", json: { id: h.id } });
        back.push(h);
      } catch (e: any) {
        if (e.code === "too_late") set({ late: h });
        else {
          playSound("error");
          toast(t(e.message));
        }
      }
    })
  );
  if (back.length) {
    set({ undone: back[0]!.order });
    toast(back.length === 1 ? t("ย้อน #{0} แล้ว ยังไม่ได้แจ้งลูกค้า", { 0: back[0]!.code }) : t("ย้อน {n} ออเดอร์แล้ว ยังไม่ได้แจ้งลูกค้า", { n: back.length }));
  }
  window.dispatchEvent(new Event(BOARD_EVENT));
}

export const closeLate = () => set({ late: null });

export const STEP_DONE: Record<string, string> = {
  preparing: "รับออเดอร์แล้ว",
  ready: "พร้อมรับแล้ว",
  delivering: "ออกไปส่งแล้ว",
  served: "เสิร์ฟแล้ว",
};
/** ข้อความบอกลูกค้าเมื่อย้อนไม่ทัน */
export const SORRY: Record<string, string> = {
  preparing: "ขอโทษ ขอตรวจสลิปอีกครั้งก่อน",
  ready: "ขอโทษ ยังไม่เสร็จ",
  delivering: "ขอโทษ ยังไม่ได้ออกไปส่ง",
  served: "ขอโทษ ยังไม่เสร็จ",
};
