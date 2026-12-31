/** ร้าน: ใส่จำนวนเงินแล้วส่ง QR ให้ลูกค้าจ่ายในแชท (#211) · มือถือเต็มจอ จอกว้างเป็นกล่องกลางจอ · พิมพ์จากคีย์บอร์ดได้ */
import { useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { kcIcon } from "@/components/kc-icons.tsx";
import { api, baht } from "@/lib/api.ts";
import { haptic } from "@/lib/haptics.ts";
import { t } from "@/lib/i18n.ts";
import { PAD_KEYS, press, satangOf, type PadKey } from "@/lib/money-pad.ts";

/** ตรงกับเซิร์ฟเวอร์ (CHARGE_MIN CHARGE_MAX) */
const MIN = 100;
const MAX = 50000;

export function ChargeSheet({
  orderId,
  who,
  code,
  note: first = "",
  onSent,
  onClose,
}: {
  orderId: string;
  who: string;
  code: string;
  note?: string;
  onSent: () => void;
  onClose: () => void;
}) {
  const box = useRef<HTMLDialogElement>(null);
  const [text, setText] = useState("");
  const [note, setNote] = useState(first);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  useLayoutEffect(() => box.current?.showModal(), []);
  const amount = satangOf(text);
  const over = amount > MAX;
  const ok = amount >= MIN && !over;
  const tap = (k: PadKey) => {
    haptic("select");
    setErr("");
    setText((v) => press(v, k));
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if ((e.target as Element).tagName === "INPUT") return;
    const k = e.key === "Backspace" ? "back" : e.key === "," ? "." : e.key;
    if (!(PAD_KEYS as readonly string[]).includes(k)) return;
    e.preventDefault();
    tap(k as PadKey);
  };
  async function send() {
    if (!ok || busy) return;
    setBusy(true);
    setErr("");
    try {
      await api(`/orders/${orderId}/charges`, { method: "POST", json: { amount, note: note.trim() } });
      haptic("success");
      onSent();
      box.current?.close();
    } catch (e: any) {
      haptic("warning");
      setErr(t(e.message));
    } finally {
      setBusy(false);
    }
  }
  return (
    <dialog ref={box} className="kc-charge" aria-labelledby="kc-charge-h" onClose={onClose} onKeyDown={onKeyDown}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
      >
        <header>
          <button type="button" className="kc-icon-btn" aria-label={t("ปิด")} onClick={() => box.current?.close()}>
            {kcIcon("close", 22)}
          </button>
          <h2 id="kc-charge-h">{t("เก็บเงินเพิ่ม")}</h2>
        </header>
        <div className="sum">
          <span>{t("{0} · ออเดอร์ #{1}", { 0: who, 1: code })}</span>
          <strong aria-live="polite">{text || "0"}฿</strong>
          <span className="bad" role="alert">
            {over ? t("เก็บได้ไม่เกิน {0} ต่อครั้ง", { 0: baht(MAX) }) : err}
          </span>
        </div>
        <label className="fld">
          <b>{t("หมายเหตุ (ไม่ใส่ก็ได้)")}</b>
          <input className="input" value={note} maxLength={140} placeholder={t("เช่น ค่าส่งเพิ่ม")} onChange={(e) => setNote(e.target.value)} />
        </label>
        <div className="pad" role="group" aria-label={t("จำนวนเงิน")}>
          {PAD_KEYS.map((k) => (
            <button key={k} type="button" aria-label={k === "back" ? t("ลบตัวท้าย") : k === "." ? t("จุดทศนิยม") : undefined} onClick={() => tap(k)}>
              {k === "back" ? kcIcon("erase", 24) : k}
            </button>
          ))}
        </div>
        <button type="submit" className="kc-btn primary" disabled={!ok || busy}>
          {ok ? t("ส่ง QR {0} ในแชท", { 0: baht(amount) }) : t("ส่ง QR ในแชท")}
        </button>
      </form>
    </dialog>
  );
}
