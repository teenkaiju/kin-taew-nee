import { useEffect, useRef, useState } from "react";
import { baht } from "../lib/api.ts";
import { describeChoices, type OptGroup } from "../lib/cart.ts";
import type { MenuItem } from "./ShopPage.tsx";

/** หน้าปรับแต่งเมนู (ขนาด / เพิ่มเติม / หมายเหตุ / จำนวน) */
export function ItemSheet({
  item,
  shopName,
  disabled,
  onClose,
  onAdd,
}: {
  item: MenuItem;
  shopName: string;
  disabled: boolean;
  onClose: () => void;
  onAdd: (choices: string[], note: string, qty: number) => void;
}) {
  const groups: OptGroup[] = item.options ?? [];
  // ค่าเริ่มต้น: กลุ่มบังคับเลือก 1 → เลือกตัวแรกไว้ให้
  const [picked, setPicked] = useState<string[]>(() =>
    groups.filter((g) => g.min >= 1 && g.max === 1).map((g) => `${g.id}:${g.choices[0].id}`)
  );
  const [note, setNote] = useState("");
  const [qty, setQty] = useState(1);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  const toggle = (g: OptGroup, cid: string) => {
    const k = `${g.id}:${cid}`;
    if (g.max === 1) return setPicked([...picked.filter((p) => !p.startsWith(g.id + ":")), k]);
    if (picked.includes(k)) return setPicked(picked.filter((p) => p !== k));
    if (picked.filter((p) => p.startsWith(g.id + ":")).length >= g.max) return;
    setPicked([...picked, k]);
  };
  const missing = groups.find((g) => picked.filter((p) => p.startsWith(g.id + ":")).length < g.min);
  const { extra } = describeChoices(groups, picked);
  const unit = item.price + extra;
  const minPrice = item.price + groups.reduce((s, g) => s + (g.min >= 1 ? Math.min(...g.choices.map((c) => c.price)) : 0), 0);

  return (
    <div className="sheet" role="dialog" aria-modal="true" aria-label={`ปรับแต่ง ${item.name}`}>
      <div className="sheet-body">
        <div className="cover-wrap">
          <div className="cover" style={{ height: 180 }}>
            {item.image_url ? <img src={item.image_url} alt={item.name} /> : item.name.slice(0, 1)}
          </div>
          <button ref={closeRef} className="back" aria-label="ปิด กลับไปหน้าเมนูร้าน" onClick={onClose} style={{ border: 0 }}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>
        <div className="stack" style={{ padding: 16, gap: 18 }}>
          <div className="stack" style={{ gap: 4 }}>
            <h1 style={{ margin: 0, fontSize: 22 }}>{item.name}</h1>
            <span className="small muted">
              {shopName} · เริ่มต้น {baht(minPrice)}
            </span>
            {item.description && <span className="small muted">{item.description}</span>}
          </div>

          {groups.map((g) => {
            const single = g.max === 1;
            const base = single && g.min >= 1;
            return (
              <fieldset key={g.id} className="opt-group">
                <legend>
                  <span>{g.name}</span>
                  <span className="small muted">{g.min >= 1 ? (single ? "เลือก 1" : `เลือก ${g.min}–${g.max}`) : single ? "ไม่บังคับ" : `ไม่บังคับ · สูงสุด ${g.max}`}</span>
                </legend>
                {g.choices.map((c) => {
                  const k = `${g.id}:${c.id}`;
                  const on = picked.includes(k);
                  return (
                    <label key={c.id} className={`option${on ? " on" : ""}`}>
                      <input
                        type={single ? "radio" : "checkbox"}
                        name={`g-${g.id}`}
                        checked={on}
                        onChange={() => toggle(g, c.id)}
                        className="sr-only"
                      />
                      <span className={single ? "dot" : "box"} aria-hidden="true" />
                      <span className="spacer">{c.name}</span>
                      <span className="small">{base ? baht(item.price + c.price) : c.price ? `+${baht(c.price)}` : "ฟรี"}</span>
                    </label>
                  );
                })}
              </fieldset>
            );
          })}

          <label className="stack" style={{ gap: 6 }}>
            <span style={{ fontWeight: 600 }}>หมายเหตุถึงร้าน</span>
            <input className="input" maxLength={100} placeholder="เช่น ไม่ใส่ผัก แยกน้ำจิ้ม" value={note} onChange={(e) => setNote(e.target.value)} />
          </label>
        </div>
      </div>
      <div className="bottom-bar row" style={{ gap: 12 }}>
        <div className="stepper">
          <button aria-label="ลดจำนวน" onClick={() => setQty(Math.max(1, qty - 1))} disabled={qty <= 1}>
            −
          </button>
          <span aria-live="polite">{qty}</span>
          <button aria-label="เพิ่มจำนวน" onClick={() => setQty(Math.min(20, qty + 1))}>
            +
          </button>
        </div>
        <button
          className="btn primary spacer"
          style={{ height: 50, justifyContent: "space-between", padding: "0 16px" }}
          disabled={disabled || !!missing}
          onClick={() => onAdd(picked, note, qty)}
        >
          <span>{disabled ? "ร้านปิดอยู่" : missing ? `เลือก${missing.name}ก่อน` : "ใส่ตะกร้า"}</span>
          <span>{baht(unit * qty)}</span>
        </button>
      </div>
    </div>
  );
}
