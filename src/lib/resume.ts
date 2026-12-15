/**
 * จำหน้าที่ลูกค้าอยู่ตอนสลับออกจากแอป แล้วพากลับตอนเปิดใหม่
 * ปัญหาเดิม: iPhone/Android ปิดเว็บที่ติดตั้งลงจอทิ้งระหว่างไปแอปธนาคาร → เปิดกลับมาเริ่มที่หน้าแรก (start_url "/")
 * ต้องไปหาออเดอร์ใหม่เพื่อแนบสลิป · กฎเลือกหน้าอยู่ `shared/resume.ts`
 */
import { PAYING_STATUSES, orderIdOf, pickResume, rememberable, type SavedSpot } from "@shared/resume.ts";
import { api, ApiError } from "@/lib/api.ts";
import { onPathChange } from "@/app/router.tsx";

const KEY = "ktn_last_spot";
/** ออเดอร์ที่หน้านี้กำลังรอจ่าย (OrderPage ตั้ง) */
let payingOrder: string | null = null;
/** ผลโหลดออเดอร์ตอนเปิดแอป ส่งต่อให้หน้าออเดอร์ */
let primed: { path: string; p: Promise<unknown>; at: number } | null = null;

const standalone = () => matchMedia("(display-mode: standalone)").matches || (navigator as any).standalone === true;

function read(): SavedSpot | null {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "null");
  } catch {
    return null;
  }
}

function clear() {
  try {
    localStorage.removeItem(KEY);
  } catch {}
}

/** บันทึกหน้าปัจจุบัน (เรียกตอนเปลี่ยนหน้า ตอนสลับออกจากแอป และตอนสถานะจ่ายเงินเปลี่ยน) */
function save() {
  const path = location.pathname;
  try {
    if (!rememberable(path)) {
      // หน้าแรก = ตั้งใจออกมาแล้ว ไม่ต้องพากลับ · ล็อกอิน/ร้าน/แอดมิน ไม่แตะของเดิม
      if (path === "/") localStorage.removeItem(KEY);
      return;
    }
    const spot: SavedSpot = { path, at: Date.now() };
    if (payingOrder && orderIdOf(path) === payingOrder) spot.paying = true;
    localStorage.setItem(KEY, JSON.stringify(spot));
  } catch {}
}

/** หน้าออเดอร์บอกว่าออเดอร์นี้ยังรอจ่ายอยู่ไหม */
export function setPaying(orderId: string, paying: boolean) {
  const next = paying ? orderId : payingOrder === orderId ? null : payingOrder;
  if (next === payingOrder) return;
  payingOrder = next;
  save();
}

export function startRemembering() {
  onPathChange(() => {
    if (orderIdOf(location.pathname) !== payingOrder) payingOrder = null;
    save();
  });
  document.addEventListener("visibilitychange", () => document.visibilityState === "hidden" && save());
  addEventListener("pagehide", save);
}

const freshLaunch = () => {
  const nav = performance.getEntriesByType?.("navigation")[0] as PerformanceNavigationTiming | undefined;
  return !nav || nav.type === "navigate";
};

/**
 * ตอนเปิดเว็บ: ถ้าเปิดมาที่หน้าแรกใหม่ ๆ และหน้าที่จำไว้ยังใช้ได้ → เปลี่ยนที่อยู่ก่อนวาดหน้า (ไม่เห็นหน้าแรกแวบ)
 * หน้าจ่ายเงิน: เช็กกับเซิร์ฟเวอร์ก่อน จ่ายแล้ว/ยกเลิกแล้ว/ไม่ได้ล็อกอิน = อยู่หน้าแรก
 * เน็ตช้าเกิน 3 วิ/ขัดข้อง = ไปหน้าออเดอร์เลย (หน้าออเดอร์โหลดซ้ำเอง)
 * ผลที่โหลดได้ส่งต่อให้หน้าออเดอร์ใช้ ไม่ยิงซ้ำ
 */
export async function restoreSpot(): Promise<void> {
  if (location.pathname !== "/" || location.search || location.hash || !freshLaunch()) return;
  const pick = pickResume(read(), Date.now(), { standalone: standalone() });
  if (!pick) return;
  if (pick.kind === "page") return void history.replaceState(null, "", pick.path);
  const req = api<{ order: { status: string } }>(`/orders/${encodeURIComponent(pick.orderId)}`);
  primed = { path: `/orders/${pick.orderId}`, p: req, at: Date.now() };
  const verdict = await Promise.race([
    req.then(
      (r) => (PAYING_STATUSES.includes(r.order.status) ? "go" : "stay"),
      (e) => (e instanceof ApiError && e.status >= 400 && e.status < 500 ? "stay" : "go")
    ),
    new Promise<"go">((r) => setTimeout(() => r("go"), 3000)),
  ]);
  if (verdict === "stay") {
    primed = null;
    clear();
    return;
  }
  history.replaceState(null, "", pick.path);
}

/** หน้าออเดอร์โหลดครั้งแรก: ใช้ผลที่ restoreSpot โหลดไว้แล้ว (ภายใน 15 วิ) */
export function orderOnce<T>(path: string): Promise<T> {
  const hit = primed;
  primed = null;
  if (hit && hit.path === path && Date.now() - hit.at < 15_000) return (hit.p as Promise<T>).catch(() => api<T>(path));
  return api<T>(path);
}
