import { useState } from "react";
import { api } from "@/lib/api.ts";
import type { OptGroup } from "@shared/menu.ts";

type DraftChoice = { id: string; name: string; price: string };
type DraftGroup = { id: string; name: string; required: boolean; max: string; choices: DraftChoice[] };

const rid = () => Math.random().toString(36).slice(2, 10);
const toDraft = (gs: OptGroup[]): DraftGroup[] =>
  gs.map((g) => ({
    id: g.id,
    name: g.name,
    required: g.min >= 1,
    max: String(g.max),
    choices: g.choices.map((c) => ({ id: c.id, name: c.name, price: String(c.price / 100) })),
  }));

const PRESETS: { label: string; group: () => DraftGroup }[] = [
  {
    label: "+ ขนาด (ธรรมดา/พิเศษ)",
    group: () => ({
      id: rid(),
      name: "ขนาด",
      required: true,
      max: "1",
      choices: [
        { id: rid(), name: "ธรรมดา", price: "0" },
        { id: rid(), name: "พิเศษ", price: "5" },
      ],
    }),
  },
  {
    label: "+ เพิ่มเติม (ท็อปปิ้ง)",
    group: () => ({ id: rid(), name: "เพิ่มเติม", required: false, max: "3", choices: [{ id: rid(), name: "ไข่ดาว", price: "10" }] }),
  },
];

/** แผงแก้ตัวเลือกของเมนู 1 รายการ */
export function OptionsEditor({ itemId, itemName, initial, onDone }: { itemId: string; itemName: string; initial: OptGroup[]; onDone: () => void }) {
  const [groups, setGroups] = useState<DraftGroup[]>(() => toDraft(initial));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const upd = (gi: number, patch: Partial<DraftGroup>) => setGroups(groups.map((g, i) => (i === gi ? { ...g, ...patch } : g)));
  const updC = (gi: number, ci: number, patch: Partial<DraftChoice>) =>
    upd(gi, { choices: groups[gi].choices.map((c, i) => (i === ci ? { ...c, ...patch } : c)) });

  async function save() {
    setError(null);
    const options = groups.map((g) => {
      const choices = g.choices.filter((c) => c.name.trim()).map((c) => ({ id: c.id, name: c.name.trim(), price: Math.round((Number(c.price) || 0) * 100) }));
      const max = g.required ? 1 : Math.max(1, Math.min(Number(g.max) || 1, choices.length || 1));
      return { id: g.id, name: g.name.trim(), min: g.required ? 1 : 0, max, choices };
    });
    if (options.some((g) => !g.name || !g.choices.length)) return setError("ทุกกลุ่มต้องมีชื่อ และมีตัวเลือกอย่างน้อย 1 อย่าง");
    setBusy(true);
    try {
      await api(`/shop/menu/items/${itemId}`, { method: "PATCH", json: { options } });
      onDone();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card stack" aria-label={`ตัวเลือกของ ${itemName}`}>
      <div className="row between">
        <h2>ตัวเลือก · {itemName}</h2>
        <button className="btn sm" onClick={onDone}>
          ปิด
        </button>
      </div>
      <p className="small muted" style={{ margin: 0 }}>
        "บังคับเลือก 1" ใช้กับขนาด (ราคาที่ใส่คือส่วนที่บวกจากราคาเมนู) · ไม่บังคับ ใช้กับท็อปปิ้ง
      </p>
      {groups.length === 0 && <span className="small muted">เมนูนี้ยังไม่มีตัวเลือก ลูกค้ากด + แล้วลงตะกร้าเลย</span>}
      {groups.map((g, gi) => (
        <fieldset key={g.id} className="stack" style={{ border: "1px solid var(--line)", borderRadius: 12, padding: 12, gap: 8 }}>
          <div className="row wrap" style={{ gap: 8 }}>
            <input
              className="input"
              style={{ flex: "1 1 140px" }}
              aria-label="ชื่อกลุ่ม"
              value={g.name}
              placeholder="เช่น ขนาด"
              onChange={(e) => upd(gi, { name: e.target.value })}
            />
            <label className="row small" style={{ gap: 6 }}>
              <input type="checkbox" checked={g.required} onChange={(e) => upd(gi, { required: e.target.checked })} />
              บังคับเลือก 1
            </label>
            {!g.required && (
              <label className="row small" style={{ gap: 6 }}>
                เลือกได้สูงสุด
                <input className="input sm" type="number" min="1" value={g.max} onChange={(e) => upd(gi, { max: e.target.value })} />
              </label>
            )}
            <button className="btn sm danger" onClick={() => setGroups(groups.filter((_, i) => i !== gi))}>
              ลบกลุ่ม
            </button>
          </div>
          {g.choices.map((c, ci) => (
            <div key={c.id} className="row" style={{ gap: 8 }}>
              <input className="input" aria-label="ชื่อตัวเลือก" value={c.name} placeholder="เช่น พิเศษ" onChange={(e) => updC(gi, ci, { name: e.target.value })} />
              <label className="row small" style={{ gap: 4, whiteSpace: "nowrap" }}>
                +฿
                <input
                  className="input sm"
                  type="number"
                  min="0"
                  step="0.5"
                  inputMode="decimal"
                  aria-label={`ราคาเพิ่ม ${c.name}`}
                  value={c.price}
                  onChange={(e) => updC(gi, ci, { price: e.target.value })}
                />
              </label>
              <button className="btn sm" aria-label={`ลบตัวเลือก ${c.name}`} onClick={() => upd(gi, { choices: g.choices.filter((_, i) => i !== ci) })}>
                ✕
              </button>
            </div>
          ))}
          <button
            className="btn sm"
            style={{ alignSelf: "flex-start" }}
            onClick={() => upd(gi, { choices: [...g.choices, { id: rid(), name: "", price: "0" }] })}
          >
            + เพิ่มตัวเลือก
          </button>
        </fieldset>
      ))}
      <div className="row wrap" style={{ gap: 8 }}>
        {PRESETS.map((p) => (
          <button key={p.label} className="btn sm" onClick={() => setGroups([...groups, p.group()])}>
            {p.label}
          </button>
        ))}
        <button
          className="btn sm"
          onClick={() => setGroups([...groups, { id: rid(), name: "", required: false, max: "1", choices: [{ id: rid(), name: "", price: "0" }] }])}
        >
          + กลุ่มว่าง
        </button>
      </div>
      {error && <div className="error">{error}</div>}
      <button className="btn primary" onClick={save} disabled={busy}>
        {busy ? "กำลังบันทึก…" : "บันทึกตัวเลือก"}
      </button>
    </section>
  );
}
