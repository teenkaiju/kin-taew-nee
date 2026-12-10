import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api.ts";
import { t } from "@/lib/i18n.ts";

type Item = { id: string; name: string; available: number };

/** ปุ่ม "หมด" แบบกดเดียวจากหน้าออเดอร์ (ไม่ต้องเข้าหน้าเมนู) */
export function SoldOutQuick() {
  const [items, setItems] = useState<Item[] | null>(null);
  const [open, setOpen] = useState(false);
  const load = useCallback(() => api<{ items: Item[] }>("/shop/menu").then((r) => setItems(r.items)), []);
  useEffect(() => {
    if (open && !items) load();
  }, [open, items, load]);
  const out = items?.filter((i) => !i.available).length ?? 0;

  async function toggle(i: Item) {
    setItems((list) => list?.map((x) => (x.id === i.id ? { ...x, available: x.available ? 0 : 1 } : x)) ?? null);
    try {
      await api(`/shop/menu/items/${i.id}`, { method: "PATCH", json: { available: !i.available } });
    } catch {
      load();
    }
  }

  return (
    <section className="card stack" style={{ gap: 8 }}>
      <button
        className="row between"
        style={{ border: 0, background: "none", padding: 0, font: "inherit", cursor: "pointer" }}
        onClick={() => setOpen(!open)}
        aria-expanded={open}
      >
        <strong>{t("ของหมด · กดเร็ว")}</strong>
        <span className="small muted">{open ? t("ซ่อน") : out ? t("หมดอยู่ {n} เมนู", { n: out }) : t("เปิดดู")}</span>
      </button>
      {open && (
        <div className="chips" style={{ flexWrap: "wrap" }}>
          {!items && <span className="small muted">{t("กำลังโหลด…")}</span>}
          {items?.map((i) => (
            <button
              key={i.id}
              className={`chip${i.available ? "" : " off"}`}
              aria-pressed={!i.available}
              onClick={() => toggle(i)}
              title={i.available ? t("กดเมื่อหมด") : t("กดเพื่อเปิดขาย")}
            >
              {i.available ? i.name : `${i.name} · ${t("หมด")}`}
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
