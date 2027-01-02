/** ข้อมูลและการส่งของห้องแชทออเดอร์ ไม่มีหน้าตา · หน้าจออยู่ใน ChatPanel.tsx */
import { useCallback, useEffect, useRef, useState } from "react";
import { stickerText, type StickerCode } from "../../../shared/stickers.ts";
import { quoteOf } from "@/components/useMessageActions.tsx";
import type { ChatResp, Msg } from "@/components/chat/types.ts";
import type { RoomCtx } from "@/components/OrderRoomCards.tsx";
import { api } from "@/lib/api.ts";
import { useLiveRoom, type ChatMsg } from "@/lib/chat-socket.ts";
import { haptic } from "@/lib/haptics.ts";
import { t } from "@/lib/i18n.ts";
import { useDraft, useOutbox } from "@/lib/outbox.ts";
import { fetchRecent, last } from "@/lib/recent.ts";

type Info = Omit<ChatResp, "messages">;
type Options = {
  orderId: string;
  /** คนส่งเปิดอยู่ (ใช้จนกว่าจะโหลดครั้งแรกเสร็จ) */
  rider: boolean;
  onSeen?: () => void;
  /** ส่งข้อมูลที่โหลดได้ให้หน้าที่ครอบ (หัวห้องใช้ชื่อร้าน สถานะบล็อก) */
  onData?: (r: ChatResp) => void;
};
export type OrderRoom = ReturnType<typeof useOrderRoom>;

const TYPING_EVERY_MS = 3000;

function useOnline(onBack: () => void) {
  const [online, setOnline] = useState(() => navigator.onLine);
  useEffect(() => {
    const on = () => {
      setOnline(true);
      onBack();
    };
    const off = () => setOnline(false);
    addEventListener("online", on);
    addEventListener("offline", off);
    return () => {
      removeEventListener("online", on);
      removeEventListener("offline", off);
    };
  }, [onBack]);
  return online;
}

export function useOrderRoom({ orderId, rider, onSeen, onData }: Options) {
  const path = `/orders/${orderId}/messages`;
  // เปิดห้องเดิมซ้ำ: เห็นข้อความเดิมทันที แล้วของใหม่มาแทน (สถานะและปุ่มโหลดใหม่ทุกครั้งที่เปิด)
  const [seed] = useState(() => last<ChatResp>(path));
  const [msgs, setMsgs] = useState<Msg[] | null>(seed?.messages ?? null);
  // null จนกว่าโหลดครั้งแรกเสร็จ (เว็บร้านไม่เห็นปุ่มของลูกค้าแม้ชั่วขณะ)
  const [info, setInfo] = useState<Info | null>(seed ? { ...seed, peer_typing: false } : null);
  const [text, setText] = useDraft(path);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const typingSent = useRef(0);
  const onDataRef = useRef(onData);
  onDataRef.current = onData;
  const me = info?.me ?? null;
  const open = info?.open ?? true;

  /** ข้อความที่ใส่ลงแชทเองก่อนโหลด: เราเพิ่งส่ง หรือมากับสัญญาณ (คำขอโหลดที่ออกไปก่อนอาจยังไม่มี) */
  const sentIds = useRef(new Set<string>());
  /** ข้อความที่มีอยู่ตอนเปิดแชทไม่ต้องเด้ง เฉพาะข้อความใหม่ที่ขยายจากมุม 180ms */
  const seenIds = useRef<Set<string> | null>(null);
  if (msgs && !seenIds.current) seenIds.current = new Set(msgs.map((m) => String(m.id)));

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
      setInfo(r);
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

  /** ใส่ข้อความลงห้องทันที (มีอยู่แล้ว = ไม่ทำอะไร) · to = รหัสข้อความที่ตอบ (ไม่อยู่ในจอ = รอโหลด) */
  const put = useCallback((m: Msg, to?: string) => {
    sentIds.current.add(m.id);
    setMsgs((l) => {
      if (l?.some((x) => x.id === m.id)) return l;
      const old = to ? l?.find((x) => x.id === to) : undefined;
      return [...(l ?? []), old ? { ...m, reply: quoteOf(old) } : m];
    });
  }, []);
  // ข้อความตัวอักษรมากับสัญญาณ: ขึ้นจอเลย แล้วโหลดตาม (ชื่อคนตอบ อ่านแล้ว การ์ด)
  const onMsg = useCallback(
    (m: ChatMsg) => {
      if (!me) return;
      const mine = m.from === me;
      const by = m.courier && !mine ? { role: "courier" as const, name: null, me: false } : null;
      put({ id: m.id, body: m.body, created_at: m.created_at, mine, kind: m.sticker ? "sticker" : "text", sticker: m.sticker, by }, m.reply_to);
    },
    [me, put]
  );
  const live = useLiveRoom(`/orders/${encodeURIComponent(orderId)}/ws`, load, open, onMsg);
  const out = useOutbox(path, (m) => {
    haptic("success");
    seenIds.current?.add(String(m.id));
    put(
      { id: m.id, body: m.body, created_at: m.created_at, mine: true, kind: m.photo ? "image" : m.sticker ? "sticker" : "text", sticker: m.sticker },
      m.reply_to
    );
    live.sent();
    load(); // รูป ข้อความตอบอัตโนมัติ และ "อ่านแล้ว" มาตามหลัง
  });
  /** เน็ตกลับมา: ข้อความรอส่งไปต่อเอง (lib/outbox.ts) */
  const online = useOnline(
    useCallback(() => {
      setError(null);
      load();
    }, [load])
  );

  /** ส่งรูปและข้อความเข้าคิว รูปไปก่อน (ย่อเป็น WebP ในเครื่องก่อนส่ง) · replyTo = รหัสข้อความที่ตอบ */
  function say(body: string, files: File[] = [], replyTo?: string) {
    setError(null);
    for (const f of files) out.sendPhoto(f);
    if (body) out.send(body, replyTo ? { reply_to: replyTo } : undefined);
  }

  function sendSticker(code: StickerCode, replyTo?: string) {
    setError(null);
    out.send(stickerText(code), { kind: "sticker", sticker: code, ...(replyTo ? { reply_to: replyTo } : {}) });
  }

  /** หยิบข้อความที่พิมพ์อยู่ไปส่ง แล้วล้างช่องพิมพ์ */
  function takeDraft() {
    const body = text.trim();
    if (body) {
      setText("");
      typingSent.current = 0;
    }
    return body;
  }

  /** พิมพ์ในช่องข้อความ · บอกอีกฝั่งว่ากำลังพิมพ์ (ไม่เกินทุก 3 วินาที) */
  function type(value: string) {
    setText(value);
    if (live.connected) return live.typing(value);
    if (!value.trim() || Date.now() - typingSent.current < TYPING_EVERY_MS) return;
    typingSent.current = Date.now();
    api(`/orders/${orderId}/typing`, { method: "POST", json: {} }).catch(() => {});
  }

  /**
   * ส่งคำสั่งของห้อง (การ์ด คำตอบ คำขอ) ไปที่ /orders/:id/<to> แล้วโหลดห้องใหม่
   * สำเร็จสั่นเบา ๆ แล้วเรียก done ก่อนโหลด · ไม่สำเร็จขึ้นข้อความใต้ห้อง
   */
  async function post(to: string, json: unknown, done?: () => void) {
    setBusy(true);
    setError(null);
    try {
      await api(`/orders/${orderId}/${to}`, { method: "POST", json });
      haptic("success");
      done?.();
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

  /** ลูกค้าตอบข้อเสนอเปลี่ยนเมนู · ไม่สำเร็จ (ร้านเปลี่ยนไปแล้ว) ก็โหลดการ์ดล่าสุด */
  const answerSwap = async (id: string, accept: boolean) => {
    if (!(await post(`swaps/${id}/answer`, { accept }))) load();
  };

  const courier = info ? !!info.courier : rider;
  const order = info?.order ?? null;
  const ctx: RoomCtx = {
    me,
    shopName: info?.shop?.name ?? "",
    courier,
    orderId,
    order,
    open,
    busy,
    reload: load,
    fail: setError,
    act: (to, json) => void post(`extras/${to}`, json),
  };

  return {
    me,
    courier,
    order,
    open,
    msgs,
    events: info?.events ?? [],
    extras: info?.extras ?? [],
    closesNote: info?.closes_note ?? null,
    deletesAt: info?.deletes_at ?? null,
    peerSeen: info?.peer_seen_at ?? 0,
    peerTyping: live.peerTyping || (!!info?.peer_typing && !live.connected),
    ownQuick: info?.quick ?? null,
    quickNow: info?.quick_now ?? [],
    canCharge: !!info?.can_charge,
    shop: info?.shop ?? null,
    /** ถึงเซิร์ฟเวอร์แล้วแต่คำตอบยังไม่กลับมา: เห็นข้อความเดียว ไม่ซ้อนกัน */
    pending: out.items.filter((p) => !msgs?.some((m) => m.id === p.id)),
    retry: out.retry,
    drop: out.drop,
    isNew: (id: string) => !seenIds.current?.has(String(id)),
    text,
    setText,
    type,
    say,
    sendSticker,
    takeDraft,
    post,
    answerSwap,
    load,
    busy,
    error,
    setError,
    online,
    ctx,
  };
}
