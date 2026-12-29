/** เช็กเครื่องก่อนเปิดร้าน: เสียง แจ้งเตือน เน็ต จอไม่ดับ · ผ่านหมดเปิดร้านได้เลยไม่ต้องเห็นหน้านี้ (pages/ReadyPage.tsx) */
import { useEffect } from "react";
import { pushState } from "@/lib/push.ts";
import { soundReady } from "@/lib/sound.ts";
import { problemsOf, type Problem, type Ready } from "./ready-rules.ts";

export { problemsOf };
export type { Problem, Ready };

const NET_WAIT = 5000;

async function ping(): Promise<number | null> {
  const from = performance.now();
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), NET_WAIT);
  try {
    const r = await fetch("/api/me", { credentials: "same-origin", cache: "no-store", signal: stop.signal });
    return r.ok ? Math.round(performance.now() - from) : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function checkReady(): Promise<Ready> {
  const [push, net] = await Promise.all([pushState().catch(() => "unsupported" as const), ping()]);
  return { sound: soundReady(), push, net, screen: "wakeLock" in navigator };
}

/* เปิดร้านทั้งที่ยังมีเรื่องเหลือ = รับทราบแล้ว ครั้งหน้าไม่ขึ้นเรื่องเดิมซ้ำในเครื่องนี้ (เรื่องใหม่ยังขึ้น · เน็ตหลุดขึ้นทุกครั้ง) */
const KEY = "ktn_ready_known";
export function acceptProblems(list: Problem[]) {
  try {
    localStorage.setItem(KEY, list.filter((p) => p !== "net").join(" "));
  } catch {
    // เก็บไม่ได้: ครั้งหน้าถามใหม่
  }
}
export function newProblems(list: Problem[]): Problem[] {
  let known: string[] = [];
  try {
    known = (localStorage.getItem(KEY) ?? "").split(" ");
  } catch {
    // อ่านไม่ได้: ถือว่ายังไม่เคยเห็น
  }
  return list.filter((p) => !known.includes(p));
}

/** จอไม่ดับเองระหว่างเปิดร้าน · สลับแอปแล้วเบราว์เซอร์ปล่อยเอง กลับมาแล้วขอใหม่ */
export function useAwake(on: boolean) {
  useEffect(() => {
    if (!on || !("wakeLock" in navigator)) return;
    let live = true;
    let lock: WakeLockSentinel | null = null;
    const hold = () => {
      if (document.visibilityState !== "visible" || (lock && !lock.released)) return;
      navigator.wakeLock.request("screen").then(
        (l) => (live ? (lock = l) : void l.release()),
        () => {}
      );
    };
    hold();
    document.addEventListener("visibilitychange", hold);
    return () => {
      live = false;
      document.removeEventListener("visibilitychange", hold);
      lock?.release().catch(() => {});
    };
  }, [on]);
}
