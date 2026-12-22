/**
 * เสียงในแอป (ไฟล์เดียวกับแอป iOS และ Android อยู่ใน public/sounds/)
 * เบราว์เซอร์ยอมให้เล่นหลังผู้ใช้แตะหน้าจอครั้งแรก → unlockSound() · โหลดไฟล์เมื่อจะใช้ แล้วเก็บไว้ในหน่วยความจำ
 */
const SHOP = ["shop-new-order", "shop-waiting", "shop-done", "shop-chat", "error"] as const;
type ShopSound = (typeof SHOP)[number];
export type SoundName = ShopSound | "ready" | "paid" | "shake" | "chat";

let ctx: AudioContext | null = null;
let playing: { name: SoundName; node: AudioBufferSourceNode } | null = null;
let last = { name: "", at: 0 };
const buffers = new Map<SoundName, Promise<AudioBuffer>>();

function buffer(c: AudioContext, name: SoundName) {
  let b = buffers.get(name);
  if (!b) {
    b = fetch(`/sounds/${name}.wav`)
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
      .then((d) => c.decodeAudioData(d));
    // โหลดไม่ได้ (เน็ตหลุด): ลืมไว้ ครั้งหน้าลองใหม่
    b.catch(() => buffers.delete(name));
    buffers.set(name, b);
  }
  return b;
}

/** เรียกจากการแตะของผู้ใช้ · preload = เสียงที่จะใช้แน่ ๆ */
export function unlockSound(preload: readonly SoundName[] = []) {
  try {
    ctx ??= new AudioContext();
    if (ctx.state === "suspended") void ctx.resume();
    for (const n of preload) buffer(ctx, n).catch(() => {});
  } catch {
    // เครื่องไม่รองรับ: เงียบไปเฉย ๆ
  }
}
export const unlockShopSound = () => unlockSound(SHOP);
export const soundReady = () => ctx?.state === "running";

const isAlert = (n: SoundName) => n === "shop-new-order" || n === "shop-waiting";

/** เล่นเสียง · เสียงใหม่แทนเสียงเก่า ยกเว้นแชทไม่ตัดเสียงออเดอร์ใหม่ · เสียงเดิมซ้ำใน 2 วินาที = ครั้งเดียว */
export function playSound(name: SoundName) {
  const c = ctx;
  if (!c || c.state !== "running") return;
  const now = Date.now();
  if (last.name === name && now - last.at < 2000) return;
  if (name === "shop-chat" && playing && isAlert(playing.name)) return;
  last = { name, at: now };
  buffer(c, name)
    .then((b) => {
      // โหลดช้าเกินไป: ไม่ดังย้อนหลัง
      if (Date.now() - now > 4000) return;
      playing?.node.stop();
      const node = c.createBufferSource();
      node.buffer = b;
      node.connect(c.destination);
      const me = { name, node };
      node.onended = () => {
        if (playing === me) playing = null;
      };
      playing = me;
      node.start();
    })
    .catch(() => {});
}

// ---- แอปลูกค้า: เปิด/ปิดได้ที่ บัญชี › ตั้งค่า (จำในเครื่องนี้) ----
const KEY = "ktn-sound";
export function soundEnabled() {
  try {
    return localStorage.getItem(KEY) !== "off";
  } catch {
    return true;
  }
}
export function setSoundEnabled(on: boolean) {
  try {
    localStorage.setItem(KEY, on ? "on" : "off");
  } catch {
    // เก็บไม่ได้: ใช้ค่าเริ่มต้น
  }
}
/** เสียงฝั่งลูกค้า (ไม่ดังถ้าปิดไว้) */
export const customerSound = (name: "ready" | "paid" | "shake" | "chat" | "error") => {
  if (soundEnabled()) playSound(name);
};
/** ปลดล็อกเสียงเมื่อแตะหน้าจอ (กลับมาจากแอปอื่นแล้วเบราว์เซอร์พักเสียงไว้ก็ปลดใหม่) */
export function installSoundUnlock() {
  document.addEventListener("pointerup", () => !soundReady() && soundEnabled() && unlockSound(), { capture: true, passive: true });
}
