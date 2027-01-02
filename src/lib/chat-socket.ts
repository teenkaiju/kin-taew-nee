import { useCallback, useEffect, useRef, useState } from "react";
import { usePolling } from "./polling.ts";

/** ข้อความตัวอักษรที่มากับสัญญาณ: ใส่ลงห้องได้เลย ไม่ต้องรอโหลด (รูปแบบเดียวกับ worker/lib/chat-signal.ts) */
export type ChatMsg = {
  id: string;
  body: string;
  created_at: number;
  from: "customer" | "shop" | "team";
  courier?: boolean;
  reply_to?: string;
  sticker?: string;
};
/** สัญญาณจากห้องแชท (โปรโตคอล: docs/CHAT-REALTIME.md) */
export type ChatSignal = { t: "hello" } | { t: "changed"; msg?: ChatMsg } | { t: "seen"; role: string } | { t: "typing"; role: string };

/** ต่อไม่ติดเลยหลายครั้งติด (ห้องปิด ไม่มีสิทธิ์ หรือเครือข่ายกันสายสด) → เหลือลองทุก 1 นาที ระหว่างนี้หน้าแชทดึงข้อความเองตามปกติ */
const SLOW_AFTER = 6;
const SLOW_MS = 60_000;
/** ถามว่าสายยังอยู่ไหมทุก 15 วินาที · ไม่ตอบใน 5 วินาที = สายตายแล้ว ต่อใหม่ทันที */
const PING_MS = 15_000;
const PONG_MS = 5_000;

/**
 * ต่อสายแชทเรียลไทม์ (WebSocket ไปห้องแชทบน Cloudflare) · path = ที่อยู่ของสายใต้ /api เช่น /orders/{id}/ws
 * - ข้อความตัวอักษรมากับสัญญาณ ขึ้นจอทันที แล้วหน้าแชทโหลดตามให้ตรงกับเซิร์ฟเวอร์ (รูปและการ์ดรอโหลด)
 * - ซ่อนแท็บ = ปิดสาย (ไม่กินโควตา) · กลับมา = ต่อใหม่ · หลุด = ต่อใหม่ช้าลงเรื่อย ๆ 1→30 วินาที (สุ่มเล็กน้อย ไม่ให้ทุกเครื่องต่อพร้อมกัน)
 * - สายที่ดูเหมือนต่ออยู่แต่เงียบ (เปลี่ยน Wi-Fi เข้าลิฟต์ พักเครื่อง) จับได้จาก ping ที่ไม่มีคำตอบ และทันทีที่คนแตะจอหรือเครือข่ายเปลี่ยน
 */
export function useChatSocket(path: string, enabled: boolean, onSignal: (ev: ChatSignal) => void) {
  const [connected, setConnected] = useState(false);
  const wsRef = useRef<WebSocket | null>(null);
  const checkRef = useRef<(quietMs?: number) => void>(() => {});
  const cb = useRef(onSignal);
  cb.current = onSignal;

  useEffect(() => {
    if (!enabled || typeof WebSocket === "undefined") return;
    let stopped = false;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let ping: ReturnType<typeof setInterval> | undefined;
    let pong: ReturnType<typeof setTimeout> | undefined;
    let wait = 1000;
    let fails = 0;
    /** ได้ยินจากห้องล่าสุดเมื่อไร */
    let heard = 0;
    const url = `${location.origin.replace(/^http/, "ws")}/api${path}`;

    const close = () => {
      clearInterval(ping);
      clearTimeout(pong);
      clearTimeout(retry);
      pong = undefined;
      const ws = wsRef.current;
      wsRef.current = null;
      if (ws) {
        ws.onclose = ws.onerror = ws.onmessage = ws.onopen = null;
        try {
          ws.close(1000);
        } catch {
          /* ปิดไปแล้ว */
        }
      }
      setConnected(false);
    };
    const again = () => {
      close();
      if (!stopped) connect();
    };
    /** สายยังอยู่จริงไหม · quietMs = เพิ่งได้ยินภายในเวลานี้ถือว่าอยู่ */
    const check = (quietMs = 0) => {
      const ws = wsRef.current;
      if (!ws || ws.readyState !== WebSocket.OPEN || pong || Date.now() - heard < quietMs) return;
      ws.send("ping");
      pong = setTimeout(again, PONG_MS);
    };
    checkRef.current = check;
    const connect = () => {
      clearTimeout(retry);
      if (stopped || wsRef.current || document.visibilityState !== "visible" || !navigator.onLine) return;
      const ws = new WebSocket(url);
      wsRef.current = ws;
      let opened = false;
      // ต่อค้างไม่ติดไม่หลุด: ไม่รอเกิน 10 วินาที
      pong = setTimeout(() => ws.close(), 10_000);
      ws.onopen = () => {
        clearTimeout(pong);
        pong = undefined;
        opened = true;
        fails = 0;
        wait = 1000;
        heard = Date.now();
        setConnected(true);
        // ห้องตอบ "pong" เองโดยไม่ปลุก (ไม่เสียโควตา)
        ping = setInterval(check, PING_MS);
      };
      ws.onmessage = (e) => {
        heard = Date.now();
        clearTimeout(pong);
        pong = undefined;
        if (typeof e.data !== "string" || e.data === "pong") return;
        try {
          cb.current(JSON.parse(e.data) as ChatSignal);
        } catch {
          /* ไม่ใช่ JSON */
        }
      };
      ws.onclose = () => {
        clearInterval(ping);
        clearTimeout(pong);
        pong = undefined;
        wsRef.current = null;
        setConnected(false);
        if (!opened) fails++;
        if (stopped) return;
        retry = setTimeout(connect, fails >= SLOW_AFTER ? SLOW_MS : wait * (0.7 + Math.random() * 0.6));
        wait = Math.min(wait * 2, 30_000);
      };
    };
    /** กลับมาดู เน็ตกลับมา หรือเปลี่ยนเครือข่าย: ต่อใหม่หรือเช็กสายทันที ไม่รอรอบ */
    const wake = () => {
      wait = 1000;
      fails = 0;
      if (wsRef.current) check(1000);
      else connect();
    };
    const onVisible = () => (document.visibilityState === "visible" ? wake() : close());
    const onTouch = () => check(PING_MS / 2);
    const network = (navigator as { connection?: EventTarget }).connection;
    connect();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", wake);
    window.addEventListener("pointerdown", onTouch, { passive: true });
    network?.addEventListener?.("change", wake);
    return () => {
      stopped = true;
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", wake);
      window.removeEventListener("pointerdown", onTouch);
      network?.removeEventListener?.("change", wake);
      close();
    };
  }, [path, enabled]);

  /** ส่งให้อีกฝั่ง (ตอนนี้มีแค่ typing) · สายยังไม่ต่อ = คืน false ให้ใช้ทางเดิม */
  const send = (ev: { t: "typing" }) => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return false;
    ws.send(JSON.stringify(ev));
    return true;
  };
  /** เช็กสายทันที (เพิ่งกดส่งข้อความ: คำตอบของอีกฝั่งต้องมาถึง) */
  const check = useCallback(() => checkRef.current(2000), []);
  return { connected, send, check };
}

/**
 * ห้องแชทที่โหลดใหม่ทันทีเมื่อมีของใหม่: สายสด + การดึงสำรอง (ต่อสายอยู่ 20–30 วินาที · ไม่มีสาย 3–8 วินาที)
 * หลายสัญญาณติดกัน = โหลดรอบเดียวหลังรอบที่กำลังโหลด · onMsg = ข้อความที่มากับสัญญาณ ใส่ลงห้องได้ทันที
 */
export function useLiveRoom(path: string, load: () => Promise<unknown>, enabled = true, onMsg?: (m: ChatMsg) => void) {
  const running = useRef(false);
  const again = useRef(false);
  const [peerTyping, setPeerTyping] = useState(false);
  /** ข้อความที่ยังไม่อยู่ในคำตอบที่โหลดล่าสุด: มากับสัญญาณ หรือเราเพิ่งส่ง (ห้องที่ไม่ได้ใช้ onMsg) */
  const [fresh, setFresh] = useState<ChatMsg[]>([]);
  const add = useCallback((m: ChatMsg) => setFresh((l) => (l.some((x) => x.id === m.id) ? l : [...l, m])), []);
  /** โหลดมาครบแล้ว: เอาออกจากรายการชั่วคราว */
  const settle = useCallback((has: (id: string) => boolean) => setFresh((l) => (l.some((m) => has(m.id)) ? l.filter((m) => !has(m.id)) : l)), []);
  const typingTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const typingSent = useRef(0);
  const fn = useRef(load);
  fn.current = load;
  const soon = useCallback(async () => {
    if (running.current) {
      again.current = true;
      return;
    }
    running.current = true;
    try {
      do {
        again.current = false;
        await fn.current();
      } while (again.current);
    } finally {
      running.current = false;
    }
  }, []);
  const live = useChatSocket(path, enabled, (ev) => {
    clearTimeout(typingTimer.current);
    setPeerTyping(ev.t === "typing");
    // ส่งไปแล้ว เริ่มพิมพ์ข้อความใหม่ = บอกอีกฝั่งได้ทันที
    if (ev.t === "changed") {
      typingSent.current = 0;
      if (ev.msg) (onMsg ?? add)(ev.msg);
    }
    // หยุดพิมพ์แล้วไม่มีสัญญาณบอก: หายเองใน 6 วินาที
    if (ev.t === "typing") typingTimer.current = setTimeout(() => setPeerTyping(false), 6000);
    else soon();
  });
  useEffect(() => () => clearTimeout(typingTimer.current), []);
  /** บอกอีกฝั่งว่ากำลังพิมพ์ (ไม่เกินทุก 3 วินาที) */
  const typing = (value: string) => {
    if (!value.trim() || Date.now() - typingSent.current < 3000) return;
    if (live.send({ t: "typing" })) typingSent.current = Date.now();
  };
  // ต่อสายสดอยู่ ข้อความใหม่เด้งมาเอง: ถามซ้ำแค่กันพลาด
  usePolling(soon, live.connected ? 60_000 : 3_000, enabled, live.connected ? 120_000 : 8_000);
  /** เพิ่งส่งข้อความ: เริ่มนับ "กำลังพิมพ์" ใหม่ และเช็กว่าสายยังอยู่ */
  const sent = () => {
    typingSent.current = 0;
    live.check();
  };
  return { connected: live.connected, peerTyping, typing, sent, fresh, add, settle };
}
export type LiveRoom = ReturnType<typeof useLiveRoom>;
