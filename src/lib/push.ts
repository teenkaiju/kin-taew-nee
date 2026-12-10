/** ลงทะเบียน service worker + เปิด/ปิดแจ้งเตือน Push */
import { api } from "@/lib/api.ts";

export function registerServiceWorker() {
  if (!("serviceWorker" in navigator) || import.meta.env.DEV) return;
  window.addEventListener("load", () => navigator.serviceWorker.register("/sw.js").catch(() => {}));
}

export type PushState = "unsupported" | "needs-install" | "off" | "on" | "blocked" | "unavailable";

const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent);
const standalone = () => matchMedia("(display-mode: standalone)").matches || (navigator as any).standalone === true;

function b64ToBytes(b64: string): Uint8Array<ArrayBuffer> {
  const pad = "=".repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

export async function pushState(): Promise<PushState> {
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
    // iPhone รองรับเฉพาะตอนเพิ่มแอปลงหน้าจอโฮมแล้ว
    return isIos() && !standalone() ? "needs-install" : "unsupported";
  }
  if (Notification.permission === "denied") return "blocked";
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  return sub && Notification.permission === "granted" ? "on" : "off";
}

/** ขออนุญาตแล้วสมัครรับ push (ต้องเรียกจากการกดปุ่มของผู้ใช้) */
export async function enablePush(): Promise<PushState> {
  const { key } = await api<{ key: string | null }>("/push/key");
  if (!key) return "unavailable";
  const perm = await Notification.requestPermission();
  if (perm !== "granted") return perm === "denied" ? "blocked" : "off";
  const reg = (await navigator.serviceWorker.getRegistration()) ?? (await navigator.serviceWorker.register("/sw.js"));
  await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(key) });
  await api("/push/subscribe", { method: "POST", json: { endpoint: sub.endpoint } });
  return "on";
}

export async function disablePush(): Promise<PushState> {
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  if (sub) {
    await api("/push/unsubscribe", { method: "POST", json: { endpoint: sub.endpoint } }).catch(() => {});
    await sub.unsubscribe();
  }
  return "off";
}

/** เสียงแจ้งเตือนในแอป (ร้าน) — เบราว์เซอร์ยอมให้เล่นหลังผู้ใช้แตะหน้าจอครั้งแรก */
let audio: AudioContext | null = null;
export function unlockSound() {
  try {
    audio ??= new AudioContext();
    if (audio.state === "suspended") audio.resume();
  } catch {}
}
export const soundReady = () => audio?.state === "running";

export function chime(times = 2) {
  try {
    audio ??= new AudioContext();
    const ctx = audio;
    const start = ctx.currentTime + 0.02;
    for (let r = 0; r < times; r++) {
      [988, 1319].forEach((f, i) => {
        const t0 = start + r * 0.7 + i * 0.16;
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = "sine";
        o.frequency.value = f;
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(0.5, t0 + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.4);
        o.connect(g).connect(ctx.destination);
        o.start(t0);
        o.stop(t0 + 0.42);
      });
    }
  } catch {}
}
