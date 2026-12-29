/**
 * กล่องรอส่งและร่างของห้องแชท ใช้ร่วมกันทุกห้อง (ลูกค้า ร้าน คนส่ง แอดมิน) · กติกาการส่งอยู่ที่ outbox-core.ts
 * ร่างที่พิมพ์ค้างไว้เก็บแยกตามห้อง 24 ชม. · ออกจากระบบหรือเปลี่ยนบัญชี = ลบทั้งข้อความรอส่งและร่าง (bindChat)
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { api, ApiError, upload } from "@/lib/api.ts";
import { compressChatPhoto } from "@/lib/image.ts";
import { t } from "@/lib/i18n.ts";
import { createOutbox, type OutItem, type SentMsg } from "@/lib/outbox-core.ts";
import { sendIdOf } from "../../shared/send-id.ts";

export type { OutItem, SentMsg };

const STORE = "ktn_outbox";
const DRAFTS = "ktn_drafts";
const OWNER = "ktn_chat_owner";
const DRAFT_MS = 24 * 3600_000;
const TEXT_TIMEOUT = 15_000;
const PHOTO_TIMEOUT = 60_000;
/** บัญชีที่เข้าสู่ระบบอยู่ */
let owner: string | null = null;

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

/** ห้องออเดอร์: …/messages/photo · ห้องทีมงาน: …/photo */
const photoPath = (path: string) => (path.startsWith("/orders/") ? `${path}/photo` : path.replace(/\/messages$/, "/photo"));

async function post(path: string, it: OutItem): Promise<{ id: string; created_at: number }> {
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), it.file ? PHOTO_TIMEOUT : TEXT_TIMEOUT);
  const headers = { "X-Send-Id": it.key, "X-Send-Try": String(it.tries) };
  try {
    if (it.file) {
      const topic = typeof it.json?.topic === "string" ? `?topic=${encodeURIComponent(it.json.topic)}` : "";
      return await upload(photoPath(path) + topic, await compressChatPhoto(it.file), null, { headers, signal: ac.signal });
    }
    return await api(path, { method: "POST", json: { body: it.body, ...it.json }, headers, signal: ac.signal });
  } finally {
    clearTimeout(timer);
  }
}

const box = createOutbox({
  post,
  // เน็ตหลุด รอนานเกิน เซิร์ฟเวอร์สะดุด หรือถูกขอให้รอ = ลองใหม่ได้ · นอกนั้นเซิร์ฟเวอร์ไม่รับ
  verdict: (e) =>
    e instanceof ApiError && e.status > 0 && e.status < 500 && e.status !== 429
      ? { retry: false, error: e.message }
      : { retry: true, error: e instanceof ApiError && e.status > 0 ? e.message : undefined },
  idOf: async (path, it) => (owner && globalThis.crypto?.subtle ? sendIdOf(owner, `/api${it.file ? photoPath(path) : path}`, it.key) : undefined),
  online: () => navigator.onLine,
  now: () => Date.now(),
  load: () => read<Record<string, OutItem[]>>(STORE, {}),
  store: (all) => write(STORE, all),
});

/** รหัสประจำข้อความ (randomUUID ใช้ได้เฉพาะ https) */
const newKey = () => crypto.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`;

/** รู้แล้วว่าใครเข้าสู่ระบบอยู่: คนละบัญชีกับที่ค้างไว้ = ลบข้อความรอส่งและร่างของคนก่อน */
export function bindChat(userId: string | null) {
  owner = userId;
  let before: string | null = null;
  try {
    before = localStorage.getItem(OWNER);
    if (userId) localStorage.setItem(OWNER, userId);
    else localStorage.removeItem(OWNER);
  } catch {
    /* เครื่องไม่ให้เก็บ */
  }
  if (before !== userId) {
    box.clear();
    write(DRAFTS, {});
  }
  if (userId) box.resume();
}
const resume = () => void (owner && box.resume());
if (typeof window !== "undefined") {
  window.addEventListener("online", resume);
  document.addEventListener("visibilitychange", () => document.visibilityState === "visible" && resume());
}

/** ข้อความรอส่งของห้องนี้ · onSent = เรียกเมื่อส่งถึงแล้ว (ใส่ลงห้องได้เลย) */
export function useOutbox(path: string, onSent: (m: SentMsg) => void) {
  const [items, setItems] = useState<OutItem[]>(() => box.items(path));
  const cb = useRef(onSent);
  cb.current = onSent;
  useEffect(() => {
    const show = (sent?: SentMsg) => {
      if (sent) cb.current(sent);
      setItems(box.items(path));
    };
    const stop = box.watch(path, show);
    show();
    box.run(path);
    return stop;
  }, [path]);
  const send = useCallback((body: string, json?: Record<string, unknown>) => void box.push(path, { key: newKey(), body, json }), [path]);
  const sendPhoto = useCallback(
    (file: File, json?: Record<string, unknown>) => void box.push(path, { key: newKey(), body: t("รูปภาพ"), json, file, preview: URL.createObjectURL(file) }),
    [path]
  );
  const retry = useCallback((key: string) => void box.retry(path, key), [path]);
  const drop = useCallback((key: string) => box.drop(path, key), [path]);
  return { items, send, sendPhoto, retry, drop };
}

type Drafts = Record<string, { text: string; at: number }>;
/** ร่างของห้องนี้: ออกไปดูหน้าอื่นแล้วกลับมายังอยู่ · first = ข้อความตั้งต้นที่หน้าอื่นใส่มาให้ */
export function useDraft(path: string, first = "") {
  const [text, setText] = useState(() => {
    const d = read<Drafts>(DRAFTS, {})[path];
    return first || (d && Date.now() - d.at < DRAFT_MS ? d.text : "");
  });
  const change = useCallback(
    (v: string) => {
      setText(v);
      const all = read<Drafts>(DRAFTS, {});
      for (const k of Object.keys(all)) if (Date.now() - all[k].at > DRAFT_MS) delete all[k];
      if (v.trim()) all[path] = { text: v, at: Date.now() };
      else delete all[path];
      write(DRAFTS, all);
    },
    [path]
  );
  return [text, change] as const;
}
