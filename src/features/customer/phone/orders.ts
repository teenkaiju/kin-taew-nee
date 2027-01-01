/** ออเดอร์ของฉัน ใช้ร่วมกันระหว่างแท็บออเดอร์กับแถบ "กำลังทำ" หน้าแรก · เหมือน iOS Store/OrdersStore.swift */
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { api } from "@/lib/api.ts";
import { fetchRecent, last } from "@/lib/recent.ts";
import { usePolling } from "@/lib/polling.ts";

export type OrderRow = {
  id: string;
  code: string;
  status: string;
  method: string;
  total: number;
  shop_id?: string;
  shop_name: string;
  created_at: number;
  queue_no?: number | null;
  pickup_code: string | null;
  item_summary?: string | null;
  refund_status?: string | null;
  /** ดาวที่เราให้ไว้ */
  my_rating?: number | null;
};
export type OrderBrief = {
  order: { id: string; pay_method: "promptpay" | "payshop" };
  queue: { no: number; ahead: number; wait_min: number; calling: number | null } | null;
};

export const UNPAID = ["pending_payment", "awaiting_slip"];
const ENDED = ["completed", "cancelled", "rejected"];
/** ขั้นที่ต้องรู้เวลาและคิว จึงโหลดรายละเอียดเพิ่ม */
const COOKING = ["slip_review", "preparing", "delivering", "ready"];
/** โหลดรายละเอียดไม่เกินกี่ใบต่อรอบ (ปกติมีใบเดียว) */
const DETAIL_MAX = 3;
const NONE: OrderRow[] = [];

/** "ข้าว x2 · น้ำ x1" → "ข้าว ×2, น้ำ ×1" */
export const itemsLine = (o: OrderRow) =>
  (o.item_summary ?? "")
    .split(" · ")
    .filter(Boolean)
    .map((s) => s.replace(/ x(\d+)$/, " ×$1"))
    .join(", ");

/** ใบที่ขึ้นแถบหน้าแรก: พร้อมรับก่อน แล้วกำลังส่ง กำลังทำ รอร้านรับ รอจ่าย · ขั้นเดียวกันเอาใบใหม่สุด */
const RANK = ["ready", "delivered", "served", "delivering", "preparing", "slip_review", "awaiting_slip", "pending_payment"];
export const heroOrder = (active: OrderRow[]) =>
  active.filter((o) => RANK.includes(o.status)).sort((a, b) => RANK.indexOf(a.status) - RANK.indexOf(b.status) || b.created_at - a.created_at)[0] ?? null;

/* จำนวนออเดอร์ที่ยังไม่จบ (ตัวเลขบนแท็บออเดอร์) · อัปเดตทุกครั้งที่หน้าแรกหรือแท็บออเดอร์โหลดรายการ */
let count = 0;
const subs = new Set<() => void>();
function setCount(n: number) {
  if (n === count) return;
  count = n;
  subs.forEach((f) => f());
}
export function useActiveCount() {
  return useSyncExternalStore(
    (f) => (subs.add(f), () => void subs.delete(f)),
    () => count
  );
}

export function useActiveOrders(signedIn: boolean) {
  const [rows, setRows] = useState<OrderRow[] | null>(() => (signedIn ? (last<{ orders: OrderRow[] }>("/orders")?.orders ?? null) : null));
  const [details, setDetails] = useState<Record<string, OrderBrief>>({});
  const [error, setError] = useState<string | null>(null);
  const reload = useCallback(async () => {
    try {
      const r = await fetchRecent<{ orders: OrderRow[] }>("/orders");
      setRows(r.orders);
      setError(null);
      const want = r.orders.filter((o) => COOKING.includes(o.status)).slice(0, DETAIL_MAX);
      const got = await Promise.all(want.map((o) => api<OrderBrief>(`/orders/${o.id}`).catch(() => null)));
      setDetails(Object.fromEntries(got.flatMap((d) => (d ? [[d.order.id, d]] : []))));
    } catch (e: any) {
      setError(e.message);
    }
  }, []);
  useEffect(() => {
    if (signedIn) reload();
    else setRows(null);
  }, [signedIn, reload]);
  const active = rows?.filter((o) => !ENDED.includes(o.status)) ?? NONE;
  useEffect(() => {
    if (rows || !signedIn) setCount(active.length);
  }, [rows, signedIn]);
  const past = rows?.filter((o) => ENDED.includes(o.status)) ?? NONE;
  // มีออเดอร์ค้าง = ดึงสถานะเรื่อย ๆ (ไม่แตะจอ = ห่างขึ้น · ซ่อนแท็บ = หยุด)
  usePolling(reload, 8000, signedIn && active.length > 0);
  return { rows, active, past, details, error, reload };
}
