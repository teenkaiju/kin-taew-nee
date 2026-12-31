/**
 * สำเนารูปทุกคืน (เจ้าของเลือก 31 ธ.ค. 2569 · #233): R2 SLIPS → BACKUPS ใต้ photos/ · cron ทุก 5 นาทีหลังตี 3 ทำต่อจากที่ค้าง
 * คัดลอกเฉพาะรูปใหม่หรือรูปที่เปลี่ยน ไฟล์ที่เข้ารหัสอยู่ก็ยังเข้ารหัส · รูปที่ระบบลบ สำเนาหายพร้อมกัน (storage.ts)
 * สำเนาที่ไม่มีต้นฉบับ = รูปหายโดยไม่ได้ตั้งใจ → แจ้งแอดมิน แล้วกดกู้ได้ที่หน้าสถานะระบบ
 */
import type { Env } from "../types.ts";
import { bkkDay } from "../lib/bkk-time.ts";
import { BACKUP_LATE_HOUR, BACKUP_START_HOUR } from "../../shared/backup.ts";
import { notifyAdmins } from "./admin-alerts.ts";
import { onceFor } from "./db-move.ts";
import { COPY_PREFIX, copyKey } from "./storage.ts";

const STATE = "photo_backup";
/** ต่อรอบ cron: รูปที่ดู และรูปที่คัดลอก (ขนาดรวมกันหน่วยความจำและเวลาของแผนฟรี) */
const LOOK = 500;
const COPY = 40;
const COPY_BYTES = 12_000_000;

export type PhotoBackup = {
  day: string;
  started_at: number;
  /** key สุดท้ายที่ดูแล้ว */
  after: string;
  total: number;
  bytes: number;
  copied: number;
  /** มีสำเนาแต่ต้นฉบับหาย */
  missing: number;
  restored: number;
  /** แอดมินสั่งกู้: รอบนี้คัดลอกกลับแทนการนับ */
  restore: boolean;
  done_at: number | null;
  error: string | null;
};
const start = (t: number, restore = false): PhotoBackup => ({
  day: bkkDay(t),
  started_at: t,
  after: "",
  total: 0,
  bytes: 0,
  copied: 0,
  missing: 0,
  restored: 0,
  restore,
  done_at: null,
  error: null,
});

export async function photoBackup(env: Env): Promise<PhotoBackup | null> {
  const r = await env.DB.prepare("SELECT value FROM platform_settings WHERE key = ?").bind(STATE).first<{ value: string }>();
  return r ? (JSON.parse(r.value) as PhotoBackup) : null;
}
const save = (env: Env, s: PhotoBackup) =>
  env.DB.prepare("INSERT INTO platform_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value")
    .bind(STATE, JSON.stringify(s))
    .run();

/** แอดมินกดกู้รูปที่หาย: cron รอบถัดไปเริ่มไล่ใหม่ตั้งแต่ต้น */
export const askPhotoRestore = (env: Env, t: number) => save(env, start(t, true));

const hour = (t: number) => new Date((t + 7 * 3600) * 1000).getUTCHours();
type Item = { key: string; etag: string; size: number };

async function listAll(bucket: R2Bucket, prefix: string, after: string, max: number) {
  const out: Item[] = [];
  let cursor: string | undefined;
  do {
    const list = await bucket.list({ prefix, limit: max - out.length, ...(cursor ? { cursor } : { startAfter: after ? prefix + after : undefined }) });
    out.push(...list.objects.map((o) => ({ key: o.key.slice(prefix.length), etag: o.etag, size: o.size })));
    cursor = list.truncated ? list.cursor : undefined;
  } while (cursor && out.length < max);
  return { items: out, more: !!cursor };
}

/** คัดลอก 1 ไฟล์ · คืนขนาด หรือ 0 ถ้าต้นทางหายไปแล้ว */
async function copy(from: R2Bucket, fromKey: string, to: R2Bucket, toKey: string) {
  const obj = await from.get(fromKey);
  if (!obj) return 0;
  await to.put(toKey, await obj.arrayBuffer(), { httpMetadata: obj.httpMetadata });
  return obj.size;
}

export async function runPhotoBackup(env: Env, t: number) {
  const { SLIPS: photos, BACKUPS: copies } = env;
  if (!photos || !copies) return null;
  const day = bkkDay(t);
  let s = await photoBackup(env);
  if (!s || s.done_at || (s.day !== day && !s.restore)) {
    if (s?.day === day && s.done_at) return null;
    if (hour(t) < BACKUP_START_HOUR) return null;
    s = start(t);
    // จดไว้ก่อนทำ: ถ้ารอบนี้ถูกตัดกลางคัน ยังรู้ว่าเริ่มเมื่อไหร่และเตือนได้
    await save(env, s);
  }
  try {
    // ดูรายชื่อต้นฉบับก่อนสำเนาเสมอ: ระบบลบสำเนาก่อนต้นฉบับ จึงไม่มีทางเห็นรูปที่เพิ่งลบเป็น "รูปหาย"
    const a = await listAll(photos, "", s.after, LOOK);
    const b = await listAll(copies, COPY_PREFIX, s.after, LOOK * 2);
    const ends = [a.more && a.items.at(-1)!.key, b.more && b.items.at(-1)!.key].filter((x) => typeof x === "string").sort();
    const upTo = ends[0];
    const have = new Map(a.items.map((o) => [o.key, o]));
    const saved = new Map(b.items.map((o) => [o.key, o]));
    const keys = [...new Set([...have.keys(), ...saved.keys()])].filter((k) => upTo === undefined || k <= upTo).sort();
    let [n, bytes, stopped] = [0, 0, false];
    for (const key of keys) {
      if (n >= COPY || bytes >= COPY_BYTES) {
        stopped = true;
        break;
      }
      const from = have.get(key);
      const to = saved.get(key);
      if (from) {
        s.total++;
        s.bytes += from.size;
        // etag ของ R2 คำนวณจากเนื้อไฟล์: ตรงกัน = รูปเดิม
        if (from.etag !== to?.etag) {
          const size = await copy(photos, key, copies, copyKey(key));
          n++;
          bytes += size;
          if (size) s.copied++;
          // ถูกลบระหว่างคัดลอก: สำเนาต้องไม่ค้าง
          if (!size || !(await photos.head(key))) await copies.delete(copyKey(key));
        }
      } else if (s.restore) {
        const size = await copy(copies, copyKey(key), photos, key);
        n++;
        bytes += size;
        if (size) s.restored++;
      } else s.missing++;
      s.after = key;
    }
    s.error = null;
    if (!stopped && upTo === undefined) s.done_at = t;
    await save(env, s);
    if (s.done_at && s.missing && (await onceFor(env, "photo_missing", s.day)))
      await notifyAdmins(env, "quota", {
        title: ["มีรูปหายจากที่เก็บ", "Some photos are missing"],
        body: [
          `${s.missing} รูปหายไปโดยที่ระบบไม่ได้ลบ แต่ยังมีสำเนา · กดกู้ได้ที่หน้าสถานะระบบ`,
          `${s.missing} photos disappeared but copies exist · restore them in System status`,
        ],
        url: "/admin/system",
      });
  } catch (e) {
    s.error = e instanceof Error ? e.message.slice(0, 300) : "ผิดพลาด";
    await save(env, s);
  }
  // ล้มแล้วรอบหน้าทำต่อเอง · เกิน 2 ชั่วโมงและถึง 9 โมงแล้วยังไม่ครบ = เตือนวันละครั้ง
  if (!s.done_at && t - s.started_at >= 2 * 3600 && hour(t) >= BACKUP_LATE_HOUR && (await onceFor(env, "photo_backup_late", day)))
    await notifyAdmins(env, "quota", {
      title: ["สำเนารูปไม่สำเร็จ", "Photo copy did not finish"],
      body: [
        `${s.error ?? "ยังไม่ครบ"} · ระบบลองต่อเองทุก 5 นาที รูปจริงไม่กระทบ`,
        `${s.error ?? "Not finished"} · it retries every 5 minutes, live photos are not affected`,
      ],
      url: "/admin/system",
    });
  return s;
}
