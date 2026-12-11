import { Link } from "@/app/router.tsx";
import { t } from "@/lib/i18n.ts";

export type LaunchItem = { key: "google" | "payout" | "push" | "dev_login" | "shop" | "demo"; ok: boolean; optional?: boolean; n?: number };
export type Todo = {
  shops_pending: number;
  shops_oldest: number | null;
  disputes_open: number;
  disputes_oldest: number | null;
  refunds_overdue: number;
  topups_pending: number;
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
  payout: ["พร้อมเพย์รับเงินค่า Token", "ยังไม่ได้ตั้ง · ร้านเติม Token ไม่ได้", "ตั้งแล้ว", "/admin/billing"],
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
    <section className="card stack launch-card" aria-label={t("ก่อนเปิดใช้จริง")}>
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

type Row = { label: string; n: number; sub: string; href: string; tone: "warn" | "bad" };

/** งานค้างทุกประเภทในที่เดียว กดแล้วไปหน้านั้น */
export function TodoCard({ todo, now }: { todo: Todo; now: number }) {
  const oldest = (at: number | null) => (at ? t("เก่าสุด {0}", { 0: span(now - at) }) : "");
  const rows: Row[] = [
    { label: t("ร้านรออนุมัติ"), n: todo.shops_pending, sub: oldest(todo.shops_oldest), href: "/admin#pending", tone: "warn" },
    { label: t("เรื่องร้องเรียนรอตัดสิน"), n: todo.disputes_open, sub: oldest(todo.disputes_oldest), href: "/admin/disputes", tone: "bad" },
    { label: t("คืนเงินเลยกำหนด"), n: todo.refunds_overdue, sub: t("ร้านยังไม่โอนคืนภายใน 24 ชม."), href: "/admin/disputes", tone: "bad" },
    { label: t("สลิปเติม Token รอตรวจ"), n: todo.topups_pending, sub: "", href: "/admin/billing", tone: "warn" },
    { label: t("แบนเนอร์รอตรวจ"), n: todo.banners_pending, sub: "", href: "/admin/billing", tone: "warn" },
    { label: t("ซัพพอร์ตที่ยังไม่ตอบ"), n: todo.support_unread, sub: "", href: "/admin/support", tone: "warn" },
  ].filter((r) => r.n > 0) as Row[];
  const total = rows.reduce((a, r) => a + r.n, 0) + todo.stale_slips.length;

  return (
    <section className="card stack" aria-label={t("ต้องจัดการ")}>
      <strong>{total ? t("ต้องจัดการ · {0} เรื่อง", { 0: total }) : t("ต้องจัดการ")}</strong>
      {total === 0 && <div className="small muted">{t("ไม่มีงานค้าง 🎉")}</div>}
      {rows.length > 0 && (
        <div className="todo-list">
          {rows.map((r) => (
            <Link key={r.label} href={r.href} className="todo-row">
              <span className="stack" style={{ gap: 0, flex: 1, minWidth: 0 }}>
                <span>{r.label}</span>
                {r.sub && <span className="small muted">{r.sub}</span>}
              </span>
              <span className={`badge ${r.tone}`}>{r.n}</span>
              <span aria-hidden="true" className="muted">
                ›
              </span>
            </Link>
          ))}
        </div>
      )}
      {todo.stale_slips.length > 0 && (
        <div className="stack" style={{ gap: 4 }}>
          <span className="small muted">{t("ร้านที่สลิปลูกค้าค้างตรวจเกิน 15 นาที · ทักร้านได้")}</span>
          <div className="todo-list">
            {todo.stale_slips.map((s) => (
              <Link key={s.id} href={`/admin/support?shop=${s.id}`} className="todo-row">
                <span className="stack" style={{ gap: 0, flex: 1, minWidth: 0 }}>
                  <span>{s.name}</span>
                  <span className="small muted">{t("{0} ออเดอร์ · ค้างนานสุด {1}", { 0: s.n, 1: span(now - s.oldest) })}</span>
                </span>
                <span className="badge bad">{t("ทักร้าน")}</span>
              </Link>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
