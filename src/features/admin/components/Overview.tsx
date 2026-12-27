import { Link } from "@/app/router.tsx";
import { t } from "@/lib/i18n.ts";

export type LaunchItem = { key: "google" | "payout" | "push" | "dev_login" | "shop" | "demo"; ok: boolean; optional?: boolean; n?: number };
export type Todo = {
  shops_pending: number;
  shops_oldest: number | null;
  disputes_open: number;
  disputes_oldest: number | null;
  disputes_payment?: number;
  disputes_refund?: number;
  refunds_overdue: number;
  topups_pending: number;
  bills_pending?: number;
  banners_pending: number;
  support_unread: number;
  stale_slips: { id: string; name: string; n: number; oldest: number }[];
};

/** ช่วงเวลาสั้น ๆ: 5 นาที / 2 ชม. / 3 วัน */
export function span(sec: number): string {
  const m = Math.max(1, Math.round(sec / 60));
  if (m < 60) return t("{n} นาที", { n: m });
  const h = Math.round(m / 60);
  if (h < 48) return t("{n} ชม.", { n: h });
  return t("{n} วัน", { n: Math.round(h / 24) });
}

const LAUNCH: Record<LaunchItem["key"], [label: string, missing: string, done: string, href?: string]> = {
  google: ["Google login", "ยังไม่ได้ตั้ง · ผู้ใช้จริงยังเข้าสู่ระบบไม่ได้ (ตั้งใน Google Cloud + Cloudflare ดู RUNBOOK)", "ตั้งแล้ว"],
  payout: ["พร้อมเพย์รับเงินค่า Token", "ยังไม่ได้ตั้ง · ร้านเติม Token ไม่ได้", "ตั้งแล้ว", "/admin/settings"],
  push: ["ระบบแจ้งเตือน (Push)", "ยังไม่ได้ตั้งกุญแจ VAPID · แจ้งเตือนบนมือถือใช้ไม่ได้", "พร้อมใช้"],
  dev_login: ["ปิดล็อกอินทดสอบ", "ยังเปิดอยู่ · ปิด (DEV_LOGIN=false) หลังตั้ง Google login แล้ว", "ปิดแล้ว"],
  shop: ["มีร้านที่อนุมัติแล้ว", "ยังไม่มีร้านจริงที่อนุมัติ", "{n} ร้าน"],
  demo: ["ปิดโหมดทดลอง", "ยังเปิดอยู่ (ตั้งใจเก็บไว้ก่อน) · ปิดด้วย DEMO_LOGIN=false เมื่อพร้อม", "ปิดแล้ว"],
};

/** เช็กลิสต์ก่อนเปิดใช้จริง — ซ่อนเองเมื่อข้อที่จำเป็นครบ */
export function LaunchCard({ items }: { items: LaunchItem[] }) {
  const need = items.filter((i) => !i.optional);
  const done = need.filter((i) => i.ok).length;
  if (done === need.length) return null;
  return (
    <section className="adm-card tight launch-card" aria-label={t("ก่อนเปิดใช้จริง")}>
      <div className="row between wrap">
        <strong>{t("ก่อนเปิดใช้จริง · ครบ {0}/{1}", { 0: done, 1: need.length })}</strong>
        <span className="small muted">{t("การ์ดนี้หายเองเมื่อครบ")}</span>
      </div>
      <ul className="launch-list">
        {items.map((i) => {
          const [label, missing, ok, href] = LAUNCH[i.key];
          return (
            <li key={i.key} className={i.ok ? "ok" : i.optional ? "opt" : "todo"}>
              <span className="mark" aria-hidden="true">
                {i.ok ? "✓" : i.optional ? "–" : "!"}
              </span>
              <span className="stack" style={{ gap: 0 }}>
                <span>
                  {t(label)}
                  {i.optional && <span className="small muted"> · {t("ไม่บังคับ")}</span>}
                </span>
                <span className="small">
                  {i.ok ? t(ok, { n: i.n }) : t(missing)}
                  {!i.ok && href && (
                    <>
                      {" "}
                      <Link href={href}>{t("ไปตั้งค่า")}</Link>
                    </>
                  )}
                </span>
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** ร้านที่สลิปลูกค้าค้างตรวจเกิน 15 นาที: ยังไม่ต้องตัดสินอะไร แค่ทักร้าน */
export function StaleSlips({ todo, now }: { todo: Todo; now: number }) {
  if (!todo.stale_slips.length) return null;
  return (
    <section className="adm-stale" aria-labelledby="stale-h">
      <h2 id="stale-h">{t("สลิปลูกค้าค้างที่ร้าน")}</h2>
      {todo.stale_slips.map((s) => (
        <div key={s.id} className="adm-todo">
          <span className="label">
            <span>{s.name}</span>
            <span className="s">{t("{0} ออเดอร์ · ค้างนานสุด {1}", { 0: s.n, 1: span(now - s.oldest) })}</span>
          </span>
          <Link href={`/admin/support?shop=${s.id}`}>{t("ทักร้าน")}</Link>
        </div>
      ))}
    </section>
  );
}
