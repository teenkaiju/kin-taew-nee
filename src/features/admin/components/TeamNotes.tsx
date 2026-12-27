import { useEffect, useState } from "react";
import { api } from "@/lib/api.ts";
import { t } from "@/lib/i18n.ts";
import { toast } from "@/lib/motion.tsx";
import { whenTH } from "../lib/format.ts";
import { Icon } from "./AdminLayout.tsx";
import { ask } from "./Ask.tsx";

type Note = { id: string; body: string; who: string; created_at: number; pinned: boolean };
/** ย่อไว้ให้แชทมีที่ · ที่ปักหมุดมาก่อนเสมอ */
const SHOWN = 1;

/**
 * โน้ตทีมงาน: ข้อมูลที่คนมาตอบต่อต้องรู้ แอดมินเห็นกันเอง · อยู่ซ้ายล่างของหน้าแชท ในหน้ารายละเอียดร้าน และในเรื่องร้องเรียน
 * ปักหมุด = อยู่จนกว่าจะเอาออก · ไม่ปัก = ลบเองใน 90 วัน
 */
export function TeamNotes({ side, id, compact }: { side: "shop" | "customer" | "case"; id: string; /** มือถือ: ย่อเหลือบรรทัดเดียว กดแล้วกาง */ compact?: boolean }) {
  const [wide, setWide] = useState(!compact);
  const [list, setList] = useState<Note[] | null>(null);
  const [writing, setWriting] = useState(false);
  const [all, setAll] = useState(false);
  const [text, setText] = useState("");
  const [pin, setPin] = useState(true);
  const [busy, setBusy] = useState(false);
  const path = `/admin/chat-notes/${side}/${id}`;
  useEffect(() => {
    let on = true;
    api<{ notes: Note[] }>(path)
      .then((r) => on && setList(r.notes))
      .catch(() => on && setList([]));
    return () => {
      on = false;
    };
  }, [path]);
  async function run(p: string, opt: { method: "POST" | "DELETE"; json?: unknown }, done: string) {
    setBusy(true);
    try {
      setList((await api<{ notes: Note[] }>(p, opt)).notes);
      toast(done);
      return true;
    } catch (e: any) {
      toast(t(e.message));
      return false;
    } finally {
      setBusy(false);
    }
  }
  async function save() {
    if (await run(path, { method: "POST", json: { body: text, pinned: pin } }, t("จดแล้ว"))) {
      setText("");
      setWriting(false);
    }
  }
  async function remove(n: Note) {
    if (await ask({ title: t("ลบโน้ตนี้?"), body: n.body, ok: t("ลบ"), danger: true })) run(`${path}/${n.id}`, { method: "DELETE" }, t("ลบโน้ตแล้ว"));
  }
  if (!list) return null;
  if (!wide)
    return (
      <button type="button" className={`adm-noteline${list.length ? " has" : ""}`} aria-expanded={false} onClick={() => setWide(true)}>
        <Icon name="lock" size={16} />
        <strong>{list.length ? t("โน้ต {0}", { 0: list.length }) : t("โน้ตทีมงาน")}</strong>
        <span>{list[0]?.body ?? t("จดโน้ต")}</span>
        <Icon name="chev" size={18} />
      </button>
    );
  const shown = all ? list : list.slice(0, SHOWN);
  return (
    <section className={`adm-teamnote${list.length ? " has" : ""}`} aria-label={t("โน้ตทีมงาน")}>
      <div className="top">
        <strong>
          <Icon name="lock" size={16} />
          {t("โน้ตทีมงาน")}
        </strong>
        <span>
          {!writing && (
            <button type="button" className="adm-link-btn" onClick={() => setWriting(true)}>
              {t("จดโน้ต")}
            </button>
          )}
          {compact && (
            <button type="button" className="adm-link-btn" onClick={() => setWide(false)}>
              {t("ย่อ")}
            </button>
          )}
        </span>
      </div>
      {!list.length && !writing && (
        <span className="adm-help">{side === "customer" ? t("จดเรื่องที่คนมาตอบต่อต้องรู้ ลูกค้าไม่เห็น") : t("จดเรื่องที่คนมาตอบต่อต้องรู้ ร้านไม่เห็น")}</span>
      )}
      {writing && (
        <form
          className="stack an-reveal"
          style={{ gap: 8 }}
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
        >
          <textarea
            className="input"
            rows={2}
            maxLength={500}
            autoFocus
            value={text}
            aria-label={t("โน้ตทีมงาน")}
            placeholder={side === "customer" ? t("เช่น เคยโอนผิดบัญชี รอร้านคืนเงิน") : t("เช่น เจ้าของสะดวกคุยหลัง 14:00 เน็ตที่ร้านหลุดบ่อย")}
            onChange={(e) => setText(e.target.value)}
          />
          <label className="adm-tick1">
            <input type="checkbox" checked={pin} onChange={(e) => setPin(e.target.checked)} />
            {t("ปักหมุด เก็บไว้จนกว่าจะเอาออก")}
          </label>
          <div className="adm-actions">
            <button className="btn primary sm" disabled={busy || !text.trim()}>
              {t("จดไว้")}
            </button>
            <button type="button" className="btn sm" onClick={() => setWriting(false)}>
              {t("ยกเลิก")}
            </button>
          </div>
        </form>
      )}
      {shown.length > 0 && (
        <ul>
          {shown.map((n) => (
            <li key={n.id}>
              <span className="body">{n.body}</span>
              <span className="foot">
                <small>
                  {n.pinned ? `${t("ปักหมุด")} · ` : ""}
                  {n.who} · {whenTH(n.created_at)}
                </small>
                <button
                  type="button"
                  className="adm-link-btn"
                  disabled={busy}
                  onClick={() => run(`${path}/${n.id}/pin`, { method: "POST", json: { pinned: !n.pinned } }, n.pinned ? t("เอาหมุดออกแล้ว") : t("ปักหมุดแล้ว"))}
                >
                  {n.pinned ? t("เอาหมุดออก") : t("ปักหมุด")}
                </button>
                <button type="button" className="adm-link-btn" disabled={busy} onClick={() => remove(n)}>
                  {t("ลบ")}
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}
      {shown.length < list.length && (
        <button type="button" className="adm-link-btn" onClick={() => setAll(true)}>
          {t("ดูโน้ตทั้งหมด {0}", { 0: list.length })}
        </button>
      )}
    </section>
  );
}
