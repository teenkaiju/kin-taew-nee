import { useCallback, useEffect, useRef, useState } from "react";
import { usePolling } from "./polling.ts";

/** สัญญาณจากห้องแชท (โปรโตคอล: docs/CHAT-REALTIME.md) */
export type ChatSignal = { t: "hello" } | { t: "changed" } | { t: "seen"; role: string } | { t: "typing"; role: string };

/** ห้องตอบว่าไม่ต้องต่ออีก (ออเดอร์ปิด/ไม่มีสิทธิ์/ยังไม่เปิดระบบ) → ใช้การดึงแบบเดิมอย่างเดียว */
const GIVE_UP_AFTER = 6;

/**
 * ต่อสายแชทเรียลไทม์ (WebSocket ไปห้องแชทบน Cloudflare) · path = ที่อยู่ของสายใต้ /api เช่น /orders/{id}/ws
 * - ข้อความไม่วิ่งในสาย สายแค่บอก "มีของใหม่" แล้วหน้าแชทไปโหลดเอง (ข้อความอยู่ที่เดิม)
 * - ซ่อนแท็บ = ปิดสาย (ไม่กินโควตา) · กลับมา = ต่อใหม่ · หลุด = ต่อใหม่ช้าลงเรื่อย ๆ 1→30 วินาที
 * - ต่อไม่ได้หลายครั้งติด = เลิกต่อ หน้าแชทยังดึงแบบเดิมได้ปกติ
 */
export function useChatSocket(path: string, enabled: boolean, onSignal: (ev: ChatSignal) => void) {
  const [connected, setConnected] = useState(false);
  const wsRef = useRef<WebSocket | null>(null);
  const cb = useRef(onSignal);
  cb.current = onSignal;

  useEffect(() => {
    if (!enabled || typeof WebSocket === "undefined") return;
    let stopped = false;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let ping: ReturnType<typeof setInterval> | undefined;
    let wait = 1000;
    let fails = 0;
    const url = `${location.origin.replace(/^http/, "ws")}/api${path}`;

    const close = () => {
      clearInterval(ping);
      clearTimeout(retry);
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
    const connect = () => {
      if (stopped || wsRef.current || document.visibilityState !== "visible" || !navigator.onLine) return;
      if (fails >= GIVE_UP_AFTER) return;
      const ws = new WebSocket(url);
      wsRef.current = ws;
      let opened = false;
      ws.onopen = () => {
        opened = true;
        fails = 0;
        wait = 1000;
        setConnected(true);
        // กันสายเงียบจนเครือข่ายตัด · ห้องตอบ "pong" เอง
        ping = setInterval(() => ws.readyState === WebSocket.OPEN && ws.send("ping"), 30_000);
      };
      ws.onmessage = (e) => {
        if (typeof e.data !== "string" || e.data === "pong") return;
        try {
          cb.current(JSON.parse(e.data) as ChatSignal);
        } catch {
          /* ไม่ใช่ JSON */
        }
      };
      ws.onclose = () => {
        clearInterval(ping);
        wsRef.current = null;
        setConnected(false);
        if (!opened) fails++;
        if (stopped) return;
        retry = setTimeout(connect, wait);
        wait = Math.min(wait * 2, 30_000);
      };
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") {
        wait = 1000;
        connect();
      } else close();
    };
    const onOnline = () => {
      wait = 1000;
      connect();
    };
    connect();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", onOnline);
    return () => {
      stopped = true;
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", onOnline);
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
  return { connected, send };
}

/**
 * ห้องแชทที่โหลดใหม่ทันทีเมื่อมีของใหม่: สายสด + การดึงสำรอง (ต่อสายอยู่ 20–30 วินาที · ไม่มีสาย 3–8 วินาที)
 * หลายสัญญาณติดกัน = โหลดรอบเดียวหลังรอบที่กำลังโหลด
 */
export function useLiveRoom(path: string, load: () => Promise<unknown>, enabled = true) {
  const running = useRef(false);
  const again = useRef(false);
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
    if (ev.t !== "typing") soon();
  });
  usePolling(soon, live.connected ? 20_000 : 3_000, enabled, live.connected ? 30_000 : 8_000);
  return live.connected;
}
