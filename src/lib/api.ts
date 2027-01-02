import { t, translated, locale } from "@/lib/i18n.ts";
import { windowShop } from "@shared/help-window.ts";
/** ต่อเซิร์ฟเวอร์ไม่ได้ (เน็ตหลุด) · status 0 */
export const OFFLINE = "ต่ออินเทอร์เน็ตไม่ได้ ตรวจสอบเน็ตแล้วลองใหม่";
export const isOffline = (e: unknown) => e instanceof ApiError && e.status === 0;

/** fetch ที่แปลงเน็ตหลุดเป็นข้อความไทย (ของเดิมเป็นภาษาอังกฤษของเบราว์เซอร์) · ยกเลิกเอง (AbortError) ส่งต่อตามเดิม */
async function reach(url: string, init: RequestInit) {
  try {
    return await fetch(url, init);
  } catch (e) {
    if ((e as Error).name === "AbortError") throw e;
    throw new ApiError(0, OFFLINE, {});
  }
}

export class ApiError extends Error {
  status: number;
  data: any;
  constructor(status: number, message: string, data: any) {
    super(message);
    this.status = status;
    this.data = data;
  }
}

/**
 * โหมดช่วยแก้ร้าน (แอดมิน): เว็บร้านในหน้าต่าง /admin/window/<ร้าน> ทุกคำขอ /shop/* แนบรหัสร้านไปด้วย
 * เซิร์ฟเวอร์ตรวจเองว่าร้านอนุญาตอยู่และแก้ได้เฉพาะเมนู รูป เวลา ค่าส่ง
 */
const helpShopId: string | null = typeof location === "undefined" ? null : windowShop(location.pathname);
/** บอกหน้าแอดมินที่ครอบอยู่ว่าเพิ่งแก้อะไรไป (รายการแก้ด้านขวาโหลดใหม่) */
export const HELP_SAVED = "ktn-help-saved";
const saved = () => {
  if (helpShopId && window.parent !== window) window.parent.postMessage(HELP_SAVED, location.origin);
};
/** ร้านที่แอดมินกำลังช่วยแก้ (recent.ts ใช้แยกข้อมูลที่จำไว้ ไม่ให้ปนข้ามร้าน) */
export const helpShop = () => helpShopId;
const helpHeader = (path: string): Record<string, string> =>
  helpShopId && path.startsWith("/shop") && !path.startsWith("/shop/support") ? { "X-Help-Shop": helpShopId } : {};

/** คำขอที่ public/recover.js ยิงไว้ก่อนโค้ดหลักโหลดเสร็จ · ใช้ได้ครั้งเดียว · ยิงพลาดหรือเก่าเกิน = เรียกใหม่ตามปกติ */
const EARLY_MS = 15_000;
function early(path: string): Promise<Response> | null {
  const box = (globalThis as { __ktnEarly?: Record<string, { at: number; p: Promise<Response> }> }).__ktnEarly;
  const hit = box?.[path];
  if (!box || !hit) return null;
  delete box[path];
  return Date.now() - hit.at < EARLY_MS ? hit.p : null;
}

export async function api<T = any>(path: string, init: RequestInit & { json?: unknown } = {}): Promise<T> {
  const { json, ...rest } = init;
  const first = init.method || init.signal || helpShopId ? null : early(path);
  if (first) {
    const r = await first.catch(() => null);
    const body = r?.ok ? await r.json().catch(() => null) : null;
    if (body) return body as T;
  }
  const res = await reach(`/api${path}`, {
    credentials: "same-origin",
    ...rest,
    headers: { ...(json !== undefined ? { "Content-Type": "application/json" } : {}), ...helpHeader(path), ...(rest.headers ?? {}) },
    body: json !== undefined ? JSON.stringify(json) : rest.body,
  });
  const data: any = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, withRef(data), data);
  if (rest.method && rest.method !== "GET") saved();
  return data as T;
}

/** ข้อความ error จากเซิร์ฟเวอร์ (แปลแล้ว) + รหัสอ้างอิงถ้าระบบขัดข้อง */
function withRef(data: { error?: string; ref?: string }): string {
  if (!data.ref) return data.error ?? t("เกิดข้อผิดพลาด");
  return `${t(data.error ?? "เกิดข้อผิดพลาด")} · ${t("รหัสอ้างอิง {0}", { 0: data.ref })}`;
}

/** อัปโหลดไฟล์แบบ multipart (field ชื่อ file) · thumb = รูปเล็กสำหรับการ์ด (ร้าน/เมนู) */
export async function upload<T = any>(
  path: string,
  file: File | FormData,
  thumb?: File | null,
  init: { headers?: Record<string, string>; signal?: AbortSignal } = {}
): Promise<T> {
  const form = file instanceof FormData ? file : new FormData();
  if (file instanceof File) form.append("file", file);
  if (thumb) form.append("thumb", thumb);
  const res = await reach(`/api${path}`, {
    method: "POST",
    body: form,
    credentials: "same-origin",
    signal: init.signal,
    headers: { ...helpHeader(path), ...init.headers },
  });
  const data: any = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data.ref ? withRef(data) : (data.error ?? t("อัปโหลดไม่สำเร็จ")), data);
  saved();
  return data as T;
}

/** สตางค์ → "45฿" หรือ "45.50฿" */
export const baht = (satang: number) =>
  `${(satang / 100).toLocaleString(locale(), { minimumFractionDigits: satang % 100 ? 2 : 0, maximumFractionDigits: 2 })}฿`;

/** ชื่อสถานะ/วิธีรับ (แปลตอนอ่านตามภาษาที่เลือก) */
export const STATUS_TH: Record<string, string> = translated({
  pending_payment: "รอจ่ายเงิน",
  awaiting_slip: "รอแนบสลิป",
  slip_review: "รอร้านรับ",
  preparing: "กำลังทำ",
  ready: "พร้อมรับ",
  delivering: "กำลังไปส่ง",
  delivered: "ส่งถึงแล้ว",
  served: "เสิร์ฟแล้ว",
  completed: "เสร็จสิ้น",
  cancelled: "ยกเลิกแล้ว",
  rejected: "ร้านปฏิเสธออเดอร์",
});

export const METHOD_TH: Record<string, string> = translated({ pickup: "รับที่ร้าน", delivery: "ร้านส่ง", dinein: "กินที่ร้าน" });

export function timeTH(sec: number) {
  return new Date(sec * 1000).toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit" });
}
