import { useEffect, useRef, useState, type ReactNode } from "react";
import { t } from "@/lib/i18n.ts";

/**
 * หน้าต่างยืนยันของแอดมิน (แทน confirm/prompt ของเบราว์เซอร์ ตามแคนวาส AdminV2)
 * เรียก ask({...}) ได้จากทุกหน้า → คืน { reason } เมื่อกดยืนยัน หรือ null เมื่อยกเลิก
 * reason = ต้องพิมพ์เหตุผลก่อนกดยืนยันได้ (ร้าน/ลูกค้าจะเห็นข้อความนี้)
 * choice = ตัวเลือกติ๊กเพิ่ม (เช่น คืน Token ให้ร้านด้วย) ค่ากลับมาใน checked
 */
export type AskOptions = {
  title: string;
  body?: ReactNode;
  ok: string;
  danger?: boolean;
  reason?: { label: string; value?: string; required?: boolean };
  choice?: { label: string; value?: boolean };
};
export type AskResult = { reason: string; checked: boolean };

type Pending = AskOptions & { resolve: (r: AskResult | null) => void };
let setPending: ((p: Pending | null) => void) | null = null;

export function ask(opts: AskOptions): Promise<AskResult | null> {
  return new Promise((resolve) => {
    if (!setPending) return resolve(null);
    setPending({ ...opts, resolve });
  });
}

/** วางครั้งเดียวในโครงหน้าแอดมิน */
export function AskHost() {
  const [p, setP] = useState<Pending | null>(null);
  const [reason, setReason] = useState("");
  const [checked, setChecked] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const back = useRef<HTMLElement | null>(null);

  useEffect(() => {
    setPending = (next) => {
      back.current = document.activeElement as HTMLElement | null;
      setReason(next?.reason?.value ?? "");
      setChecked(!!next?.choice?.value);
      setP(next);
    };
    return () => {
      setPending = null;
    };
  }, []);

  useEffect(() => {
    if (!p) return;
    const first = box.current?.querySelector<HTMLElement>("textarea, button.adm-ask-ok");
    first?.focus();
  }, [p]);

  if (!p) return null;
  const needReason = !!p.reason && p.reason.required !== false;
  const blocked = needReason && !reason.trim();
  const close = (r: AskResult | null) => {
    p.resolve(r);
    setP(null);
    back.current?.focus?.();
  };

  return (
    <div className="adm-ask-veil" onMouseDown={(e) => e.target === e.currentTarget && close(null)}>
      <div
        ref={box}
        className="adm-ask"
        role="dialog"
        aria-modal="true"
        aria-labelledby="adm-ask-h"
        onKeyDown={(e) => {
          if (e.key === "Escape") close(null);
          if (e.key !== "Tab") return;
          const els = [...(box.current?.querySelectorAll<HTMLElement>("button, textarea, input") ?? [])].filter((x) => !x.hasAttribute("disabled"));
          if (!els.length) return;
          const [a, z] = [els[0], els[els.length - 1]];
          if (e.shiftKey && document.activeElement === a) (e.preventDefault(), z.focus());
          else if (!e.shiftKey && document.activeElement === z) (e.preventDefault(), a.focus());
        }}
      >
        <h2 id="adm-ask-h">{p.title}</h2>
        {p.body && <div className="adm-ask-body">{p.body}</div>}
        {p.reason && (
          <label className="adm-ask-field">
            <span>{p.reason.label}</span>
            <textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} />
          </label>
        )}
        {p.choice && (
          <label className="adm-ask-choice">
            <input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} />
            <span>{p.choice.label}</span>
          </label>
        )}
        <div className="adm-ask-actions">
          <button className="btn" onClick={() => close(null)}>
            {t("ยกเลิก")}
          </button>
          <button
            className={`btn adm-ask-ok ${p.danger ? "danger" : "primary"}`}
            aria-disabled={blocked || undefined}
            onClick={() => !blocked && close({ reason: reason.trim(), checked })}
          >
            {p.ok}
          </button>
        </div>
        {blocked && <span className="adm-ask-hint">{t("ใส่เหตุผลก่อน แล้วปุ่มยืนยันจะกดได้")}</span>}
      </div>
    </div>
  );
}
