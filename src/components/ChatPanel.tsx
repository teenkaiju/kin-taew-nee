import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { api, METHOD_TH, STATUS_TH, timeTH } from "@/lib/api.ts";
import { locale, t } from "@/lib/i18n.ts";
import { usePolling } from "@/lib/polling.ts";
import { Link } from "@/app/router.tsx";
import { uploadChatPhoto, uploadSlip } from "@/lib/image.ts";
import { getLocation } from "@/lib/location.ts";
import { haptic } from "@/lib/haptics.ts";

type Msg = { id: string; body: string; created_at: number; mine: boolean; kind?: string; meta?: any };
type Extra = {
  id: string;
  items: { name: string; qty: number; price: number }[];
  note: string;
  amount: number;
  status: "pending" | "accepted" | "rejected" | "paid_review" | "paid" | "cancelled";
  has_slip: boolean;
};
type OrderInfo = { code: string; status: string; method: string; total: number; new_total: number; pickup_code: string | null };
export type ChatResp = {
  me: "customer" | "shop";
  messages: Msg[];
  open: boolean;
  closes_note: string | null;
  blocked?: boolean;
  extras?: Extra[];
  order?: OrderInfo;
  shop?: { id: string; name: string };
};
type Shareable = { id: string; code: string; status: string; total: number; item_summary: string | null };
type MenuItem = { id: string; name: string; price: number; available: boolean };
type Sheet = "order" | "extra" | "pickup" | null;

/** ข้อความด่วนของลูกค้า (เหมือนแอป iOS) */
const QUICK = ["อีก 5 นาทีถึง", "ขอไม่ใส่ผัก", "ขอช้อนส้อม", "ขอบคุณ"];
/** ข้อความด่วนของร้าน */
const SHOP_QUICK = ["รอสักครู่นะ", "อาหารพร้อมแล้ว", "ของหมด ขอเปลี่ยนได้ไหม", "ขอบคุณ"];
/** ขอเพิ่มเมนูได้หลังจ่ายเงินแล้ว และก่อนออเดอร์จบ (ตรงกับเซิร์ฟเวอร์) */
const EXTRA_OK = ["slip_review", "preparing", "ready", "delivering", "delivered", "served"];

const EXTRA_PILL: Record<Extra["status"], [string, string]> = {
  pending: ["รอร้านตอบ", "warn"],
  accepted: ["ร้านรับแล้ว", "ok"],
  rejected: ["ร้านไม่รับ", "bad"],
  paid_review: ["รอร้านเช็กเงินส่วนเพิ่ม", "warn"],
  paid: ["จ่ายส่วนเพิ่มแล้ว", "ok"],
  cancelled: ["ยกเลิกแล้ว", ""],
};
const baht = (satang: number) => `${(satang / 100).toLocaleString("th-TH")}฿`;

/** สีป้ายสถานะออเดอร์ (ใช้ในแถบออเดอร์และรายการแชท) */
export function statusTone(status: string) {
  if (["cancelled", "rejected"].includes(status)) return "bad";
  if (["ready", "delivered", "served", "completed"].includes(status)) return "ok";
  if (status === "delivering") return "brand";
  return "warn";
}

const svg = (d: string, size = 22, fill = false) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill={fill ? "currentColor" : "none"}
    stroke={fill ? "none" : "currentColor"}
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d={d} />
  </svg>
);
export const KC_ICON = {
  back: "M15 5l-7 7 7 7",
  more: "M5 12h.01M12 12h.01M19 12h.01",
  send: "M4 12l16-8-6 16-3-7z",
  plus: "M12 5v14M5 12h14",
  photo: "M3 5h18v14H3zM8.5 10.5a1.5 1.5 0 1 0 0-.01M21 16l-5-5-8 8",
  camera: "M4 8h3l2-3h6l2 3h3v11H4zM12 17a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7",
  receipt: "M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6",
  store: "M4 10v10h16V10M3 10l2-6h14l2 6M3 10h18M10 20v-5h4v5",
  pin: "M12 21s-7-7.6-7-12a7 7 0 0 1 14 0c0 4.4-7 12-7 12zM12 11.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5",
  chat: "M4 5h16v11H9l-5 4z",
  addMenu: "M4 6h10M4 12h10M4 18h7M18 14v6M15 17h6",
  check: "M5 12l5 5 9-10",
  flag: "M5 21V4h11l-1.5 4L16 12H5",
  block: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM5.6 5.6l12.8 12.8",
  close: "M6 6l12 12M18 6L6 18",
};
export const kcIcon = (name: keyof typeof KC_ICON, size = 22) => svg(KC_ICON[name], size);

/** ป้ายวันคั่นข้อความ: วันนี้ · เมื่อวาน · วันที่ */
function dayLabel(sec: number) {
  const d = new Date(sec * 1000);
  const today = new Date();
  const y = new Date();
  y.setDate(today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return t("วันนี้");
  if (d.toDateString() === y.toDateString()) return t("เมื่อวาน");
  return d.toLocaleDateString(locale(), { day: "numeric", month: "short" });
}

/**
 * ห้องแชทของออเดอร์ (ใช้ทั้งลูกค้าและร้าน) ตามแคนวาส "ระบบแชท" — อัปเดตทุก 4 วินาทีขณะเปิดอยู่
 * ข้อความเราสีเข้ม ของอีกฝั่งพื้นขาว · แถบออเดอร์ติดหัว · ลูกค้า: ข้อความด่วน + แผง + (รูป ถ่ายรูป ส่งออเดอร์ ขอเพิ่มเมนู ถึงร้านแล้ว จุดรับของ)
 * fill = เต็มพื้นที่ของหน้า (ห้องเต็มจอ) · ไม่ใส่ = กล่องแชทในการ์ดออเดอร์
 */
export function ChatPanel({
  orderId,
  peerName,
  onSeen,
  shopId,
  fill = false,
  orderHref,
  onData,
}: {
  orderId: string;
  peerName: string;
  onSeen?: () => void;
  shopId?: string;
  fill?: boolean;
  /** ลิงก์ "ดูออเดอร์" บนแถบออเดอร์ (ไม่ใส่ = ไม่มีปุ่ม) */
  orderHref?: string;
  /** ส่งข้อมูลที่โหลดได้ให้หน้าที่ครอบ (หัวห้องใช้ชื่อร้าน สถานะบล็อก) */
  onData?: (r: ChatResp) => void;
}) {
  const [msgs, setMsgs] = useState<Msg[] | null>(null);
  const [open, setOpen] = useState(true);
  const [note, setNote] = useState<string | null>(null);
  const [extras, setExtras] = useState<Extra[]>([]);
  // null จนกว่าโหลดครั้งแรกเสร็จ (เว็บร้านไม่เห็นปุ่มของลูกค้าแม้ชั่วขณะ)
  const [me, setMe] = useState<"customer" | "shop" | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [order, setOrder] = useState<OrderInfo | null>(null);
  const [attach, setAttach] = useState(false);
  const [sheet, setSheet] = useState<Sheet>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const photoRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const onDataRef = useRef(onData);
  onDataRef.current = onData;
  // ข้อความที่มีอยู่ตอนเปิดแชทไม่ต้องเด้ง เฉพาะข้อความใหม่ที่ขยายจากมุม 180ms
  const firstIds = useRef<Set<string> | null>(null);
  if (msgs && !firstIds.current) firstIds.current = new Set(msgs.map((m) => String(m.id)));

  const load = useCallback(async () => {
    try {
      const r = await api<ChatResp>(`/orders/${orderId}/messages`);
      setMsgs((prev) => (prev && prev.length === r.messages.length ? prev : r.messages));
      setExtras(r.extras ?? []);
      setMe(r.me);
      setOpen(r.open);
      setNote(r.closes_note);
      setOrder(r.order ?? null);
      onDataRef.current?.(r);
      onSeen?.();
    } catch (e: any) {
      setError(t(e.message));
    }
  }, [orderId, onSeen]);

  useEffect(() => {
    load();
  }, [load]);
  usePolling(load, 4000, open);
  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [msgs?.length, extras.length]);

  /** ส่งข้อความหรือการ์ด (json) · สำเร็จแล้วสั่นเบา ๆ และปิดแผงแนบ */
  async function post(json: Record<string, unknown>) {
    setBusy(true);
    setError(null);
    try {
      await api(`/orders/${orderId}/messages`, { method: "POST", json });
      haptic("success");
      setAttach(false);
      setSheet(null);
      await load();
      return true;
    } catch (e: any) {
      haptic("warning");
      setError(t(e.message));
      return false;
    } finally {
      setBusy(false);
    }
  }

  /** ส่งรูปในแชท (ย่อเป็น WebP ในเครื่องก่อนส่ง) */
  async function sendPhoto(input: HTMLInputElement | null, file: File | undefined) {
    if (input) input.value = "";
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      await uploadChatPhoto(orderId, file);
      haptic("success");
      setAttach(false);
      await load();
    } catch (e: any) {
      haptic("warning");
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function send() {
    const body = text.trim();
    if (!body) return;
    if (await post({ body })) setText("");
  }

  async function act(path: string, json: unknown) {
    setBusy(true);
    setError(null);
    try {
      await api(`/orders/${orderId}/extras/${path}`, { method: "POST", json });
      haptic("success");
      await load();
    } catch (e: any) {
      setError(t(e.message));
    } finally {
      setBusy(false);
    }
  }

  /** เนื้อหาของข้อความแต่ละแบบ · คืน [เนื้อหา, กว้าง (การ์ด)] */
  function body(m: Msg): [ReactNode, boolean] {
    const meta = m.meta ?? {};
    if (m.kind === "image") {
      const src = `/api/orders/${orderId}/messages/${m.id}/photo`;
      return [
        <a className="kc-photo" href={src} target="_blank" rel="noopener" aria-label={t("เปิดรูปเต็ม")}>
          <img src={src} alt={t("รูปในแชท")} loading="lazy" />
        </a>,
        false,
      ];
    }
    if (m.kind === "order")
      return [
        <div className="kc-card">
          <span className="kc-card-h">
            {kcIcon("receipt", 20)}
            {t("ออเดอร์ #{code}", { code: meta.code })}
          </span>
          <span>{(meta.items ?? []).map((i: any) => `${i.name} ×${i.qty}`).join(" · ")}</span>
          <span className="amt">
            <span>{baht(meta.total ?? 0)}</span>
            <span className={`kc-pill ${statusTone(meta.status)}`}>{STATUS_TH[meta.status] ?? meta.status}</span>
          </span>
          {meta.pickup_code && (
            <span className="mut">
              {t("รหัสรับ")} {meta.pickup_code}
            </span>
          )}
        </div>,
        true,
      ];
    if (m.kind === "pickup")
      return [
        <div className="kc-card">
          <span className="kc-card-h">
            {kcIcon("pin", 20)}
            {t("จุดรับของ")}
          </span>
          {meta.note && <span>{meta.note}</span>}
          {meta.lat != null && (
            <a className="kc-btn sm" href={`https://www.google.com/maps?q=${meta.lat},${meta.lng}`} target="_blank" rel="noreferrer">
              {t("เปิดแผนที่")}
            </a>
          )}
        </div>,
        true,
      ];
    if (m.kind === "arrived")
      return [
        <div className={`kc-card${me === "shop" ? " tint" : ""}`}>
          <span className="kc-card-h">
            {kcIcon("store", 20)}
            {me === "shop" ? t("ลูกค้าถึงร้านแล้ว") : t("ถึงร้านแล้ว")}
          </span>
          <span className="mut">
            {[me === "shop" ? peerName : null, `#${meta.code ?? order?.code ?? ""}`, meta.pickup_code ? `${t("รหัสรับ")} ${meta.pickup_code}` : null]
              .filter(Boolean)
              .join(" · ")}
          </span>
        </div>,
        true,
      ];
    if (m.kind === "extra") {
      const ex = extras.find((e) => e.id === meta.extra_id);
      if (!ex) return [<span className="kc-bub">{m.body}</span>, false];
      return [<ExtraCard ex={ex} />, true];
    }
    return [<span className="kc-bub">{m.body}</span>, false];
  }

  function ExtraCard({ ex }: { ex: Extra }) {
    const [label, tone] = EXTRA_PILL[ex.status];
    const shop = me === "shop";
    return (
      <div className="kc-card">
        <span className="kc-card-h">
          {kcIcon("addMenu", 20)}
          {shop && ex.status === "paid_review" ? t("ลูกค้าจ่ายส่วนเพิ่มแล้ว") : shop ? t("ลูกค้าขอเพิ่มเมนู") : t("ขอเพิ่มเมนู")}
        </span>
        <span>{ex.items.map((i) => `${i.name} ×${i.qty}`).join(" · ")}</span>
        {ex.note && <span className="mut">{t("หมายเหตุ: {0}", { 0: ex.note })}</span>}
        <span className="amt">
          <span>
            {t("ส่วนเพิ่ม {0}", { 0: baht(ex.amount) })}
            {shop && ex.status === "pending" && order ? ` · ${t("ยอดใหม่ {0}", { 0: baht(order.new_total + ex.amount) })}` : ""}
          </span>
          <span className={`kc-pill ${tone}`}>{t(label)}</span>
        </span>
        {shop && ex.status === "pending" && (
          <div className="kc-card-acts">
            <div className="row2">
              <button type="button" className="kc-btn primary" disabled={busy} onClick={() => act(`${ex.id}/answer`, { accept: true })}>
                {t("รับคำขอ")}
              </button>
              <button type="button" className="kc-btn" disabled={busy} onClick={() => act(`${ex.id}/answer`, { accept: false })}>
                {t("ไม่รับ")}
              </button>
            </div>
            <span className="kc-hint">{t("ถ้ารับ ลูกค้าจะสแกนจ่ายส่วนเพิ่มในแชท")}</span>
          </div>
        )}
        {shop && ex.status === "paid_review" && (
          <div className="kc-card-acts">
            <span className="mut">{t("เช็กยอดเงินเข้าในแอปธนาคารก่อนกด")}</span>
            <a className="kc-btn" href={`/api/orders/${orderId}/extras/${ex.id}/slip`} target="_blank" rel="noreferrer">
              {t("ดูสลิป")}
            </a>
            <div className="row2">
              <button type="button" className="kc-btn primary" disabled={busy} onClick={() => act(`${ex.id}/confirm`, { ok: true })}>
                {t("ได้รับเงินแล้ว")}
              </button>
              <button type="button" className="kc-btn" disabled={busy} onClick={() => act(`${ex.id}/confirm`, { ok: false })}>
                {t("ไม่พบเงินเข้า")}
              </button>
            </div>
          </div>
        )}
        {!shop && (ex.status === "pending" || ex.status === "accepted") && (
          <div className="kc-card-acts">
            {ex.status === "accepted" && <PayExtra orderId={orderId} extra={ex} busy={busy} onDone={load} onError={(m) => setError(m)} />}
            <button type="button" className="kc-btn" disabled={busy} onClick={() => act(`${ex.id}/cancel`, {})}>
              {t("ยกเลิกคำขอ")}
            </button>
          </div>
        )}
      </div>
    );
  }

  // แถวในห้อง: ป้ายวันคั่นเมื่อเปลี่ยนวัน
  const rows: ReactNode[] = [];
  let lastDay = "";
  for (const m of msgs ?? []) {
    const day = new Date(m.created_at * 1000).toDateString();
    if (day !== lastDay) {
      lastDay = day;
      rows.push(
        <div key={`d-${day}`} className="kc-day">
          {dayLabel(m.created_at)}
        </div>
      );
    }
    const [content, wide] = body(m);
    const who = m.mine ? "" : me === "shop" ? peerName : t("ร้าน");
    rows.push(
      <div key={m.id} className={`kc-msg${m.mine ? " mine" : ""}${wide ? " wide" : ""}${firstIds.current?.has(String(m.id)) ? "" : " an-in"}`}>
        {content}
        <span className="kc-meta">{who ? `${who} · ${timeTH(m.created_at)}` : timeTH(m.created_at)}</span>
      </div>
    );
  }

  const canExtra = !!shopId && !!order && EXTRA_OK.includes(order.status);
  const isCustomer = me === "customer";

  return (
    <section className={`kc${fill ? " fill" : ""}`} aria-label={t("แชทกับ {name}", { name: peerName })}>
      {order && (
        <div className="kc-obar">
          <span className="kc-obar-ic">{kcIcon("receipt", 20)}</span>
          <span className="kc-obar-txt">
            <strong>
              #{order.code} · {METHOD_TH[order.method] ?? order.method} · {baht(order.new_total)}
            </strong>
            <span className={`kc-pill ${statusTone(order.status)}`}>{STATUS_TH[order.status] ?? order.status}</span>
          </span>
          {orderHref && (
            <Link href={orderHref} className="kc-btn sm">
              {t("ดูออเดอร์")}
            </Link>
          )}
        </div>
      )}
      <div className="kc-list" ref={listRef} role="log" aria-live="polite">
        {msgs === null && (
          <>
            <div className="kc-sk" style={{ width: "55%" }} aria-hidden="true" />
            <div className="kc-sk" style={{ width: "40%", alignSelf: "flex-end" }} aria-hidden="true" />
            <div className="kc-sk" style={{ width: "62%" }} aria-hidden="true" />
            <span className="sr-only">{t("กำลังโหลดแชท")}</span>
          </>
        )}
        {msgs?.length === 0 && (
          <div className="kc-empty">
            {open ? (isCustomer ? t("ทักร้านได้เลย เช่น ขอไม่ใส่ผัก หรือบอกว่าใกล้ถึงแล้ว") : t("ยังไม่มีข้อความ")) : t("ไม่มีข้อความในแชทนี้")}
            <br />
            {t("แชทนี้ลบเองหลังออเดอร์จบ 24 ชม.")}
          </div>
        )}
        {rows}
      </div>
      {error && (
        <p className="kc-err" role="alert">
          {error}
        </p>
      )}
      {isCustomer && order && order.new_total !== order.total && (
        <div className="kc-total">{t("ยอดรวมใหม่หลังเพิ่มเมนู {0} → {1}", { 0: baht(order.total), 1: baht(order.new_total) })}</div>
      )}
      {open && isCustomer && sheet && (
        <div className="kc-sheet an-up">
          <div className="kc-sheet-h">
            <span>{sheet === "order" ? t("ส่งออเดอร์") : sheet === "extra" ? t("ขอเพิ่มเมนู") : t("ส่งจุดรับของ")}</span>
            <button type="button" className="kc-icon-btn" aria-label={t("ปิด")} onClick={() => setSheet(null)}>
              {kcIcon("close", 20)}
            </button>
          </div>
          {sheet === "order" && <ShareOrder orderId={orderId} busy={busy} onSend={(id) => post({ kind: "order", order_id: id })} />}
          {sheet === "extra" && shopId && (
            <AddMenu
              shopId={shopId}
              busy={busy}
              onSend={async (items, note) => {
                setBusy(true);
                setError(null);
                try {
                  await api(`/orders/${orderId}/extras`, { method: "POST", json: { items, note } });
                  haptic("success");
                  setSheet(null);
                  setAttach(false);
                  await load();
                } catch (e: any) {
                  haptic("warning");
                  setError(t(e.message));
                } finally {
                  setBusy(false);
                }
              }}
            />
          )}
          {sheet === "pickup" && <PickupSpot busy={busy} onSend={(json) => post({ kind: "pickup", ...json })} />}
        </div>
      )}
      {open && isCustomer && attach && !sheet && (
        <div className="kc-attach an-up">
          <div className="kc-attach-grid" role="group" aria-label={t("แนบในแชท")}>
            <button type="button" className="kc-tile" disabled={busy} onClick={() => photoRef.current?.click()}>
              <span>{kcIcon("photo", 24)}</span>
              {t("รูปภาพ")}
            </button>
            <button type="button" className="kc-tile" disabled={busy} onClick={() => cameraRef.current?.click()}>
              <span>{kcIcon("camera", 24)}</span>
              {t("ถ่ายรูป")}
            </button>
            <button type="button" className="kc-tile" onClick={() => setSheet("order")}>
              <span>{kcIcon("receipt", 24)}</span>
              {t("ส่งออเดอร์")}
            </button>
            <button type="button" className="kc-tile" disabled={!canExtra} onClick={() => setSheet("extra")}>
              <span>{kcIcon("addMenu", 24)}</span>
              {t("ขอเพิ่มเมนู")}
            </button>
            <button type="button" className="kc-tile" disabled={busy || order?.method !== "pickup"} onClick={() => post({ kind: "arrived" })}>
              <span>{kcIcon("store", 24)}</span>
              {t("ถึงร้านแล้ว")}
            </button>
            <button type="button" className="kc-tile" disabled={order?.method !== "delivery"} onClick={() => setSheet("pickup")}>
              <span>{kcIcon("pin", 24)}</span>
              {t("ส่งจุดรับของ")}
            </button>
          </div>
          <p>{t("ส่งจุดรับของใช้ได้เฉพาะออเดอร์ที่ร้านส่ง · ขอเพิ่มเมนูได้หลังจ่ายเงิน")}</p>
        </div>
      )}
      {open && me && !sheet && !attach && (
        <div className="kc-quick" role="group" aria-label={t("ข้อความด่วน")}>
          {(isCustomer ? QUICK : SHOP_QUICK).map((q) => (
            <button key={q} type="button" disabled={busy} onClick={() => post({ body: q })}>
              {t(q)}
            </button>
          ))}
        </div>
      )}
      {!open && me && <div className="kc-closed">{note ? t(note) : t("ส่งข้อความในแชทนี้ไม่ได้")}</div>}
      {open && me && (
        <form
          className="kc-form"
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
        >
          {isCustomer ? (
            <button
              type="button"
              className={`kc-round${attach || sheet ? " on" : ""}`}
              aria-expanded={attach || !!sheet}
              aria-label={attach || sheet ? t("ปิดแผงแนบ") : t("แนบรูป ออเดอร์ ขอเพิ่มเมนู หรือจุดรับของ")}
              onClick={() => {
                setSheet(null);
                setAttach(!(attach || sheet));
              }}
            >
              {kcIcon("plus", 22)}
            </button>
          ) : (
            <button type="button" className="kc-round" disabled={busy} aria-label={t("ส่งรูป")} onClick={() => photoRef.current?.click()}>
              {kcIcon("photo", 22)}
            </button>
          )}
          <input ref={photoRef} type="file" accept="image/*" hidden onChange={(e) => sendPhoto(photoRef.current, e.target.files?.[0])} />
          <input
            ref={cameraRef}
            type="file"
            accept="image/*"
            capture="environment"
            hidden
            onChange={(e) => sendPhoto(cameraRef.current, e.target.files?.[0])}
          />
          <input
            className="kc-input"
            value={text}
            maxLength={500}
            enterKeyHint="send"
            onChange={(e) => setText(e.target.value)}
            onFocus={() => setAttach(false)}
            placeholder={isCustomer ? t("พิมพ์ข้อความถึงร้าน") : t("พิมพ์ข้อความถึงลูกค้า")}
            aria-label={t("ข้อความ")}
          />
          <button className="kc-round kc-send" disabled={busy || !text.trim()} aria-label={t("ส่งข้อความ")}>
            {kcIcon("send", 20)}
          </button>
        </form>
      )}
    </section>
  );
}

/** สแกนจ่ายส่วนเพิ่ม: QR พร้อมเพย์ของร้านตามยอด แล้วแนบสลิป (ระบบอ่าน QR บนสลิปเหมือนตอนจ่ายออเดอร์) */
function PayExtra({
  orderId,
  extra,
  busy,
  onDone,
  onError,
}: {
  orderId: string;
  extra: Extra;
  busy: boolean;
  onDone: () => void;
  onError: (m: string) => void;
}) {
  const [sending, setSending] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  async function pick(file: File | undefined) {
    if (!file) return;
    setSending(true);
    try {
      await uploadSlip(`/orders/${orderId}/extras/${extra.id}/slip`, file);
      haptic("success");
      onDone();
    } catch (e: any) {
      haptic("warning");
      onError(e.message);
    } finally {
      setSending(false);
    }
  }
  return (
    <div className="extra-pay">
      <span className="small">{t("สแกนจ่ายส่วนเพิ่ม {0} แล้วแนบสลิป", { 0: baht(extra.amount) })}</span>
      <img
        className="extra-qr"
        src={`/api/orders/${orderId}/extras/${extra.id}/qr.svg`}
        alt={t("QR พร้อมเพย์ ยอด {0}", { 0: baht(extra.amount) })}
        width={180}
        height={180}
      />
      <button type="button" className="btn primary sm" disabled={busy || sending} onClick={() => fileRef.current?.click()}>
        {sending ? t("กำลังส่งสลิป…") : t("แนบสลิป")}
      </button>
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          const f = e.currentTarget.files?.[0];
          e.currentTarget.value = "";
          pick(f);
        }}
      />
    </div>
  );
}

/** เลือกออเดอร์ของเราที่ร้านนี้เพื่อส่งเป็นการ์ดในแชท */
function ShareOrder({ orderId, busy, onSend }: { orderId: string; busy: boolean; onSend: (id: string) => void }) {
  const [list, setList] = useState<Shareable[] | null>(null);
  useEffect(() => {
    api<{ orders: Shareable[] }>(`/orders/${orderId}/chat/shareable`)
      .then((r) => setList(r.orders))
      .catch(() => setList([]));
  }, [orderId]);
  if (!list) return <span className="small muted">{t("กำลังโหลด…")}</span>;
  if (!list.length) return <span className="small muted">{t("ยังไม่มีออเดอร์ที่ส่งได้")}</span>;
  return (
    <div className="stack" style={{ gap: 6 }}>
      {list.map((o) => (
        <button key={o.id} type="button" className="sheet-row" disabled={busy} onClick={() => onSend(o.id)}>
          <span className="stack" style={{ gap: 2, minWidth: 0, textAlign: "left" }}>
            <strong>#{o.code}</strong>
            <span className="small muted">{[o.item_summary, STATUS_TH[o.status] ?? o.status].filter(Boolean).join(" · ")}</span>
          </span>
          <span className="small">{baht(o.total)}</span>
        </button>
      ))}
    </div>
  );
}

/** ขอเพิ่มเมนู: เลือกจำนวนจากเมนูที่มีของร้าน + หมายเหตุ → ร้านตอบรับก่อนแล้วค่อยจ่ายส่วนเพิ่ม */
function AddMenu({ shopId, busy, onSend }: { shopId: string; busy: boolean; onSend: (items: { item_id: string; qty: number }[], note: string) => void }) {
  const [menu, setMenu] = useState<MenuItem[] | null>(null);
  const [qty, setQty] = useState<Record<string, number>>({});
  const [note, setNote] = useState("");
  useEffect(() => {
    api<{ items: MenuItem[] }>(`/shops/${shopId}`)
      .then((r) => setMenu(r.items.filter((i) => i.available)))
      .catch(() => setMenu([]));
  }, [shopId]);
  const chosen = Object.entries(qty).filter(([, n]) => n > 0);
  const total = chosen.reduce((s, [id, n]) => s + n * (menu?.find((m) => m.id === id)?.price ?? 0), 0);
  const step = (id: string, d: number) => {
    haptic("select");
    setQty((q) => ({ ...q, [id]: Math.max(0, Math.min(20, (q[id] ?? 0) + d)) }));
  };
  if (!menu) return <span className="small muted">{t("กำลังโหลด…")}</span>;
  if (!menu.length) return <span className="small muted">{t("ตอนนี้ไม่มีเมนูที่สั่งเพิ่มได้")}</span>;
  return (
    <div className="stack" style={{ gap: 8 }}>
      <div className="stack add-menu-list" style={{ gap: 4 }}>
        {menu.map((m) => (
          <div key={m.id} className="row between add-menu-row">
            <span className="stack" style={{ gap: 0, minWidth: 0 }}>
              <span>{m.name}</span>
              <span className="small muted">{baht(m.price)}</span>
            </span>
            <span className="stepper">
              <button type="button" aria-label={t("ลด {0}", { 0: m.name })} disabled={!qty[m.id]} onClick={() => step(m.id, -1)}>
                −
              </button>
              <span aria-live="polite">{qty[m.id] ?? 0}</span>
              <button type="button" aria-label={t("เพิ่ม {0}", { 0: m.name })} disabled={chosen.length >= 10 && !qty[m.id]} onClick={() => step(m.id, 1)}>
                +
              </button>
            </span>
          </div>
        ))}
      </div>
      <input
        className="input"
        value={note}
        maxLength={140}
        onChange={(e) => setNote(e.target.value)}
        placeholder={t("หมายเหตุถึงร้าน (ไม่บังคับ)")}
        aria-label={t("หมายเหตุถึงร้าน")}
      />
      <span className="small muted">{t("ร้านตอบรับก่อน แล้วค่อยสแกนจ่ายส่วนเพิ่มในแชท")}</span>
      <button
        type="button"
        className="btn primary block"
        disabled={busy || !chosen.length}
        onClick={() =>
          onSend(
            chosen.map(([item_id, n]) => ({ item_id, qty: n })),
            note.trim()
          )
        }
      >
        {chosen.length ? t("ส่งคำขอ · {0}", { 0: baht(total) }) : t("เลือกเมนูก่อน")}
      </button>
    </div>
  );
}

/** ส่งจุดรับของ (ออเดอร์ร้านส่ง): ข้อความ + แนบตำแหน่งปัจจุบันได้ */
function PickupSpot({ busy, onSend }: { busy: boolean; onSend: (json: { note: string; lat?: number; lng?: number }) => void }) {
  const [note, setNote] = useState("");
  const [pos, setPos] = useState<{ lat: number; lng: number } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  return (
    <div className="stack" style={{ gap: 8 }}>
      <input
        className="input"
        value={note}
        maxLength={140}
        onChange={(e) => setNote(e.target.value)}
        placeholder={t("เช่น หน้าตึก 81 ชั้น 1")}
        aria-label={t("จุดรับของ")}
      />
      <button
        type="button"
        className={`btn sm${pos ? " on" : ""}`}
        onClick={() =>
          pos
            ? setPos(null)
            : getLocation().then(
                (p) => (setPos(p), setErr(null)),
                (e) => setErr(e.message)
              )
        }
      >
        {pos ? t("แนบตำแหน่งแล้ว · แตะเพื่อเอาออก") : t("แนบตำแหน่งปัจจุบัน")}
      </button>
      {err && <span className="small muted">{err}</span>}
      <button
        type="button"
        className="btn primary block"
        disabled={busy || (!note.trim() && !pos)}
        onClick={() => onSend({ note: note.trim(), ...(pos ?? {}) })}
      >
        {t("ส่งจุดรับของ")}
      </button>
    </div>
  );
}
