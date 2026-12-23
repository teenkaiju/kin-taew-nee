/** วันหยุดร้าน: หยุดวันนี้ทั้งวัน (ปิดกะทันหัน) + ตั้งวันหยุดล่วงหน้า · ลูกค้าเห็นล่วงหน้า 7 วัน */
import { useState } from "react";
import { api } from "@/lib/api.ts";
import { toast } from "@/lib/motion.tsx";
import { getLang, t } from "@/lib/i18n.ts";
import { addDays, bkkYmd, closureOn, closureText, CLOSURE_NOTICE_DAYS, MAX_CLOSURES, type Closure } from "@shared/closures.ts";
import type { MyShop } from "../ShopApp.tsx";

export default function ClosuresPage({ shop, onSaved }: { shop: MyShop; onSaved: (s: MyShop) => void }) {
  const today = bkkYmd(Math.floor(Date.now() / 1000));
  const list = shop.closures ?? [];
  const [from, setFrom] = useState(addDays(today, 1));
  const [to, setTo] = useState(addDays(today, 1));
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const lang = getLang() === "en" ? "en" : "th";

  const todayOnly = list.find((c) => c.from === today && c.to === today) ?? null;
  const covered = closureOn(list, today);

  async function save(next: Closure[], msg: string) {
    setBusy(true);
    try {
      const r = await api<{ shop: MyShop }>("/shop", { method: "PATCH", json: { closures: next } });
      onSaved(r.shop);
      toast(msg);
      return true;
    } catch (e: any) {
      toast(e.message);
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function add(e: { preventDefault(): void }) {
    e.preventDefault();
    if (to < from) return toast(t("วันสิ้นสุดต้องไม่ก่อนวันเริ่ม"));
    if (from < today) return toast(t("เลือกวันตั้งแต่วันนี้เป็นต้นไป"));
    if (list.length >= MAX_CLOSURES) return toast(t("ตั้งวันหยุดได้ไม่เกิน {0} ช่วง ลบช่วงเก่าก่อน", { 0: MAX_CLOSURES }));
    const ok = await save([...list, { from, to, ...(note.trim() ? { note: note.trim() } : {}) }], t("บันทึกวันหยุดแล้ว"));
    if (ok) setNote("");
  }

  return (
    <div className="stack" style={{ gap: 12, maxWidth: 720 }}>
      <h1>{t("วันหยุดร้าน")}</h1>
      <p className="small muted" style={{ margin: 0 }}>
        {t("วันหยุดที่ตั้งไว้ ร้านจะปิดรับออเดอร์ทั้งวันอัตโนมัติ และลูกค้าเห็นล่วงหน้า {0} วันในหน้าร้าน", { 0: CLOSURE_NOTICE_DAYS })}
      </p>

      <section className="sv2-card">
        <div className="sv2-card-body">
          <div className="row between" style={{ gap: 12 }}>
            <span className="stack" style={{ gap: 2 }}>
              <strong id="close-today">{t("หยุดวันนี้ทั้งวัน")}</strong>
              <span className="small muted">
                {covered && !todayOnly ? t("วันนี้อยู่ในวันหยุดที่ตั้งไว้ ({0})", { 0: closureText(covered, lang) }) : t("กดเมื่อต้องปิดกะทันหัน · พรุ่งนี้เปิดตามเวลาปกติ")}
              </span>
            </span>
            <button
              type="button"
              className="switch"
              role="switch"
              aria-checked={Boolean(covered)}
              aria-labelledby="close-today"
              disabled={busy || Boolean(covered && !todayOnly)}
              onClick={() =>
                todayOnly
                  ? save(
                      list.filter((c) => c !== todayOnly),
                      t("ยกเลิกหยุดวันนี้แล้ว")
                    )
                  : save([...list, { from: today, to: today }], t("หยุดวันนี้แล้ว ร้านปิดรับออเดอร์"))
              }
            >
              <span className="track">
                <span className="thumb" />
              </span>
            </button>
          </div>
        </div>
      </section>

      <section className="sv2-card">
        <div className="sv2-card-body">
          <strong>{t("วันหยุดที่ตั้งไว้")}</strong>
          {list.length === 0 ? (
            <span className="small muted">{t("ยังไม่มีวันหยุด")}</span>
          ) : (
            <ul className="closure-list">
              {list.map((c) => (
                <li key={`${c.from}-${c.to}`}>
                  <span className="stack" style={{ gap: 0, flex: 1 }}>
                    <span>{closureText(c, lang)}</span>
                    {c.note && <span className="small muted">{c.note}</span>}
                  </span>
                  <button
                    type="button"
                    className="sv2-btn ghost sm"
                    disabled={busy}
                    onClick={() =>
                      save(
                        list.filter((x) => x !== c),
                        t("ลบวันหยุดแล้ว")
                      )
                    }
                    aria-label={t("ลบวันหยุด {0}", { 0: closureText(c, lang) })}
                  >
                    {t("ลบ")}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      <form className="sv2-card" onSubmit={add}>
        <div className="sv2-card-body">
          <strong>{t("เพิ่มวันหยุด")}</strong>
          <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 160px), 1fr))", gap: 8 }}>
            <label className="stack" style={{ gap: 4 }}>
              <span className="small">{t("ตั้งแต่")}</span>
              <input
                className="input"
                type="date"
                value={from}
                min={today}
                onChange={(e) => {
                  setFrom(e.target.value);
                  if (to < e.target.value) setTo(e.target.value);
                }}
                required
              />
            </label>
            <label className="stack" style={{ gap: 4 }}>
              <span className="small">{t("ถึง")}</span>
              <input className="input" type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} required />
            </label>
          </div>
          <label className="stack" style={{ gap: 4 }}>
            <span className="small">{t("บอกลูกค้า (ไม่บังคับ)")}</span>
            <input className="input" value={note} maxLength={80} onChange={(e) => setNote(e.target.value)} placeholder={t("เช่น กลับบ้านช่วงปีใหม่")} />
          </label>
          <button className="sv2-btn primary" disabled={busy}>
            {t("บันทึกวันหยุด")}
          </button>
        </div>
      </form>
    </div>
  );
}
