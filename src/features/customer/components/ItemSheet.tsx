import { useEffect, useRef, useState, type ReactNode } from "react";
import { baht } from "@/lib/api.ts";
import { describeChoices, type OptGroup } from "@shared/menu.ts";
import type { MenuItem } from "@/features/customer/pages/ShopPage.tsx";
import { t } from "@/lib/i18n.ts";
import { SoftPrice } from "@/lib/transitions.tsx";
import { reducedMotion } from "@/lib/motion.tsx";
import { initialOf } from "@/lib/initial.ts";
import { PhIcon } from "@/features/customer/phone/kit.tsx";

/** หน้าปรับแต่งเมนู (ขนาด / เพิ่มเติม / หมายเหตุ / จำนวน) */
export function ItemSheet({
  item,
  shopName,
  disabled,
  onClose,
  onAdd,
  quick,
  fav,
}: {
  item: MenuItem;
  shopName: string;
  disabled: boolean;
  onClose: () => void;
  onAdd: (choices: string[], note: string, qty: number) => void;
  /** คำที่บอกร้านบ่อย (มือถือ) · แตะแล้วไปอยู่ในหมายเหตุ */
  quick?: string[];
  /** ปุ่มเมนูโปรดข้างชื่อ */
  fav?: ReactNode;
}) {
  const groups: OptGroup[] = item.options ?? [];
  // ค่าเริ่มต้น: กลุ่มบังคับเลือก 1 → เลือกตัวแรกไว้ให้
  // (ข้ามตัวเลือกที่หมด · มือถือให้ลูกค้าเลือกเองทุกกลุ่ม ไม่เลือกให้)
  const [picked, setPicked] = useState<string[]>(() =>
    (quick ? [] : groups)
      .filter((g) => g.min >= 1 && g.max === 1)
      .flatMap((g) => {
        const first = g.choices.find((c) => !c.sold_out);
        return first ? [`${g.id}:${first.id}`] : [];
      })
  );
  const [note, setNote] = useState("");
  const [said, setSaid] = useState<string[]>([]);
  const words = [...said.map((w) => t(w)), note.trim()].filter(Boolean).join(" ").slice(0, 100);
  const [qty, setQty] = useState(1);
  const closeRef = useRef<HTMLButtonElement>(null);
  // ปิดชีต = ลงล่าง 250ms (ฉากหลังจางพร้อมกัน) แล้วค่อยถอดออก
  const [leaving, setLeaving] = useState(false);
  const left = useRef(false);
  const leave = (then: () => void) => {
    if (left.current) return;
    left.current = true;
    setLeaving(true);
    setTimeout(then, reducedMotion() ? 120 : 250);
  };
  const close = () => leave(onClose);

  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  const toggle = (g: OptGroup, cid: string) => {
    if (g.choices.find((c) => c.id === cid)?.sold_out) return;
    const k = `${g.id}:${cid}`;
    // กลุ่มไม่บังคับ: แตะซ้ำ = เอาออก
    if (picked.includes(k) && g.min < 1) return setPicked(picked.filter((p) => p !== k));
    if (g.max === 1) return setPicked([...picked.filter((p) => !p.startsWith(g.id + ":")), k]);
    if (picked.includes(k)) return setPicked(picked.filter((p) => p !== k));
    if (picked.filter((p) => p.startsWith(g.id + ":")).length >= g.max) return;
    setPicked([...picked, k]);
  };
  const missing = groups.find((g) => picked.filter((p) => p.startsWith(g.id + ":")).length < g.min);
  const { extra } = describeChoices(groups, picked);
  const unit = item.price + extra;
  const minPrice =
    item.price +
    groups.reduce(
      (s, g) => s + (g.min >= 1 ? Math.min(...g.choices.filter((c) => !c.sold_out).map((c) => c.price), Math.max(...g.choices.map((c) => c.price))) : 0),
      0
    );

  return (
    <>
      <div className={`sheet-backdrop${leaving ? " leaving" : ""}`} onClick={close} aria-hidden="true" />
      <div
        className={`sheet item-sheet${quick ? " full" : ""}${item.image_url ? "" : " plain"}${leaving ? " leaving" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-label={t("ปรับแต่ง {0}", { 0: item.name })}
      >
        <div className="sheet-body">
          <div className="cover-wrap">
            {(item.image_url || !quick) && (
              <div className="cover" style={{ height: 180 }}>
                {item.image_url ? <img src={item.image_url} alt={item.name} /> : initialOf(item.name)}
              </div>
            )}
            <button ref={closeRef} className="back" aria-label={t("ปิด กลับไปหน้าเมนูร้าน")} onClick={close} style={{ border: 0 }}>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
          </div>
          <div className="stack" style={{ padding: 16, gap: 16 }}>
            <div className="stack" style={{ gap: 2 }}>
              <div className="row between" style={{ gap: 8 }}>
                <h1 style={{ margin: 0, fontSize: 22 }}>{item.name}</h1>
                {fav}
              </div>
              {item.description && quick && <span className="small muted">{item.description}</span>}
              {quick ? (
                <strong className="price">{baht(item.price)}</strong>
              ) : (
                <span className="small muted">
                  {shopName} {t("· เริ่มต้น")} {baht(minPrice)}
                </span>
              )}
              {item.description && !quick && <span className="small muted">{item.description}</span>}
            </div>

            {groups.map((g) => {
              // วงกลม = ต้องเลือก เลือกได้อย่างเดียว · สี่เหลี่ยม = ติ๊กได้ตามที่ร้านตั้ง (เจ้าของสั่ง 1 ม.ค. 2570)
              const single = g.max === 1 && g.min >= 1;
              const base = single && !quick;
              const done = picked.filter((p) => p.startsWith(g.id + ":")).length >= g.min;
              return (
                <fieldset key={g.id} className="opt-group">
                  <legend>
                    <span className="opt-group-name">{g.name}</span>
                    {quick && g.min >= 1 && (done ? <PhIcon name="check" size={16} width={2.6} /> : <span className="must">{t("ต้องเลือก")}</span>)}
                    <span className="pill">
                      {g.min >= 1
                        ? single
                          ? t("เลือก 1 อย่าง")
                          : g.min === g.max
                            ? t("เลือก {n} อย่าง", { n: g.min })
                            : t("เลือก {0} ถึง {1} อย่าง", { 0: g.min, 1: g.max })
                        : g.max === 1
                          ? t("ไม่บังคับ")
                          : t("ไม่บังคับ เลือกได้ถึง {n} อย่าง", { n: g.max })}
                    </span>
                  </legend>
                  {g.choices.map((c) => {
                    const k = `${g.id}:${c.id}`;
                    const on = picked.includes(k);
                    return (
                      <label key={c.id} className={`option${single ? "" : " opt-plain"}${on ? " on" : ""}${c.sold_out ? " off" : ""}`}>
                        <input
                          type={single ? "radio" : "checkbox"}
                          name={`g-${g.id}`}
                          checked={on}
                          disabled={c.sold_out}
                          onChange={() => toggle(g, c.id)}
                          className="sr-only"
                        />
                        <span className={single ? "dot" : "box"} aria-hidden="true" />
                        <span className="spacer">{c.name}</span>
                        {c.sold_out ? (
                          <span className="badge">{t("หมด")}</span>
                        ) : (
                          <span className="opt-price">{base ? baht(item.price + c.price) : c.price ? `+${baht(c.price)}` : quick ? "" : t("ฟรี")}</span>
                        )}
                      </label>
                    );
                  })}
                </fieldset>
              );
            })}

            {quick ? (
              <div className="opt-group note">
                <strong className="opt-group-name">{t("บอกร้านเพิ่ม")}</strong>
                <span className="pill">{t("ไม่บังคับ")}</span>
                <div className="ph-chips" role="group" aria-label={t("บอกร้าน")}>
                  {quick.map((w) => (
                    <button
                      key={w}
                      type="button"
                      aria-pressed={said.includes(w)}
                      onClick={() => setSaid((x) => (x.includes(w) ? x.filter((y) => y !== w) : [...x, w]))}
                    >
                      {t(w)}
                    </button>
                  ))}
                </div>
                <input
                  className="input"
                  maxLength={100}
                  aria-label={t("บอกร้านเพิ่ม")}
                  placeholder={t("พิมพ์ถึงร้าน")}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                />
              </div>
            ) : (
              <label className="field">
                {t("หมายเหตุถึงร้าน")}
                <input className="input" maxLength={100} placeholder={t("เช่น ไม่เอาแตงกวา น้ำจิ้มแยก")} value={note} onChange={(e) => setNote(e.target.value)} />
              </label>
            )}
          </div>
        </div>
        <div className="bottom-bar row" style={{ gap: 12 }}>
          <div className="stepper round">
            <button aria-label={t("ลดจำนวน")} onClick={() => setQty(Math.max(1, qty - 1))} disabled={qty <= 1}>
              −
            </button>
            <span aria-live="polite">{qty}</span>
            <button aria-label={t("เพิ่มจำนวน")} onClick={() => setQty(Math.min(20, qty + 1))}>
              +
            </button>
          </div>
          <button
            className="btn primary"
            style={{ flex: 1, height: 52, borderRadius: 12, justifyContent: "space-between", padding: "0 16px" }}
            disabled={disabled || !!missing}
            onClick={() => leave(() => onAdd(picked, quick ? words : note, qty))}
          >
            <span>{disabled ? (item.available ? t("ร้านปิดอยู่") : t("วันนี้หมดแล้ว")) : missing ? t("เลือก{0}ก่อน", { 0: missing.name }) : t("ใส่ตะกร้า")}</span>
            <SoftPrice value={unit * qty} />
          </button>
        </div>
      </div>
    </>
  );
}
