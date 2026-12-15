/**
 * ตั้งค่า · แชท (แคนวาส "ร้าน · ตั้งค่าข้อความด่วน") — เจ้าของร้านเท่านั้น
 * ข้อความด่วนกดส่งได้ทันทีในห้องแชท เรียงตามที่จัดไว้ สูงสุด 8 · ตอบอัตโนมัติเมื่อร้านปิด (ชั่วโมงละครั้งต่อออเดอร์)
 */
import { useEffect, useState } from "react";
import { api } from "@/lib/api.ts";
import { t } from "@/lib/i18n.ts";
import { toast } from "@/lib/motion.tsx";
import { kcIcon } from "@/components/ChatPanel.tsx";

type Settings = { quick: string[]; auto_reply: string | null; defaults: string[]; max: number };
const AUTO_SAMPLE = "ร้านปิดแล้ว จะตอบพรุ่งนี้ 10:00 นะคะ";

export function ChatSettings({ onClose }: { onClose: () => void }) {
  const [data, setData] = useState<Settings | null>(null);
  const [quick, setQuick] = useState<string[]>([]);
  const [draft, setDraft] = useState("");
  const [autoOn, setAutoOn] = useState(false);
  const [auto, setAuto] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<Settings>("/shop/chat-settings")
      .then((r) => {
        setData(r);
        setQuick(r.quick);
        setAutoOn(!!r.auto_reply);
        setAuto(r.auto_reply ?? t(AUTO_SAMPLE));
      })
      .catch((e) => setError(t(e.message)));
  }, []);

  const max = data?.max ?? 8;
  const move = (i: number, d: -1 | 1) =>
    setQuick((l) => {
      const n = [...l];
      [n[i], n[i + d]] = [n[i + d], n[i]];
      return n;
    });
  function add() {
    const v = draft.trim();
    if (!v || quick.length >= max || quick.includes(v)) return;
    setQuick([...quick, v]);
    setDraft("");
  }
  async function save() {
    setBusy(true);
    setError(null);
    try {
      await api("/shop/chat-settings", { method: "PUT", json: { quick, auto_reply: autoOn ? auto : null } });
      toast(t("บันทึกการตั้งค่าแชทแล้ว"));
      onClose();
    } catch (e: any) {
      setError(t(e.message));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="kc-settings" aria-labelledby="kc-settings-h">
      <header className="shop-chat-head">
        <button type="button" className="kc-icon-btn" aria-label={t("กลับไปแชท")} onClick={onClose}>
          {kcIcon("back", 22)}
        </button>
        <span className="stack" style={{ gap: 0, minWidth: 0 }}>
          <strong id="kc-settings-h">{t("ข้อความด่วน")}</strong>
          <span className="small muted">{t("ตั้งค่า · แชท")}</span>
        </span>
      </header>
      {!data ? (
        error ? (
          <p className="kc-err" role="alert">
            {error}
          </p>
        ) : (
          <div className="kc-sk" style={{ margin: 16, width: "60%" }} aria-label={t("กำลังโหลด")} />
        )
      ) : (
        <div className="kc-settings-body">
          <p className="small muted">{t("ข้อความที่กดส่งได้ทันทีในห้องแชท เรียงตามที่จัดไว้ สูงสุด {0} ข้อความ", { 0: max })}</p>
          <ol className="kc-qlist">
            {quick.map((q, i) => (
              <li key={q}>
                <span className="txt">{q}</span>
                <button type="button" className="kc-icon-btn" disabled={i === 0} aria-label={t("เลื่อนขึ้น: {0}", { 0: q })} onClick={() => move(i, -1)}>
                  ↑
                </button>
                <button
                  type="button"
                  className="kc-icon-btn"
                  disabled={i === quick.length - 1}
                  aria-label={t("เลื่อนลง: {0}", { 0: q })}
                  onClick={() => move(i, 1)}
                >
                  ↓
                </button>
                <button
                  type="button"
                  className="kc-icon-btn"
                  disabled={quick.length <= 1}
                  aria-label={t("ลบ: {0}", { 0: q })}
                  onClick={() => setQuick(quick.filter((x) => x !== q))}
                >
                  {kcIcon("close", 18)}
                </button>
              </li>
            ))}
          </ol>
          <form
            className="kc-qadd"
            onSubmit={(e) => {
              e.preventDefault();
              add();
            }}
          >
            <label className="sr-only" htmlFor="kc-qnew">
              {t("เพิ่มข้อความใหม่")}
            </label>
            <input
              id="kc-qnew"
              className="kc-input"
              value={draft}
              maxLength={60}
              disabled={quick.length >= max}
              placeholder={quick.length >= max ? t("ครบ {0} ข้อความแล้ว", { 0: max }) : t("เพิ่มข้อความใหม่")}
              onChange={(e) => setDraft(e.target.value)}
            />
            <button type="submit" className="kc-btn" disabled={!draft.trim() || quick.length >= max}>
              {kcIcon("plus", 18)}
              {t("เพิ่มข้อความด่วน")}
            </button>
          </form>
          <button type="button" className="kc-btn sm" onClick={() => setQuick(data.defaults)}>
            {t("ใช้ชุดเริ่มต้น")}
          </button>

          <div className="kc-auto">
            <label className="kc-auto-row">
              <input type="checkbox" checked={autoOn} onChange={(e) => setAutoOn(e.target.checked)} />
              <span>
                <strong>{t("ตอบอัตโนมัติเมื่อร้านปิด")}</strong>
                <small>{t("ลูกค้าทักตอนร้านปิด ระบบตอบให้ ชั่วโมงละครั้งต่อออเดอร์")}</small>
              </span>
            </label>
            {autoOn && (
              <>
                <label className="sr-only" htmlFor="kc-auto-text">
                  {t("ข้อความตอบอัตโนมัติ")}
                </label>
                <textarea id="kc-auto-text" className="kc-input" rows={2} maxLength={200} value={auto} onChange={(e) => setAuto(e.target.value)} />
              </>
            )}
          </div>
          {error && (
            <p className="kc-err" role="alert">
              {error}
            </p>
          )}
          <button type="button" className="kc-btn primary" disabled={busy || !quick.length || (autoOn && !auto.trim())} onClick={save}>
            {busy ? t("กำลังบันทึก…") : t("บันทึก")}
          </button>
        </div>
      )}
    </section>
  );
}
