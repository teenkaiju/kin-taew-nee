/**
 * หน้าแรกไม่กระโดดระหว่างโหลด: โฆษณาและ "สั่งอีกครั้ง" มาช้ากว่าส่วนอื่น ถ้าแทรกทีหลังจะดันสิ่งที่คนกำลังจะกด
 * - ส่วนล่างของหน้าขึ้นพร้อมกันครั้งเดียวเมื่อข้อมูลมาครบ (useReady) · ข้อมูลช้าเกินไปไม่รอ
 * - จำไว้ในเครื่องว่าครั้งก่อนมีส่วนไหนและสูงเท่าไร (ไม่มีข้อมูลส่วนตัว) → จองที่ว่างไว้ให้ตรง
 * - มาช้าและไม่ได้จองที่ไว้: ขึ้นเฉพาะถ้ายังไม่แตะหรือเลื่อนจอ ไม่งั้นรอเปิดครั้งหน้า
 */
import { useEffect, useRef, useState } from "react";

const KEY = "ktn_home_slots";
/** banner = จำนวนโฆษณา · again = ความสูงของ "สั่งอีกครั้ง" (จุด) · 0 = ครั้งก่อนไม่มี */
export type HomeSlots = { banner: number; again: number };

export function readSlots(): HomeSlots | null {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<HomeSlots> | null;
    return v && Number.isFinite(v.banner) && Number.isFinite(v.again) ? { banner: v.banner!, again: v.again! } : null;
  } catch {
    return null;
  }
}
export function rememberSlot(patch: Partial<HomeSlots>) {
  try {
    const old = readSlots() ?? { banner: 0, again: 0 };
    const next = { ...old, ...patch };
    if (next.banner !== old.banner || next.again !== old.again || !localStorage.getItem(KEY)) localStorage.setItem(KEY, JSON.stringify(next));
  } catch {}
}

/** ของครบแล้ว หรือมีรายการร้านแล้วแต่ส่วนอื่นยังไม่มาใน 1 วินาที · เป็นจริงแล้วไม่ย้อนกลับ */
export function useReady(started: boolean, complete: boolean, initial: boolean): boolean {
  const [ready, setReady] = useState(initial);
  const now = ready || complete;
  useEffect(() => {
    if (complete) return setReady(true);
    if (ready || !started) return;
    const timer = setTimeout(() => setReady(true), 1000);
    return () => clearTimeout(timer);
  }, [started, complete, ready]);
  return now;
}

export type SlotState = {
  /** มีของจะแสดง */
  present: boolean;
  /** ยังไม่รู้ว่ามีไหม */
  pending: boolean;
  /** ครั้งก่อนมี */
  remembered: boolean;
  /** ส่วนล่างของหน้าขึ้นแล้วตั้งแต่รอบวาดก่อนหน้า */
  drawn: boolean;
  /** รอบก่อนจองที่ไว้ */
  held: boolean;
  /** รอบก่อนแสดงอยู่แล้ว */
  shown: boolean;
  /** แตะหรือเลื่อนจอไปแล้ว */
  touched: boolean;
};
/** show = แสดง · hold = จองที่ (กำลังโหลด) · blank = ที่ว่างเปล่า (คนเลื่อนไปแล้ว ไม่ยุบใต้นิ้ว) · none = ไม่มี */
export type Slot = "show" | "hold" | "blank" | "none";
export function slotFor(s: SlotState): Slot {
  if (s.present) return s.shown || s.held || !s.drawn || !s.touched ? "show" : "none";
  if (s.pending && s.remembered) return "hold";
  return s.held && s.touched ? "blank" : "none";
}

export function useSlot(s: Pick<SlotState, "present" | "pending" | "remembered"> & { ready: boolean }, touched: { current: boolean }): Slot {
  const was = useRef({ drawn: false, held: false, shown: false });
  const slot = slotFor({ ...s, ...was.current, touched: touched.current });
  useEffect(() => {
    was.current = { drawn: s.ready, held: s.ready && (slot === "hold" || slot === "blank"), shown: s.ready && slot === "show" };
  });
  return slot;
}

/** แตะหรือเลื่อนจอไปแล้วหรือยัง */
export function useTouched() {
  const touched = useRef(false);
  useEffect(() => {
    const on = () => (touched.current = true);
    const events = ["pointerdown", "wheel", "touchmove", "keydown"] as const;
    events.forEach((e) => window.addEventListener(e, on, { passive: true, once: true }));
    return () => events.forEach((e) => window.removeEventListener(e, on));
  }, []);
  return touched;
}
