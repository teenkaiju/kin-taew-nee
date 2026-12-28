/**
 * กล่องรอส่งของห้องแชท ใช้ร่วมกันทุกห้อง (ลูกค้า ร้าน คนส่ง แอดมิน) · ส่งแล้วไม่หาย ไม่ซ้ำ ไม่สลับลำดับ
 * - ส่งทีละข้อความตามลำดับที่กด · ข้อความหน้ายังไม่ถึง ข้อความหลังรอก่อน
 * - เน็ตหลุดหรือเซิร์ฟเวอร์สะดุด = ลองใหม่เอง (1, 2, 4 … 30 วินาที และทันทีที่เน็ตกลับมา) นานสุด 10 นาที แล้วค่อยให้แตะส่งใหม่
 * - ทุกครั้งที่ลองใหม่ใช้รหัสเดิม (X-Send-Id) เซิร์ฟเวอร์จึงไม่บันทึกซ้ำแม้คำตอบรอบก่อนหายกลางทาง (worker/lib/send-once.ts)
 * - ออกจากห้องหรือปิดเว็บก็ยังส่งต่อ: ข้อความเก็บในเครื่องจนส่งถึง (รูปเก็บเฉพาะระหว่างเปิดเว็บอยู่)
 * - ร่างที่พิมพ์ค้างไว้เก็บแยกตามห้อง 24 ชม. · ออกจากระบบหรือเปลี่ยนบัญชี = ลบทั้งหมด (bindChat)
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { api, ApiError, upload } from "@/lib/api.ts";
import { compressChatPhoto } from "@/lib/image.ts";
import { t } from "@/lib/i18n.ts";

export type OutItem = {
  key: string;
  body: string;
  /** วินาที */
  at: number;
  state: "sending" | "queued" | "failed";
  tries: number;
  /** ส่งไปกับข้อความ (เช่น หัวข้อเคส) */
  json?: Record<string, unknown>;
  file?: File;
  preview?: string;
  /** เซิร์ฟเวอร์ไม่รับ: บอกเหตุผล */
  error?: string;
};
export type SentMsg = { id: string; created_at: number; body: string; photo: boolean };

const STORE = "ktn_outbox";
const DRAFTS = "ktn_drafts";
const OWNER = "ktn_chat_owner";
/** พ้นนี้แล้วไม่ส่งเอง: ข้อความเก่าไปแล้วอาจไม่ตรงกับตอนนี้ ให้คนกดส่งเอง */
const GIVE_UP_MS = 10 * 60_000;
const DRAFT_MS = 24 * 3600_000;
const TEXT_TIMEOUT = 15_000;
const PHOTO_TIMEOUT = 60_000;

type Room = { items: OutItem[]; running: boolean; timer?: ReturnType<typeof setTimeout> };
const rooms = new Map<string, Room>();
const watchers = new Map<string, Set<(sent?: SentMsg) => void>>();

const read = <T>(key: string, empty: T): T => {
  try {
    return (JSON.parse(localStorage.getItem(key) ?? "null") as T) ?? empty;
  } catch {
    return empty;
  }
};
const write = (key: string, value: Record<string, unknown>) => {
  try {
    if (Object.keys(value).length) localStorage.setItem(key, JSON.stringify(value));
    else localStorage.removeItem(key);
  } catch {
    /* เครื่องไม่ให้เก็บ: ยังส่งได้ระหว่างเปิดเว็บ */
  }
};

/** เก็บเฉพาะข้อความตัวอักษร · เขียนทับเฉพาะห้องที่แท็บนี้ถืออยู่ */
function save() {
  const all = read<Record<string, OutItem[]>>(STORE, {});
  for (const [path, r] of rooms) {
    const keep = r.items.filter((x) => !x.file).map(({ key, body, at, state, tries, json, error }) => ({ key, body, at, state, tries, json, error }));
    if (keep.length) all[path] = keep;
    else delete all[path];
  }
  write(STORE, all);
}

function roomOf(path: string): Room {
  let r = rooms.get(path);
  if (!r) {
    const old = Date.now() - GIVE_UP_MS;
    const items = (read<Record<string, OutItem[]>>(STORE, {})[path] ?? []).map(
      (x): OutItem => ({ ...x, state: x.state === "failed" || x.at * 1000 < old ? "failed" : "queued" })
    );
    rooms.set(path, (r = { items, running: false }));
  }
  return r;
}

const tell = (path: string, sent?: SentMsg) => watchers.get(path)?.forEach((f) => f(sent));
function patch(path: string, key: string, change: Partial<OutItem>) {
  const r = roomOf(path);
  r.items = r.items.map((x) => (x.key === key ? { ...x, ...change } : x));
  save();
  tell(path);
}
function take(path: string, key: string, sent?: SentMsg) {
  const r = roomOf(path);
  const it = r.items.find((x) => x.key === key);
  r.items = r.items.filter((x) => x.key !== key);
  save();
  tell(path, sent);
  // ให้รูปจริงขึ้นแทนก่อนค่อยคืนหน่วยความจำ
  if (it?.preview) setTimeout(() => URL.revokeObjectURL(it.preview!), 10_000);
}

async function post(path: string, it: OutItem): Promise<{ id: string; created_at: number }> {
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), it.file ? PHOTO_TIMEOUT : TEXT_TIMEOUT);
  const headers = { "X-Send-Id": it.key, "X-Send-Try": String(it.tries) };
  try {
    if (it.file) return await upload(photoPath(path), await compressChatPhoto(it.file), null, { headers, signal: ac.signal });
    return await api(path, { method: "POST", json: { body: it.body, ...it.json }, headers, signal: ac.signal });
  } catch (e) {
    // รอนานเกิน = เหมือนเน็ตหลุด ลองใหม่ได้ (รหัสเดิม ไม่ซ้ำ)
    if ((e as Error).name === "AbortError") throw new ApiError(0, "", {});
    throw e;
  } finally {
    clearTimeout(timer);
  }
}
/** ห้องออเดอร์: …/messages/photo · ห้องทีมงาน: …/photo */
const photoPath = (path: string) => (path.startsWith("/orders/") ? `${path}/photo` : path.replace(/\/messages$/, "/photo"));

/** ลองใหม่แล้วมีโอกาสสำเร็จ: เน็ตหลุด รอนานเกิน เซิร์ฟเวอร์สะดุด หรือถูกขอให้รอ */
const worthRetry = (e: unknown) => !(e instanceof ApiError) || e.status === 0 || e.status >= 500 || e.status === 429;

async function run(path: string): Promise<void> {
  const r = roomOf(path);
  if (r.running) return;
  clearTimeout(r.timer);
  r.running = true;
  try {
    for (;;) {
      const it = r.items.find((x) => x.state !== "failed");
      if (!it) return;
      if (!navigator.onLine) {
        if (it.state !== "queued") patch(path, it.key, { state: "queued" });
        return;
      }
      const tries = it.tries + 1;
      patch(path, it.key, { state: "sending", tries });
      try {
        const res = await post(path, { ...it, tries });
        take(path, it.key, { id: res.id, created_at: res.created_at, body: it.body, photo: !!it.file });
      } catch (e) {
        // ลบทิ้งระหว่างส่ง (ออกจากระบบ)
        if (!r.items.some((x) => x.key === it.key)) continue;
        if (worthRetry(e) && Date.now() - it.at * 1000 < GIVE_UP_MS) {
          patch(path, it.key, { state: "queued" });
          if (navigator.onLine) r.timer = setTimeout(() => run(path), Math.min(1000 * 2 ** (tries - 1), 30_000) * (0.8 + Math.random() * 0.4));
          return;
        }
        patch(path, it.key, { state: "failed", error: e instanceof ApiError && e.status > 0 ? e.message : undefined });
      }
    }
  } finally {
    r.running = false;
  }
}

/** ใส่ข้อความเข้าคิวแล้วเริ่มส่งทันที */
export function pushOut(path: string, body: string, opt: { json?: Record<string, unknown>; file?: File } = {}) {
  const r = roomOf(path);
  r.items = [
    ...r.items,
    {
      key: crypto.randomUUID(),
      body,
      at: Math.floor(Date.now() / 1000),
      state: navigator.onLine ? "sending" : "queued",
      tries: 0,
      ...opt,
      preview: opt.file ? URL.createObjectURL(opt.file) : undefined,
    },
  ];
  save();
  tell(path);
  run(path);
}

/** ส่งทุกห้องที่ค้างอยู่ (เปิดเว็บ เน็ตกลับมา กลับมาที่แท็บ) */
function resume() {
  for (const path of Object.keys(read<Record<string, OutItem[]>>(STORE, {}))) roomOf(path);
  for (const path of rooms.keys()) run(path);
}

/** รู้แล้วว่าใครเข้าสู่ระบบอยู่: คนละบัญชีกับที่ค้างไว้ = ลบข้อความรอส่งและร่างของคนก่อน */
export function bindChat(userId: string | null) {
  const owner = localStorage.getItem(OWNER);
  if (owner !== userId) {
    for (const r of rooms.values()) {
      clearTimeout(r.timer);
      r.items = [];
    }
    rooms.clear();
    localStorage.removeItem(STORE);
    localStorage.removeItem(DRAFTS);
    if (userId) localStorage.setItem(OWNER, userId);
    else localStorage.removeItem(OWNER);
  }
  if (userId) resume();
}
if (typeof window !== "undefined") {
  window.addEventListener("online", resume);
  document.addEventListener("visibilitychange", () => document.visibilityState === "visible" && resume());
}

/** ข้อความรอส่งของห้องนี้ · onSent = เรียกเมื่อส่งถึงแล้ว (ใส่ลงห้องได้เลย) */
export function useOutbox(path: string, onSent: (m: SentMsg) => void) {
  const [items, setItems] = useState<OutItem[]>(() => roomOf(path).items);
  const cb = useRef(onSent);
  cb.current = onSent;
  useEffect(() => {
    const f = (sent?: SentMsg) => {
      if (sent) cb.current(sent);
      setItems(roomOf(path).items);
    };
    const set = watchers.get(path) ?? new Set();
    watchers.set(path, set.add(f));
    f();
    run(path);
    return () => {
      set.delete(f);
    };
  }, [path]);
  const send = useCallback((body: string, json?: Record<string, unknown>) => pushOut(path, body, { json }), [path]);
  const sendPhoto = useCallback((file: File) => pushOut(path, t("รูปภาพ"), { file }), [path]);
  const retry = useCallback(
    (key: string) => {
      patch(path, key, { state: "queued", error: undefined, at: Math.floor(Date.now() / 1000) });
      run(path);
    },
    [path]
  );
  const drop = useCallback((key: string) => take(path, key), [path]);
  return { items, send, sendPhoto, retry, drop };
}

/** ร่างของห้องนี้: ออกไปดูหน้าอื่นแล้วกลับมายังอยู่ */
export function useDraft(path: string, first = "") {
  const [text, setText] = useState(() => {
    const d = read<Record<string, { text: string; at: number }>>(DRAFTS, {})[path];
    return first || (d && Date.now() - d.at < DRAFT_MS ? d.text : "");
  });
  const change = useCallback(
    (v: string) => {
      setText(v);
      const all = read<Record<string, { text: string; at: number }>>(DRAFTS, {});
      for (const k of Object.keys(all)) if (Date.now() - all[k].at > DRAFT_MS) delete all[k];
      if (v.trim()) all[path] = { text: v, at: Date.now() };
      else delete all[path];
      write(DRAFTS, all);
    },
    [path]
  );
  return [text, change] as const;
}
