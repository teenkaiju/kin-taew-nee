import { ChatPhoto, PhotoButton } from "@/components/PhotoViewer.tsx";
import { dayLabel, Receipt, receiptMarks, sameGroup, TypingDots } from "@/components/ChatBits.tsx";
import { ShopChatMenu, SWAP_OK } from "@/components/ShopChatMenu.tsx";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { api, METHOD_TH, STATUS_TH, timeTH } from "@/lib/api.ts";
import { locale, t } from "@/lib/i18n.ts";
import { useLiveRoom, type ChatMsg } from "@/lib/chat-socket.ts";
import { fetchRecent, last } from "@/lib/recent.ts";
import { useDraft, useOutbox } from "@/lib/outbox.ts";
import { ChatInput, PendingMsg, Rich, SendButton, useStick } from "@/components/ChatRoomParts.tsx";
import { Link } from "@/app/router.tsx";
import { uploadSlip } from "@/lib/image.ts";
import { getLocation } from "@/lib/location.ts";
import { haptic } from "@/lib/haptics.ts";
import { kcIcon } from "@/components/kc-icons.tsx";

/** ใครในร้านเป็นคนพิมพ์ · ลูกค้าไม่เห็นชื่อ เห็นแค่ร้านหรือคนส่ง */
type Author = { role: "owner" | "front" | "courier"; name: string | null; me: boolean };
type Msg = { id: string; body: string; created_at: number; mine: boolean; kind?: string; meta?: any; by?: Author | null };
type Extra = {
  id: string;
  items: { name: string; qty: number; price: number }[];
  note: string;
  amount: number;
  status: "pending" | "accepted" | "rejected" | "paid_review" | "paid" | "cancelled";
  has_slip: boolean;
  /** ออเดอร์จบก่อนตกลงกัน: การ์ดปิดเอง */
  ended?: boolean;
  /** ร้านรับคำขอไปแล้วก่อนออเดอร์จบ: โอนไปแล้วยังแนบสลิปได้ */
  can_slip?: boolean;
};
type OrderInfo = { code: string; status: string; method: string; total: number; new_total: number; pickup_code: string | null };
export type ChatResp = {
  me: "customer" | "shop";
  /** คนส่งของออเดอร์นี้: ไม่เห็นสลิปและยืนยันเงินไม่ได้ */
  courier?: boolean;
  messages: Msg[];
  open: boolean;
  closes_note: string | null;
  blocked?: boolean;
  extras?: Extra[];
  order?: OrderInfo;
  shop?: { id: string; name: string; lat?: number | null; lng?: number | null };
  /** อีกฝั่งเปิดดูแชทล่าสุดเมื่อไร (ข้อความเราก่อนเวลานี้ = อ่านแล้ว) */
  peer_seen_at?: number;
  peer_typing?: boolean;
  muted?: boolean;
  /** บรรทัดสถานะออเดอร์ในแชท */
  events?: { at: number; text: string }[];
  /** ร้าน: ข้อความด่วนที่ตั้งเอง */
  quick?: string[] | null;
  /** ออเดอร์จบแล้ว: คุยต่อได้ถึงเวลานี้ แล้วแชทลบเอง */
  deletes_at?: number | null;
};
type Shareable = { id: string; code: string; status: string; total: number; item_summary: string | null };
type MenuItem = { id: string; name: string; price: number; available: boolean };
type Sheet = "order" | "extra" | "pickup" | null;

/** ข้อความด่วนของลูกค้า (เหมือนแอป iOS) */
const QUICK = ["ถึงหน้าร้านแล้ว", "ขอบคุณ", "อีก 5 นาทีถึง", "ขอไม่ใส่ผัก", "ขอช้อนส้อม"];
/** ออเดอร์ที่ร้านส่ง: ลูกค้ารออยู่ที่ห้อง ไม่ได้มาหน้าร้าน */
const QUICK_DELIVERY = ["ลงไปรับแล้ว", "วางหน้าห้องได้เลย", "รอแป๊บนึง", "ขอบคุณ", "ขอช้อนส้อม"];
const QUICK_DINEIN = ["ขอน้ำเปล่า", "ขอช้อนส้อม", "ขอไม่ใส่ผัก", "ขอบคุณ"];
const quickOf = (method?: string) => (method === "delivery" ? QUICK_DELIVERY : method === "dinein" ? QUICK_DINEIN : QUICK);
/** ป้ายในการ์ดแจ้งปัญหา */
const PROBLEM_PILL = (status: string, replied: boolean): [string, string] =>
  status === "closed"
    ? ["จบแล้ว", "ok"]
    : status === "escalated" || status === "following"
      ? ["แอดมินช่วยดูอยู่", "info"]
      : replied
        ? ["ร้านตอบแล้ว", "warn"]
        : ["รอร้านตอบ", "bad"];
/** ข้อความด่วนของร้าน */
/** ข้อความด่วนของคนส่ง (ชุดเดียวกับ WideJobs.quick ในแอป iOS) */
const RIDER_QUICK = ["ถึงหน้าหอแล้ว", "วางไว้หน้าห้องให้แล้ว", "หาห้องไม่เจอ ช่วยบอกทางหน่อย"];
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
/** คนละคนในร้านพิมพ์ติดกัน: แยกกลุ่ม จะได้เห็นชื่อครบ */
const byKey = (m?: Msg) => (m?.by ? (m.by.name ?? m.by.role) : "");
const baht = (satang: number) => `${(satang / 100).toLocaleString("th-TH")}฿`;

/** สีป้ายสถานะออเดอร์ (ใช้ในแถบออเดอร์และรายการแชท) */
export function statusTone(status: string) {
  if (["cancelled", "rejected"].includes(status)) return "bad";
  if (["ready", "delivered", "served", "completed"].includes(status)) return "ok";
  if (status === "delivering") return "brand";
  return "warn";
}

export { KC_ICON, kcIcon } from "@/components/kc-icons.tsx";

/**
 * ห้องแชทของออเดอร์ (ใช้ทั้งลูกค้าและร้าน) ตามแคนวาส "ระบบแชท" — ข้อความเด้งทันทีผ่านสายเรียลไทม์ (สำรอง: ดึงเองเป็นระยะ)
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
  foot,
  bare = false,
  rider = false,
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
  /** ใต้ข้อความ เหนือแถบพิมพ์ (รายการอาหารบนจอกว้าง) */
  foot?: ReactNode;
  /** ไม่แสดงแถบออเดอร์บนสุด (หน้าที่ครอบบอกอยู่แล้ว) */
  bare?: boolean;
  /** คนส่งเปิดอยู่: เสนอเมนูแทนไม่ได้ (เป็นงานของหน้าร้าน) */
  rider?: boolean;
}) {
  const path = `/orders/${orderId}/messages`;
  // เปิดห้องเดิมซ้ำ: เห็นข้อความเดิมทันที แล้วของใหม่มาแทน (สถานะและปุ่มโหลดใหม่ทุกครั้งที่เปิด)
  const [seed] = useState(() => last<ChatResp>(path));
  const [msgs, setMsgs] = useState<Msg[] | null>(seed?.messages ?? null);
  const [open, setOpen] = useState(seed?.open ?? true);
  const [note, setNote] = useState<string | null>(seed?.closes_note ?? null);
  const [extras, setExtras] = useState<Extra[]>(seed?.extras ?? []);
  // null จนกว่าโหลดครั้งแรกเสร็จ (เว็บร้านไม่เห็นปุ่มของลูกค้าแม้ชั่วขณะ)
  const [me, setMe] = useState<"customer" | "shop" | null>(seed?.me ?? null);
  const [courier, setCourier] = useState(seed ? !!seed.courier : rider);
  const [text, setText] = useDraft(path);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [order, setOrder] = useState<OrderInfo | null>(seed?.order ?? null);
  const [attach, setAttach] = useState(false);
  const [sheet, setSheet] = useState<Sheet>(null);
  const [peerSeen, setPeerSeen] = useState(seed?.peer_seen_at ?? 0);
  /** อีกฝั่งกำลังพิมพ์ ตามที่เซิร์ฟเวอร์บอก (ใช้ตอนไม่มีสายสด) */
  const [polledTyping, setPolledTyping] = useState(false);
  const [events, setEvents] = useState<{ at: number; text: string }[]>(seed?.events ?? []);
  const [quick, setQuick] = useState<string[] | null>(seed?.quick ?? null);
  const [shopPos, setShopPos] = useState<ChatResp["shop"] | null>(seed?.shop ?? null);
  const [deletesAt, setDeletesAt] = useState<number | null>(seed?.deletes_at ?? null);
  const [online, setOnline] = useState(() => navigator.onLine);
  const typingSent = useRef(0);
  const photoRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const onDataRef = useRef(onData);
  onDataRef.current = onData;
  // ข้อความที่มีอยู่ตอนเปิดแชทไม่ต้องเด้ง เฉพาะข้อความใหม่ที่ขยายจากมุม 180ms
  /** ข้อความที่ใส่ลงแชทเองก่อนโหลด: เราเพิ่งส่ง หรือมากับสัญญาณ (คำขอโหลดที่ออกไปก่อนอาจยังไม่มี) */
  const sentIds = useRef(new Set<string>());
  const firstIds = useRef<Set<string> | null>(null);
  if (msgs && !firstIds.current) firstIds.current = new Set(msgs.map((m) => String(m.id)));

  const opened = useRef(false);
  const load = useCallback(async () => {
    try {
      // open=1 เฉพาะรอบแรก: เปิดห้องแล้ว แจ้งเตือนของห้องนี้ถือว่าอ่าน
      const r = await fetchRecent<ChatResp>(path, (p) => api(opened.current ? p : `${p}?open=1`));
      opened.current = true;
      setMsgs((prev) => {
        // คำขอที่ออกไปก่อนส่งเสร็จอาจยังไม่มีข้อความที่เพิ่งส่ง: เก็บข้อความนั้นไว้ ไม่ให้หายแล้วโผล่ใหม่
        const ids = new Set(r.messages.map((m) => m.id));
        const keep = (prev ?? []).filter((m) => sentIds.current.has(m.id) && !ids.has(m.id));
        // เหมือนเดิมทุกอย่าง = ไม่วาดใหม่ (เทียบเนื้อหาด้วย การ์ดเปลี่ยนสถานะได้โดยจำนวนข้อความเท่าเดิม)
        if (!keep.length && prev && JSON.stringify(prev) === JSON.stringify(r.messages)) return prev;
        for (const m of r.messages) sentIds.current.delete(m.id);
        return keep.length ? [...r.messages, ...keep] : r.messages;
      });
      setExtras(r.extras ?? []);
      setMe(r.me);
      setCourier(!!r.courier);
      setOpen(r.open);
      setNote(r.closes_note);
      setOrder(r.order ?? null);
      setPeerSeen(r.peer_seen_at ?? 0);
      setPolledTyping(!!r.peer_typing);
      setEvents(r.events ?? []);
      setQuick(r.quick ?? null);
      setShopPos(r.shop ?? null);
      setDeletesAt(r.deletes_at ?? null);
      onDataRef.current?.(r);
      onSeen?.();
    } catch (e: any) {
      // เน็ตหลุด: แถบบนบอกอยู่แล้ว ไม่ต้องขึ้นข้อผิดพลาดซ้ำ
      if (navigator.onLine) setError(t(e.message));
    }
  }, [path, onSeen]);

  useEffect(() => {
    load();
  }, [load]);
  /** ใส่ข้อความลงห้องทันที (มีอยู่แล้ว = ไม่ทำอะไร) */
  const put = useCallback((m: Msg) => {
    sentIds.current.add(m.id);
    setMsgs((l) => (l?.some((x) => x.id === m.id) ? l : [...(l ?? []), m]));
  }, []);
  // ข้อความตัวอักษรมากับสัญญาณ: ขึ้นจอเลย แล้วโหลดตาม (ชื่อคนตอบ อ่านแล้ว การ์ด)
  const onMsg = useCallback(
    (m: ChatMsg) => {
      if (!me) return;
      const mine = m.from === me;
      put({ id: m.id, body: m.body, created_at: m.created_at, mine, kind: "text", by: m.courier && !mine ? { role: "courier", name: null, me: false } : null });
    },
    [me, put]
  );
  const live = useLiveRoom(`/orders/${encodeURIComponent(orderId)}/ws`, load, open, onMsg);
  const peerTyping = live.peerTyping || (polledTyping && !live.connected);
  const out = useOutbox(path, (m) => {
    haptic("success");
    if (!m.photo) {
      firstIds.current?.add(String(m.id));
      put({ id: m.id, body: m.body, created_at: m.created_at, mine: true, kind: "text" });
    }
    live.sent();
    load(); // รูป ข้อความตอบอัตโนมัติ และ "อ่านแล้ว" มาตามหลัง
  });
  // ถึงเซิร์ฟเวอร์แล้วแต่คำตอบยังไม่กลับมา: เห็นข้อความเดียว ไม่ซ้อนกัน
  const pending = out.items.filter((p) => !msgs?.some((m) => m.id === p.id));
  const stick = useStick(msgs === null ? undefined : (msgs.filter((m) => !m.mine).at(-1)?.id ?? ""), [
    msgs?.length,
    extras.length,
    pending.length,
    peerTyping,
    events.length,
  ]);

  /** เน็ตกลับมา: ข้อความรอส่งไปต่อเอง (lib/outbox.ts) */
  useEffect(() => {
    const on = () => {
      setOnline(true);
      setError(null);
      load();
    };
    const off = () => setOnline(false);
    addEventListener("online", on);
    addEventListener("offline", off);
    return () => {
      removeEventListener("online", on);
      removeEventListener("offline", off);
    };
  }, [load]);

  function enqueue(body: string, file?: File) {
    setError(null);
    setAttach(false);
    if (file) out.sendPhoto(file);
    else out.send(body);
    stick.toEnd();
  }

  /** บอกอีกฝั่งว่ากำลังพิมพ์ (ไม่เกินทุก 3 วินาที) */
  function typing(value: string) {
    setText(value);
    if (live.connected) return live.typing(value);
    if (!value.trim() || Date.now() - typingSent.current < 3000) return;
    typingSent.current = Date.now();
    api(`/orders/${orderId}/typing`, { method: "POST", json: {} }).catch(() => {});
  }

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

  /** ลูกค้าตอบข้อเสนอเปลี่ยนเมนู */
  async function answerSwap(id: string, accept: boolean) {
    setBusy(true);
    setError(null);
    try {
      await api(`/orders/${orderId}/swaps/${id}/answer`, { method: "POST", json: { accept } });
      haptic("success");
    } catch (e: any) {
      haptic("warning");
      setError(t(e.message));
    } finally {
      setBusy(false);
      load();
    }
  }

  /** ส่งรูปในแชท (ย่อเป็น WebP ในเครื่องก่อนส่ง) */
  function sendPhoto(input: HTMLInputElement | null, file: File | undefined) {
    if (input) input.value = "";
    if (!file) return;
    enqueue(t("รูปภาพ"), file);
  }

  function send() {
    const body = text.trim();
    if (!body) return;
    setText("");
    typingSent.current = 0;
    enqueue(body);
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
        <ChatPhoto src={src} at={m.created_at} title={m.mine ? t("คุณ") : peerName} note={t("รูปในแชทลบพร้อมแชท 24 ชม. หลังออเดอร์จบ · บันทึกเก็บไว้ได้")} />,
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
    if (m.kind === "swap") {
      const live = meta.status === "pending" && !!order && SWAP_OK.includes(order.status);
      const [label, tone] =
        meta.status === "accepted"
          ? ["ตกลงแล้ว", "ok"]
          : meta.status === "rejected"
            ? ["ไม่เปลี่ยน", "bad"]
            : live
              ? [me === "shop" ? "รอลูกค้าตอบ" : "รอคุณตอบ", "warn"]
              : ["หมดเวลาตอบ", ""];
      return [
        <div className="kc-card">
          <span className="kc-card-h">
            {kcIcon("swap", 20)}
            {t("เสนอเมนูแทน")}
          </span>
          <span>{t("{0} หมด เปลี่ยนเป็น {1} ×{2}", { 0: meta.from, 1: meta.to, 2: meta.qty })}</span>
          <span className="amt">
            <span>{t("ราคาเท่าเดิม {0}", { 0: baht(meta.price * meta.qty) })}</span>
            {order && <span className={`kc-pill ${tone}`}>{t(label)}</span>}
          </span>
          {live && me === "customer" && (
            <div className="kc-card-acts">
              <div className="row2">
                <button type="button" className="kc-btn primary" disabled={busy} onClick={() => answerSwap(m.id, true)}>
                  {t("ตกลงเปลี่ยน")}
                </button>
                <button type="button" className="kc-btn" disabled={busy} onClick={() => answerSwap(m.id, false)}>
                  {t("ไม่เปลี่ยน")}
                </button>
              </div>
            </div>
          )}
        </div>,
        true,
      ];
    }
    if (m.kind === "problem") {
      const [label, tone] = PROBLEM_PILL(meta.status ?? "open", !!meta.replied);
      return [
        <div className="kc-card">
          <span className="kc-card-h">
            {kcIcon("flag", 20)}
            <span>{me === "shop" ? t("ลูกค้าแจ้งปัญหา") : t("แจ้งปัญหา")}</span>
            <span className={`kc-pill ${tone}`}>{t(label)}</span>
          </span>
          <strong>{meta.title ? t(meta.title) : m.body.split("\n")[0].replace(/^แจ้งปัญหา:\s*/, "")}</strong>
          {(meta.note ?? m.body.split("\n").slice(1).join("\n")) && <span>{meta.note ?? m.body.split("\n").slice(1).join("\n")}</span>}
          {me === "shop" && !meta.replied && (meta.status ?? "open") === "open" && (
            <span className="mut">{t("ตอบในแชทนี้ภายใน 24 ชม. ไม่ตอบ แอดมินจะเข้ามาช่วยดู")}</span>
          )}
        </div>,
        true,
      ];
    }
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
    return [
      <span className="kc-bub">
        <Rich text={m.body} />
      </span>,
      false,
    ];
  }

  function ExtraCard({ ex }: { ex: Extra }) {
    const [label, tone] = ex.ended ? ["ปิดแล้ว", ""] : courier && ex.status === "paid_review" ? ["หน้าร้านกำลังเช็ก", "warn"] : EXTRA_PILL[ex.status];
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
        {ex.ended && <span className="mut">{ex.can_slip && !shop ? t("ออเดอร์จบแล้ว ถ้ายังไม่ได้โอนไม่ต้องจ่ายเพิ่ม") : t("ออเดอร์จบก่อนตกลงกัน ไม่ต้องจ่ายเพิ่ม")}</span>}
        {!shop && ex.can_slip && open && (
          <div className="kc-card-acts">
            <SlipButton orderId={orderId} extra={ex} busy={busy} className="kc-btn" label="โอนไปแล้ว แนบสลิป" onDone={load} onError={(m) => setError(m)} />
          </div>
        )}
        {courier && ex.status === "paid_review" && <span className="mut">{t("เจ้าของหรือหน้าร้านเป็นคนยืนยันเงิน")}</span>}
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
        {shop && !courier && ex.status === "paid_review" && (
          <div className="kc-card-acts">
            <span className="mut">{t("เช็กยอดเงินเข้าในแอปธนาคารก่อนกด")}</span>
            <PhotoButton className="kc-btn" src={`/api/orders/${orderId}/extras/${ex.id}/slip`} alt={t("สลิป")} title={t("สลิป")}>
              {t("ดูสลิป")}
            </PhotoButton>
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

  // แถวในห้อง: ข้อความ + บรรทัดสถานะออเดอร์ เรียงตามเวลา · ป้ายวันคั่นเมื่อเปลี่ยนวัน
  type Item = { at: number; m?: Msg; ev?: { at: number; text: string } };
  const items = ([...events.map((ev) => ({ at: ev.at, ev })), ...(msgs ?? []).map((m) => ({ at: m.created_at, m }))] as Item[]).sort(
    (a, b) => a.at - b.at || (a.ev ? -1 : 0) - (b.ev ? -1 : 0)
  );
  const rows: ReactNode[] = [];
  let lastDay = "";
  const divider = (at: number) => {
    const day = new Date(at * 1000).toDateString();
    if (day === lastDay) return;
    lastDay = day;
    rows.push(
      <div key={`d-${day}`} className="kc-day">
        {dayLabel(at)}
      </div>
    );
  };
  // คำว่า อ่านแล้ว/ส่งแล้ว ขึ้นเฉพาะตัวล่าสุด · ข้อความติดกันในนาทีเดียวกันโชว์เวลาครั้งเดียว
  const said = items.flatMap((x) => (x.m ? [x.m] : []));
  const marks = receiptMarks(said, (m) => peerSeen > m.created_at);
  for (const [n, it] of (msgs === null ? [] : items).entries()) {
    divider(it.at);
    if (it.ev) {
      const done = /จบ|ส่งถึง|พร้อม|เสิร์ฟ/.test(it.ev.text);
      rows.push(
        <div key={`e-${it.ev.at}-${it.ev.text}`} className={`kc-sys${done ? " ok" : ""}`}>
          {timeTH(it.ev.at)} · {t(it.ev.text)}
        </div>
      );
      continue;
    }
    const m = it.m!;
    const [content, wide] = body(m);
    // ร้านเห็นชื่อคนในทีมที่ตอบ · ลูกค้าเห็นว่าเป็นร้านหรือคนส่ง
    const who = m.mine
      ? m.by && !m.by.me && m.by.name
        ? `${m.by.name}${m.by.role === "courier" ? ` ${t("คนส่ง")}` : ""}`
        : ""
      : me === "shop"
        ? peerName
        : m.by?.role === "courier"
          ? t("คนส่ง")
          : t("ร้าน");
    const mark = m.mine ? marks.get(said.indexOf(m)) : undefined;
    const joined = mark === undefined && sameGroup(m, items[n + 1]?.m) && byKey(m) === byKey(items[n + 1]?.m);
    rows.push(
      <div
        key={m.id}
        className={`kc-msg${m.mine ? " mine" : ""}${wide ? " wide" : ""}${joined ? " joined" : ""}${firstIds.current?.has(String(m.id)) ? "" : " an-in"}`}
      >
        {content}
        {!joined && (
          <span className="kc-meta">
            {who ? `${who} · ${timeTH(m.created_at)}` : timeTH(m.created_at)}
            {mark !== undefined && <Receipt read={mark} />}
          </span>
        )}
      </div>
    );
  }
  for (const [n, p] of pending.entries()) {
    divider(p.at);
    rows.push(<PendingMsg key={p.key} item={p} next={pending[n + 1]} onRetry={out.retry} onDrop={out.drop} onEdit={setText} />);
  }
  if (open && peerTyping) rows.push(<TypingDots key="typing" name={me === "shop" ? peerName : t("ร้าน")} />);

  const canExtra = !!shopId && !!order && EXTRA_OK.includes(order.status);
  const isCustomer = me === "customer";

  return (
    <section className={`kc${fill ? " fill" : ""}`} aria-label={t("แชทกับ {name}", { name: peerName })}>
      {order && !bare && (
        <div className="kc-obar">
          <span className="kc-obar-ic">{kcIcon("receipt", 20)}</span>
          <span className="kc-obar-txt">
            <strong>
              #{order.code} · {METHOD_TH[order.method] ?? order.method} · {baht(order.new_total)}
            </strong>
            <span className={`kc-pill ${statusTone(order.status)}`}>
              {/* ร้านเห็นว่า "ยังไม่จ่าย" ตรงกับรายการแชท · ลูกค้าเห็นขั้นตอนที่ต้องทำต่อ */}
              {me === "shop" && ["pending_payment", "awaiting_slip"].includes(order.status) ? t("ยังไม่จ่าย") : (STATUS_TH[order.status] ?? order.status)}
            </span>
          </span>
          {orderHref && (
            <Link href={orderHref} className="kc-btn sm">
              {t("ดูออเดอร์")}
            </Link>
          )}
        </div>
      )}
      {!online && (
        <div className="kc-offline" role="status">
          {t("ไม่มีอินเทอร์เน็ต · ข้อความจะส่งเมื่อกลับมาออนไลน์")}
        </div>
      )}
      <div className="kc-list" ref={stick.ref} role="log" aria-live="polite">
        {msgs === null && (
          <>
            <div className="kc-sk" style={{ width: "55%" }} aria-hidden="true" />
            <div className="kc-sk" style={{ width: "40%", alignSelf: "flex-end" }} aria-hidden="true" />
            <div className="kc-sk" style={{ width: "62%" }} aria-hidden="true" />
            <span className="sr-only">{t("กำลังโหลดแชท")}</span>
          </>
        )}
        {msgs?.length === 0 && pending.length === 0 && events.length === 0 && (
          <div className="kc-empty">
            {open ? (isCustomer ? t("ทักร้านได้เลย เช่น ขอไม่ใส่ผัก หรือบอกว่าใกล้ถึงแล้ว") : t("ยังไม่มีข้อความ")) : t("ไม่มีข้อความในแชทนี้")}
            <br />
            {t("แชทนี้ลบเองหลังออเดอร์จบ 24 ชม.")}
          </div>
        )}
        {rows}
      </div>
      {stick.jump}
      {foot}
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
            <button type="button" className="kc-tile" disabled={busy || !!deletesAt || order?.method !== "pickup"} onClick={() => post({ kind: "arrived" })}>
              <span>{kcIcon("store", 24)}</span>
              {t("ถึงร้านแล้ว")}
            </button>
            <button type="button" className="kc-tile" disabled={!!deletesAt || order?.method !== "delivery"} onClick={() => setSheet("pickup")}>
              <span>{kcIcon("pin", 24)}</span>
              {t("ส่งจุดรับของ")}
            </button>
          </div>
          <p>{t("ส่งจุดรับของใช้ได้เฉพาะออเดอร์ที่ร้านส่ง · ขอเพิ่มเมนูได้หลังจ่ายเงิน")}</p>
        </div>
      )}
      {open && me === "shop" && attach && (
        <ShopChatMenu
          orderId={orderId}
          status={order?.status ?? ""}
          quick={courier ? RIDER_QUICK : (quick ?? SHOP_QUICK)}
          rider={courier}
          shop={shopPos}
          busy={busy}
          onPhoto={() => photoRef.current?.click()}
          onCamera={() => cameraRef.current?.click()}
          onText={(q) => {
            enqueue(q);
            setAttach(false);
          }}
          onCard={post}
          onSent={() => {
            haptic("success");
            setAttach(false);
            load();
          }}
          onError={setError}
        />
      )}
      {open && !!deletesAt && (
        <p className="kc-left">{t("ออเดอร์จบแล้ว คุยต่อได้อีก {0} ชม. แล้วแชทนี้ลบเอง", { 0: Math.max(1, Math.ceil((deletesAt - Date.now() / 1000) / 3600)) })}</p>
      )}
      {open && isCustomer && !deletesAt && !sheet && !attach && !text && (
        <div className="kc-quick" role="group" aria-label={t("ข้อความด่วน")}>
          {quickOf(order?.method).map((q) => (
            <button key={q} type="button" onClick={() => enqueue(q)}>
              {t(q)}
            </button>
          ))}
        </div>
      )}
      {!open && me && (
        <div className="kc-closed">
          <span>{note ? t(note) : t("ส่งข้อความในแชทนี้ไม่ได้")}</span>
          {isCustomer && order && (
            <div className="kc-closed-acts">
              {order.status === "completed" && (
                <Link href={`/o/${orderId}#review`} className="kc-btn primary">
                  {t("รีวิวร้าน")}
                </Link>
              )}
              <Link href={`/chat/team?about=${encodeURIComponent(order.code)}`} className="kc-btn">
                {t("มีปัญหา? ติดต่อทีมงาน")}
              </Link>
            </div>
          )}
        </div>
      )}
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
            <button
              type="button"
              className={`kc-round${attach ? " on" : ""}`}
              aria-expanded={attach}
              aria-label={attach ? t("ปิดแผงเมนู") : t("เปิดแผงเมนูแชทลูกค้า")}
              onClick={() => setAttach(!attach)}
            >
              {kcIcon("plus", 22)}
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
          <ChatInput
            value={text}
            onChange={typing}
            onSend={send}
            onFocus={() => setAttach(false)}
            max={500}
            placeholder={isCustomer ? t("พิมพ์ข้อความถึงร้าน") : t("พิมพ์ข้อความถึงลูกค้า")}
          />
          <SendButton disabled={!text.trim()} />
        </form>
      )}
    </section>
  );
}

/** สแกนจ่ายส่วนเพิ่ม: QR พร้อมเพย์ของร้านตามยอด แล้วแนบสลิป (ระบบอ่าน QR บนสลิปเหมือนตอนจ่ายออเดอร์) */
type SlipProps = { orderId: string; extra: Extra; busy: boolean; onDone: () => void; onError: (m: string) => void };
function PayExtra(p: SlipProps) {
  return (
    <div className="extra-pay">
      <span className="small">{t("สแกนจ่ายส่วนเพิ่ม {0} แล้วแนบสลิป", { 0: baht(p.extra.amount) })}</span>
      <img
        className="extra-qr"
        src={`/api/orders/${p.orderId}/extras/${p.extra.id}/qr.svg`}
        alt={t("QR พร้อมเพย์ ยอด {0}", { 0: baht(p.extra.amount) })}
        width={180}
        height={180}
      />
      <SlipButton {...p} className="btn primary sm" label="แนบสลิป" />
    </div>
  );
}

/** ปุ่มเลือกรูปสลิปส่วนเพิ่มแล้วส่งทันที */
function SlipButton({ orderId, extra, busy, onDone, onError, className, label }: SlipProps & { className: string; label: string }) {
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
    <>
      <button type="button" className={className} disabled={busy || sending} onClick={() => fileRef.current?.click()}>
        {sending ? t("กำลังส่งสลิป…") : t(label)}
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
    </>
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
