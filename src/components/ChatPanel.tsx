import { PhotoNote, PhotoRow, useChatPhotos, waiting, type Pic } from "@/components/ChatPhotos.tsx";
import { PHOTO_GAP, photoRun } from "@/lib/photo-groups.ts";
import { dayLabel, Receipt, receiptMarks, sameGroup, TypingDots } from "@/components/ChatBits.tsx";
import { ShopChatMenu } from "@/components/ShopChatMenu.tsx";
import {
  ArrivedCard,
  ExtraCard,
  NEWS,
  NewsCard,
  PlacedCard,
  ProblemCard,
  RefundCard,
  SharedOrderCard,
  SpotCard,
  SwapCard,
  type Extra,
  type OrderInfo,
  type RoomCtx,
} from "@/components/OrderRoomCards.tsx";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { api, METHOD_TH, STATUS_TH, timeTH } from "@/lib/api.ts";
import { locale, t } from "@/lib/i18n.ts";
import { useLiveRoom, type ChatMsg } from "@/lib/chat-socket.ts";
import { fetchRecent, last } from "@/lib/recent.ts";
import { useDraft, useOutbox } from "@/lib/outbox.ts";
import { ChatInput, PendingMsg, Rich, SendButton, useStick } from "@/components/ChatRoomParts.tsx";
import { Link } from "@/app/router.tsx";
import { getLocation } from "@/lib/location.ts";
import { haptic } from "@/lib/haptics.ts";
import { kcIcon } from "@/components/kc-icons.tsx";

/** ใครในร้านเป็นคนพิมพ์ · ลูกค้าไม่เห็นชื่อ เห็นแค่ร้านหรือคนส่ง */
type Author = { role: "owner" | "front" | "courier"; name: string | null; me: boolean };
type Msg = { id: string; body: string; created_at: number; mine: boolean; kind?: string; meta?: any; by?: Author | null };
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
  events?: { at: number; text: string; key?: string }[];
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
/** ข้อความด่วนของร้าน */
/** ข้อความด่วนของคนส่ง (ชุดเดียวกับ WideJobs.quick ในแอป iOS) */
const RIDER_QUICK = ["ถึงหน้าหอแล้ว", "วางไว้หน้าห้องให้แล้ว", "หาห้องไม่เจอ ช่วยบอกทางหน่อย"];
const SHOP_QUICK = ["รอสักครู่นะ", "อาหารพร้อมแล้ว", "ของหมด ขอเปลี่ยนได้ไหม", "ขอบคุณ"];
/** ขอเพิ่มเมนูได้หลังจ่ายเงินแล้ว และก่อนออเดอร์จบ (ตรงกับเซิร์ฟเวอร์) */
const EXTRA_OK = ["slip_review", "preparing", "ready", "delivering", "delivered", "served"];

export type PhotosRef = { current: (() => void) | null };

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
  photosRef,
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
  /** ให้เมนูของหน้าที่ครอบเปิด "รูปในแชท" ได้ */
  photosRef?: PhotosRef;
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
  const [events, setEvents] = useState<{ at: number; text: string; key?: string }[]>(seed?.events ?? []);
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
    firstIds.current?.add(String(m.id));
    put({ id: m.id, body: m.body, created_at: m.created_at, mine: true, kind: m.photo ? "image" : "text" });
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

  function enqueue(body: string, files: File[] = []) {
    setError(null);
    setAttach(false);
    for (const f of files) out.sendPhoto(f);
    if (body) out.send(body);
    stick.toEnd();
  }

  const picOf = (m: Msg): Pic => ({
    id: m.id,
    src: `/api/orders/${orderId}/messages/${m.id}/photo`,
    who: m.mine ? t("คุณ") : me === "customer" && m.by?.role === "courier" ? t("คนส่ง") : peerName,
    at: m.created_at,
    w: m.meta?.w,
    h: m.meta?.h,
  });
  const photos = useChatPhotos((msgs ?? []).filter((m) => m.kind === "image").map(picOf), (files, body) => enqueue(body, files));
  useEffect(() => {
    if (photosRef) photosRef.current = photos.showAll;
  });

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

  /** ถ่ายรูปแล้วส่งเลย (กล้องให้ดูรูปก่อนอยู่แล้ว) */
  function shoot(input: HTMLInputElement) {
    const file = input.files?.[0];
    input.value = "";
    if (file) enqueue("", [file]);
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

  const ctx: RoomCtx = { me, courier, orderId, order, open, busy, reload: load, fail: (m) => setError(m), act };

  /** เนื้อหาของข้อความแต่ละแบบ · คืน [เนื้อหา, กว้าง (การ์ด)] */
  function body(m: Msg): [ReactNode, boolean] {
    const meta = m.meta ?? {};
    if (m.kind === "order") return [<SharedOrderCard meta={meta} />, true];
    if (m.kind === "pickup") return [<SpotCard meta={meta} />, true];
    if (m.kind === "swap") return [<SwapCard c={ctx} meta={meta} onAnswer={(yes) => answerSwap(m.id, yes)} />, true];
    if (m.kind === "problem") return [<ProblemCard c={ctx} meta={meta} body={m.body} />, true];
    if (m.kind === "arrived") return [<ArrivedCard c={ctx} meta={meta} />, true];
    if (m.kind === "extra") {
      const ex = extras.find((e) => e.id === meta.extra_id);
      if (!ex) return [<span className="kc-bub">{m.body}</span>, false];
      return [<ExtraCard c={ctx} ex={ex} />, true];
    }
    return [
      <span className="kc-bub">
        <Rich text={m.body} />
      </span>,
      false,
    ];
  }

  // แถวในห้อง: ข้อความ + บรรทัดสถานะออเดอร์ เรียงตามเวลา · ป้ายวันคั่นเมื่อเปลี่ยนวัน
  type Item = { at: number; m?: Msg; ev?: { at: number; text: string; key?: string } };
  // การ์ดออเดอร์ขึ้นเองตอนลูกค้าจ่าย · เรื่องคืนเงินต่อท้ายบรรทัดยกเลิก (ทั้งคู่อ่านจากออเดอร์ ไม่ใช่ข้อความ)
  const auto = order?.placed_at ? [{ at: order.placed_at, text: "", key: "placed" }] : [];
  const over = order?.refund ? events.filter((e) => e.key === "cancelled" || e.key === "rejected").map((e) => ({ ...e, key: "refund" })) : [];
  const items = ([...[...auto, ...events, ...over].map((ev) => ({ at: ev.at, ev })), ...(msgs ?? []).map((m) => ({ at: m.created_at, m }))] as Item[]).sort(
    (a, b) => a.at - b.at || (a.ev ? -1 : 0) - (b.ev ? -1 : 0)
  );
  const news = me === "customer" ? events.filter((e) => NEWS[e.key ?? ""]).at(-1) : undefined;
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
  const rowMsgs = items.map((x) => x.m);
  // รูปที่กำลังส่ง (อยู่หน้าคิว)
  const sending = pending.slice(0, pending.findIndex((p) => !p.file) < 0 ? pending.length : pending.findIndex((p) => !p.file));
  let drawn = 0;
  let skipTo = 0;
  for (const [n, it] of (msgs === null ? [] : items).entries()) {
    divider(it.at);
    if (it.ev && order && (it.ev.key === "placed" || it.ev.key === "refund" || it.ev === news)) {
      rows.push(
        <div key={`c-${it.ev.key}`} className="kc-msg wide">
          {it.ev.key === "placed" ? <PlacedCard c={ctx} /> : it.ev.key === "refund" ? <RefundCard c={ctx} /> : <NewsCard k={it.ev.key!} at={it.at} />}
        </div>
      );
      continue;
    }
    if (it.ev) {
      const done = /จบ|ส่งถึง|พร้อม|เสิร์ฟ/.test(it.ev.text);
      rows.push(
        <div key={`e-${it.ev.at}-${it.ev.text}`} className={`kc-sys${done ? " ok" : ""}`}>
          {timeTH(it.ev.at)} · {t(it.ev.text)}
        </div>
      );
      continue;
    }
    // รูปติดกันของคนเดียวกันอยู่แถวเดียว · รูปที่กำลังส่งต่อท้ายแถวของตัวเอง
    if (n < skipTo) continue;
    const run = photoRun(rowMsgs, n, byKey);
    if (run) skipTo = n + run;
    const m = items[n + Math.max(run, 1) - 1].m!;
    const group = run ? rowMsgs.slice(n, n + run).map((x) => x!) : [];
    const tail = run && n + run === items.length && m.mine && pending[0]?.file && pending[0].at - m.created_at <= PHOTO_GAP ? sending : [];
    if (tail.length) drawn = tail.length;
    const [content, wide]: [ReactNode, boolean] = run
      ? [<PhotoRow pics={[...group.map(picOf), ...tail.map(waiting)]} onOpen={photos.open} onRetry={out.retry} />, false]
      : body(m);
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
    const after = items[n + Math.max(run, 1)]?.m;
    const joined = mark === undefined && sameGroup(m, after) && byKey(m) === byKey(after);
    rows.push(
      <div
        key={group[0]?.id ?? m.id}
        className={`kc-msg${m.mine ? " mine" : ""}${wide ? " wide" : ""}${joined ? " joined" : ""}${firstIds.current?.has(String(m.id)) ? "" : " an-in"}`}
      >
        {content}
        {tail.length ? (
          <PhotoNote items={tail} onDrop={out.drop} />
        ) : (
          !joined && (
            <span className="kc-meta">
              {who ? `${who} · ${timeTH(m.created_at)}` : timeTH(m.created_at)}
              {mark !== undefined && <Receipt read={mark} />}
            </span>
          )
        )}
      </div>
    );
  }
  if (sending.length && !drawn) {
    divider(sending[0].at);
    drawn = sending.length;
    rows.push(
      <div key="sending" className="kc-msg mine">
        <PhotoRow pics={sending.map(waiting)} onOpen={photos.open} onRetry={out.retry} />
        <PhotoNote items={sending} onDrop={out.drop} />
      </div>
    );
  }
  for (const [n, p] of pending.entries()) {
    if (n < drawn) continue;
    divider(p.at);
    rows.push(<PendingMsg key={p.key} item={p} next={pending[n + 1]} onRetry={out.retry} onDrop={out.drop} onEdit={setText} />);
  }
  if (open && peerTyping) rows.push(<TypingDots key="typing" name={me === "shop" ? peerName : t("ร้าน")} />);

  const canExtra = !!shopId && !!order && EXTRA_OK.includes(order.status);
  const isCustomer = me === "customer";

  return (
    <section className={`kc${fill ? " fill" : ""}`} aria-label={t("แชทกับ {name}", { name: peerName })}>
      {/* มีการ์ดออเดอร์ในห้องแล้ว ไม่ต้องมีแถบซ้ำด้านบน */}
      {order && !bare && !order.placed_at && (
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
      {/* การ์ดออเดอร์บอกยอดใหม่แล้ว */}
      {isCustomer && order && !order.placed_at && order.new_total !== order.total && (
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
          <input ref={photoRef} type="file" accept="image/*" multiple hidden onChange={(e) => photos.pick(e.currentTarget)} />
          <input ref={cameraRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => shoot(e.currentTarget)} />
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
      {photos.layer}
    </section>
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
