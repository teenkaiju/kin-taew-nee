import { useEffect, useRef, useState, type ReactNode } from "react";
import { t } from "@/lib/i18n.ts";

/**
 * หน้าต่างยืนยันของแอปร้าน (แทน confirm/prompt ของเบราว์เซอร์ ตามแคนวาส ShopV2)
 * เรียก shopAsk({...}) จากหน้าไหนก็ได้ → คืน { reason } เมื่อกดยืนยัน หรือ null เมื่อกดยกเลิก/ปิด
 * reason = ช่องข้อความ (required = ต้องพิมพ์ก่อนกดยืนยันได้) · presets = ปุ่มเหตุผลสำเร็จรูป แตะแล้วเติมในช่อง
 */
export type ShopAskOptions = {
  title: string;
  body?: ReactNode;
  ok: string;
  cancel?: string;
  danger?: boolean;
  reason?: { label: string; value?: string; placeholder?: string; required?: boolean; presets?: string[] };
  /** ติ๊กเลือกหลายข้อ (เช่น เมนูที่หมด) · showWhen = แสดงเฉพาะเมื่อเหตุผลตรงกับค่านี้ */
  picks?: { label: string; items: { id: string; label: string }[]; showWhen?: string };
};

export type ShopAskResult = { reason: string; picked: string[] };
type Pending = ShopAskOptions & { resolve: (r: ShopAskResult | null) => void };
let setPending: ((p: Pending | null) => void) | null = null;

export function shopAsk(opts: ShopAskOptions): Promise<ShopAskResult | null> {
  return new Promise((resolve) => {
    if (!setPending) return resolve(null);
    setPending({ ...opts, resolve });
  });
}

/** วางครั้งเดียวในโครงหน้าร้าน */
export function ShopAskHost() {
  const [p, setP] = useState<Pending | null>(null);
  const [reason, setReason] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const box = useRef<HTMLDivElement>(null);
  const back = useRef<HTMLElement | null>(null);

  useEffect(() => {
    setPending = (next) => {
      back.current = document.activeElement as HTMLElement | null;
      setReason(next?.reason?.value ?? "");
      setPicked([]);
      setP(next);
    };
    return () => {
      setPending = null;
    };
  }, []);

  useEffect(() => {
    if (!p) return;
    box.current?.querySelector<HTMLElement>("textarea, button.sv2-ask-ok")?.focus();
  }, [p]);

  if (!p) return null;
  const blocked = !!p.reason?.required && !reason.trim();
  const showPicks = !!p.picks?.items.length && (!p.picks.showWhen || reason.trim() === p.picks.showWhen);
  const close = (r: ShopAskResult | null) => {
    p.resolve(r);
    setP(null);
    back.current?.focus?.();
  };

  return (
    <div className="sv2-veil" onMouseDown={(e) => e.target === e.currentTarget && close(null)}>
      <div
        ref={box}
        className="sv2-ask"
        role="dialog"
        aria-modal="true"
        aria-labelledby="sv2-ask-h"
        onKeyDown={(e) => {
          if (e.key === "Escape") close(null);
          if (e.key !== "Tab") return;
          const els = [...(box.current?.querySelectorAll<HTMLElement>("button, textarea, input") ?? [])];
          if (!els.length) return;
          const [a, z] = [els[0], els[els.length - 1]];
          if (e.shiftKey && document.activeElement === a) (e.preventDefault(), z.focus());
          else if (!e.shiftKey && document.activeElement === z) (e.preventDefault(), a.focus());
        }}
      >
        <h2 id="sv2-ask-h">{p.title}</h2>
        {p.body && <div className="sv2-ask-body">{p.body}</div>}
        {p.reason && (
          <div className="sv2-ask-field">
            <label htmlFor="sv2-ask-r">{p.reason.label}</label>
            {p.reason.presets && (
              <div className="sv2-chips" role="group" aria-label={t("เหตุผล")}>
                {p.reason.presets.map((x) => (
                  <button key={x} type="button" aria-pressed={reason === x} onClick={() => setReason(x)}>
                    {x}
                  </button>
                ))}
              </div>
            )}
            <textarea id="sv2-ask-r" rows={2} value={reason} placeholder={p.reason.placeholder} onChange={(e) => setReason(e.target.value)} />
          </div>
        )}
        {showPicks && p.picks && (
          <fieldset className="sv2-ask-field sv2-ask-picks">
            <legend>{p.picks.label}</legend>
            {p.picks.items.map((it) => (
              <label key={it.id} className="sv2-ask-pick">
                <input
                  type="checkbox"
                  checked={picked.includes(it.id)}
                  onChange={(e) => setPicked((cur) => (e.target.checked ? [...cur, it.id] : cur.filter((x) => x !== it.id)))}
                />
                <span>{it.label}</span>
              </label>
            ))}
          </fieldset>
        )}
        <div className="sv2-ask-actions">
          <button
            className={`sv2-btn ${p.danger ? "danger-solid" : "primary"} sv2-ask-ok`}
            aria-disabled={blocked || undefined}
            onClick={() => !blocked && close({ reason: reason.trim(), picked: showPicks ? picked : [] })}
          >
            {p.ok}
          </button>
          <button className="sv2-btn" onClick={() => close(null)}>
            {p.cancel ?? t("ยกเลิก")}
          </button>
        </div>
        {blocked && <span className="sv2-ask-hint">{t("ใส่เหตุผลก่อน แล้วปุ่มยืนยันจะกดได้")}</span>}
      </div>
    </div>
  );
}
