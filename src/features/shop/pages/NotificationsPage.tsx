/** แจ้งเตือนของร้าน: สิ่งที่ต้องทำปักบน แยกหมวด เรื่องเดียวกันยุบแถว ตั้งการเด้งรายหมวด */
import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api.ts";
import { Link } from "@/app/router.tsx";
import { useSession } from "@/app/session.tsx";
import { ErrorBox, Loading } from "@/components/ui.tsx";
import { NoteIcon, noteWhen } from "@/components/NotificationList.tsx";
import { PintoEmpty, Sheet, Switch } from "@/features/shop/components/Sheet.tsx";
import { Glyph } from "@/features/shop/icons.tsx";
import { getLang, t } from "@/lib/i18n.ts";
import { toast } from "@/lib/motion.tsx";
import { useShopPolling } from "@/features/shop/live.ts";
import { rememberMuted } from "@/features/shop/muted.ts";
import { SHOP_NOTE_LABEL, type ShopNoteCategory, type ShopNotePrefs } from "@shared/shop-notes.ts";

type Note = {
  id: string;
  kind: string;
  category: ShopNoteCategory;
  thread: string;
  title: string;
  body: string;
  url: string;
  created_at: number;
  read: boolean;
};
type Todo = { kind: string; title: string; action: string; url: string };
type Inbox = { todo: Todo[]; notes: Note[]; categories: ShopNoteCategory[]; prefs: ShopNotePrefs; days: number };

/** เรื่องเดียวกัน = แถวเดียว (อันล่าสุด) พร้อมจำนวน */
export function groupNotes(notes: Note[]): (Note & { count: number })[] {
  const by = new Map<string, Note & { count: number }>();
  for (const n of notes) {
    const g = by.get(n.thread);
    if (g) {
      g.count++;
      if (!n.read) g.read = false;
    } else by.set(n.thread, { ...n, count: 1 });
  }
  return [...by.values()];
}

export default function ShopNotificationsPage() {
  const { reload } = useSession();
  const [d, setD] = useState<Inbox | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cat, setCat] = useState<ShopNoteCategory | "all">("all");
  const [setup, setSetup] = useState(false);

  const load = useCallback(async () => {
    try {
      const r = await api<Inbox>(`/shop/inbox?lang=${getLang()}`);
      setError(null);
      // จุด "ใหม่" ยังอยู่ระหว่างเปิดหน้านี้ แม้เซิร์ฟเวอร์นับว่าอ่านแล้ว
      setD((old) => {
        const fresh = new Set(old?.notes.filter((n) => !n.read).map((n) => n.id));
        return { ...r, notes: r.notes.map((n) => (fresh.has(n.id) ? { ...n, read: false } : n)) };
      });
      rememberMuted(r.prefs);
      if (r.notes.some((n) => !n.read)) api("/notifications/read", { method: "POST", json: {} }).then(reload, () => {});
    } catch (e: any) {
      setError(e.message);
    }
  }, [reload]);
  useEffect(() => {
    load();
  }, []);
  useShopPolling(load, 30000);

  async function flip(k: ShopNoteCategory) {
    if (!d) return;
    try {
      const r = await api<{ prefs: ShopNotePrefs }>("/shop/inbox/prefs", { method: "PUT", json: { [k]: !d.prefs[k] } });
      setD({ ...d, prefs: r.prefs });
      rememberMuted(r.prefs);
    } catch (e: any) {
      toast(e.message);
    }
  }

  if (!d) return error ? <ErrorBox message={error} /> : <Loading />;
  const used = d.categories.filter((c) => d.notes.some((n) => n.category === c));
  const rows = groupNotes(d.notes.filter((n) => cat === "all" || n.category === cat));
  return (
    <div className="sa-page">
      <div className="row between">
        <h1>{t("แจ้งเตือนของร้าน")}</h1>
        <button className="sa-round" onClick={() => setSetup(true)} aria-label={t("ตั้งค่าการเด้งเตือน")}>
          <Glyph name="sliders" />
        </button>
      </div>
      <ErrorBox message={error} />
      {d.todo.length > 0 && (
        <section className="sa-todo" aria-label={t("ต้องทำ")}>
          <h2>{t("ต้องทำ")}</h2>
          {d.todo.map((x) => (
            <div key={x.kind}>
              <strong>{x.title}</strong>
              <Link href={x.url} className="sv2-btn primary">
                {x.action}
              </Link>
            </div>
          ))}
        </section>
      )}
      {used.length > 1 && (
        <div className="sa-chips" role="group" aria-label={t("หมวด")}>
          {(["all", ...used] as const).map((c) => {
            const fresh = groupNotes(d.notes.filter((n) => c === "all" || n.category === c)).filter((n) => !n.read).length;
            return (
              <button key={c} type="button" className={`chip${cat === c ? " on" : ""}`} aria-pressed={cat === c} onClick={() => setCat(c)}>
                {c === "all" ? t("ทั้งหมด") : t(SHOP_NOTE_LABEL[c][0])}
                {fresh > 0 && ` ${fresh}`}
              </button>
            );
          })}
        </div>
      )}
      {rows.length === 0 ? (
        <PintoEmpty title={t("ยังไม่มีการแจ้งเตือน")} />
      ) : (
        <div className="sa-group sa-notes">
          {rows.map((n) => (
            <Link key={n.thread} href={n.url} className={`note-row${n.read ? "" : " unread"}`}>
              <NoteIcon kind={n.kind} />
              <span className="stack spacer" style={{ gap: 2, minWidth: 0 }}>
                <strong className="note-title">
                  {n.title}
                  {n.count > 1 && <span className="sa-count"> {t("{0} เรื่อง", { 0: n.count })}</span>}
                </strong>
                <span className="muted small">{n.body}</span>
              </span>
              <span className="note-when">{noteWhen(n.created_at)}</span>
              {n.read ? <span className="note-dot" /> : <span className="note-dot on" aria-label={t("ยังไม่อ่าน")} />}
            </Link>
          ))}
        </div>
      )}
      <p className="small muted" style={{ textAlign: "center" }}>
        {t("เก็บไว้ {0} วัน · แชท 7 วัน", { 0: d.days })}
      </p>
      {setup && (
        <Sheet title={t("เด้งเตือนเรื่องไหนบ้าง")} sub={t("ปิดแล้วไม่เด้งและไม่มีเสียง ยังดูย้อนหลังได้ในหน้านี้")} onClose={() => setSetup(false)}>
          <div className="sa-group">
            {d.categories.map((k) => (
              <div key={k} className="sa-row static">
                <span className="txt">
                  <span className="lbl">{t(SHOP_NOTE_LABEL[k][0])}</span>
                  <span className="sub">{k === "order" ? t("เปิดไว้เสมอ กันพลาดออเดอร์") : t(SHOP_NOTE_LABEL[k][1])}</span>
                </span>
                <Switch on={d.prefs[k]} label={t(SHOP_NOTE_LABEL[k][0])} disabled={k === "order"} onChange={() => flip(k)} />
              </div>
            ))}
          </div>
        </Sheet>
      )}
    </div>
  );
}
