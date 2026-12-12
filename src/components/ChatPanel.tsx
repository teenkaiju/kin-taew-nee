import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api.ts";
import { t } from "@/lib/i18n.ts";
import { usePolling } from "@/lib/polling.ts";
import { STATUS_TH, timeTH } from "@/lib/api.ts";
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
type ChatResp = { me: "customer" | "shop"; messages: Msg[]; open: boolean; closes_note: string | null; extras?: Extra[]; order?: OrderInfo };
type Shareable = { id: string; code: string; status: string; total: number; item_summary: string | null };
type MenuItem = { id: string; name: string; price: number; available: boolean };
type Sheet = "order" | "extra" | "pickup" | null;

/** ข้อความด่วน (เหมือนแอป iOS) */
const QUICK = ["อีก 5 นาทีถึง", "ขอไม่ใส่ผัก", "ขอช้อนส้อม"];
/** ขอเพิ่มเมนูได้หลังจ่ายเงินแล้ว และก่อนออเดอร์จบ (ตรงกับเซิร์ฟเวอร์) */
const EXTRA_OK = ["slip_review", "preparing", "ready", "delivering", "delivered", "served"];

const EXTRA_STATUS: Record<Extra["status"], string> = {
  pending: "รอร้านตอบ",
  accepted: "ร้านรับแล้ว รอลูกค้าจ่ายเพิ่ม",
  rejected: "ร้านไม่รับ",
  paid_review: "ลูกค้าแนบสลิปแล้ว รอร้านเช็กเงินเข้า",
  paid: "จ่ายส่วนเพิ่มแล้ว",
  cancelled: "ยกเลิกแล้ว",
};
const baht = (satang: number) => `${(satang / 100).toLocaleString("th-TH")}฿`;

/**
 * แชทชั่วคราวในออเดอร์ (ใช้ทั้งลูกค้าและร้าน) — อัปเดตทุก 4 วินาทีขณะเปิดอยู่
 * ฝั่งลูกค้า (เหมือนแอป iOS): ข้อความด่วน · ปุ่ม + ส่งออเดอร์ / ขอเพิ่มเมนู (ต้องมี shopId) / ถึงร้านแล้ว / ส่งจุดรับของ · สแกนจ่ายส่วนเพิ่ม
 */
export function ChatPanel({ orderId, peerName, onSeen, shopId }: { orderId: string; peerName: string; onSeen?: () => void; shopId?: string }) {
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
  }, [msgs?.length]);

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
  async function sendPhoto(file: File | undefined) {
    if (photoRef.current) photoRef.current.value = "";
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

  function card(m: Msg) {
    const meta = m.meta ?? {};
    if (m.kind === "image") {
      const src = `/api/orders/${orderId}/messages/${m.id}/photo`;
      return (
        <a className="chat-photo" href={src} target="_blank" rel="noopener" aria-label={t("เปิดรูปเต็ม")}>
          <img src={src} alt={t("รูปในแชท")} loading="lazy" />
        </a>
      );
    }
    if (m.kind === "order")
      return (
        <div className="chat-card">
          <strong>{t("ออเดอร์ #{code}", { code: meta.code })}</strong>
          <span className="small">{(meta.items ?? []).map((i: any) => `${i.name} ×${i.qty}`).join(", ")}</span>
          <span className="small muted">
            {STATUS_TH[meta.status] ?? meta.status} · {baht(meta.total ?? 0)}
            {meta.pickup_code ? ` · ${t("รหัสรับ")} ${meta.pickup_code}` : ""}
          </span>
        </div>
      );
    if (m.kind === "pickup")
      return (
        <div className="chat-card">
          <strong>{t("จุดรับของ")}</strong>
          {meta.note && <span>{meta.note}</span>}
          {meta.lat != null && (
            <a className="small" href={`https://www.google.com/maps?q=${meta.lat},${meta.lng}`} target="_blank" rel="noreferrer">
              {t("เปิดแผนที่")}
            </a>
          )}
        </div>
      );
    if (m.kind === "extra") {
      const ex = extras.find((e) => e.id === meta.extra_id);
      if (!ex) return <span>{m.body}</span>;
      return (
        <div className="chat-card">
          <strong>{t("ขอเพิ่มเมนู")}</strong>
          <span className="small">{ex.items.map((i) => `${i.name} ×${i.qty}`).join(", ")}</span>
          {ex.note && <span className="small muted">{ex.note}</span>}
          <span className="small">
            {t("ส่วนเพิ่ม")} {baht(ex.amount)} · {t(EXTRA_STATUS[ex.status])}
          </span>
          {me === "shop" && ex.status === "pending" && (
            <div className="row">
              <button type="button" className="btn primary" disabled={busy} onClick={() => act(`${ex.id}/answer`, { accept: true })}>
                {t("รับคำขอ")}
              </button>
              <button type="button" className="btn" disabled={busy} onClick={() => act(`${ex.id}/answer`, { accept: false })}>
                {t("ไม่รับ")}
              </button>
            </div>
          )}
          {me === "shop" && ex.status === "paid_review" && (
            <div className="row">
              <a className="btn" href={`/api/orders/${orderId}/extras/${ex.id}/slip`} target="_blank" rel="noreferrer">
                {t("ดูสลิป")}
              </a>
              <button type="button" className="btn primary" disabled={busy} onClick={() => act(`${ex.id}/confirm`, { ok: true })}>
                {t("ได้รับเงินแล้ว")}
              </button>
              <button type="button" className="btn" disabled={busy} onClick={() => act(`${ex.id}/confirm`, { ok: false })}>
                {t("ไม่พบเงินเข้า")}
              </button>
            </div>
          )}
          {me === "customer" && ex.status === "accepted" && <PayExtra orderId={orderId} extra={ex} busy={busy} onDone={load} onError={(m) => setError(m)} />}
          {me === "customer" && (ex.status === "pending" || ex.status === "accepted") && (
            <button type="button" className="btn sm ghost" disabled={busy} onClick={() => act(`${ex.id}/cancel`, {})}>
              {t("ยกเลิกคำขอ")}
            </button>
          )}
        </div>
      );
    }
    return <span>{m.body}</span>;
  }

  return (
    <section className="chat" aria-label={t("แชทกับ {name}", { name: peerName })}>
      <div className="chat-list" ref={listRef} role="log" aria-live="polite">
        {msgs === null && <div className="small muted">{t("กำลังโหลด…")}</div>}
        {msgs?.length === 0 && <div className="small muted chat-empty">{t("ยังไม่มีข้อความ · แชทนี้ลบเองหลังออเดอร์จบ 24 ชม.")}</div>}
        {msgs?.map((m) => (
          <div key={m.id} className={`bubble ${m.mine ? "mine" : ""}${firstIds.current?.has(String(m.id)) ? "" : " an-in"}`}>
            {card(m)}
            <time className="small">{timeTH(m.created_at)}</time>
          </div>
        ))}
      </div>
      {note && <div className="small muted">{t(note)}</div>}
      {error && (
        <div className="error" role="alert">
          {error}
        </div>
      )}
      {me === "customer" && order && order.new_total !== order.total && (
        <div className="small chat-total">{t("ยอดรวมใหม่หลังเพิ่มเมนู {0}", { 0: baht(order.new_total) })}</div>
      )}
      {open && me === "customer" && sheet && (
        <div className="chat-sheet an-up">
          <div className="row between">
            <strong>{sheet === "order" ? t("ส่งออเดอร์") : sheet === "extra" ? t("ขอเพิ่มเมนู") : t("ส่งจุดรับของ")}</strong>
            <button type="button" className="btn sm ghost" onClick={() => setSheet(null)}>
              {t("ปิด")}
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
      {open && me === "customer" && attach && !sheet && (
        <div className="chat-attach an-up" role="group" aria-label={t("แนบในแชท")}>
          <button type="button" className="attach-tile" disabled={busy} onClick={() => photoRef.current?.click()}>
            <span className="attach-ic" aria-hidden="true">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <rect x="3" y="5" width="18" height="14" rx="2" />
                <circle cx="9" cy="10" r="2" />
                <path d="M21 16l-5-5-8 8" />
              </svg>
            </span>
            {t("รูปภาพ")}
          </button>
          <button type="button" className="attach-tile" onClick={() => setSheet("order")}>
            <span className="attach-ic" aria-hidden="true">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6" />
              </svg>
            </span>
            {t("ส่งออเดอร์")}
          </button>
          {shopId && order && EXTRA_OK.includes(order.status) && (
            <button type="button" className="attach-tile" onClick={() => setSheet("extra")}>
              <span className="attach-ic" aria-hidden="true">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M12 5v14M5 12h14" />
                </svg>
              </span>
              {t("ขอเพิ่มเมนู")}
            </button>
          )}
          {order?.method === "pickup" && (
            <button type="button" className="attach-tile" disabled={busy} onClick={() => post({ kind: "arrived" })}>
              <span className="attach-ic" aria-hidden="true">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M4 10v10h16V10M3 10l2-6h14l2 6M3 10h18" />
                </svg>
              </span>
              {t("ถึงร้านแล้ว")}
            </button>
          )}
          {order?.method === "delivery" && (
            <button type="button" className="attach-tile" onClick={() => setSheet("pickup")}>
              <span className="attach-ic" aria-hidden="true">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M12 2a7 7 0 0 0-7 7c0 5 7 13 7 13s7-8 7-13a7 7 0 0 0-7-7zm0 9.5a2.5 2.5 0 1 1 0-5 2.5 2.5 0 0 1 0 5z" />
                </svg>
              </span>
              {t("ส่งจุดรับของ")}
            </button>
          )}
        </div>
      )}
      {open && me === "customer" && !sheet && (
        <div className="chat-quick" role="group" aria-label={t("ข้อความด่วน")}>
          {QUICK.map((q) => (
            <button key={q} type="button" className="chip" disabled={busy} onClick={() => post({ body: q })}>
              {t(q)}
            </button>
          ))}
        </div>
      )}
      {open && (
        <form
          className="chat-form"
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
        >
          {me === "customer" && (
            <button
              type="button"
              className={`btn chat-plus${attach || sheet ? " on" : ""}`}
              aria-expanded={attach || !!sheet}
              aria-label={attach || sheet ? t("ปิดแผงแนบ") : t("แนบรูป ออเดอร์ ขอเพิ่มเมนู หรือจุดรับของ")}
              onClick={() => {
                setSheet(null);
                setAttach(!(attach || sheet));
              }}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
                <path d="M12 5v14M5 12h14" />
              </svg>
            </button>
          )}
          {me === "shop" && (
            <button type="button" className="btn chat-plus" disabled={busy} aria-label={t("ส่งรูป")} onClick={() => photoRef.current?.click()}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <rect x="3" y="5" width="18" height="14" rx="2" />
                <circle cx="9" cy="10" r="2" />
                <path d="M21 16l-5-5-8 8" />
              </svg>
            </button>
          )}
          <input ref={photoRef} type="file" accept="image/*" hidden onChange={(e) => sendPhoto(e.target.files?.[0])} />
          <input
            className="input"
            value={text}
            maxLength={500}
            onChange={(e) => setText(e.target.value)}
            placeholder={t("พิมพ์ข้อความ…")}
            aria-label={t("ข้อความ")}
          />
          <button className="btn primary" disabled={busy || !text.trim()}>
            {t("ส่ง")}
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
