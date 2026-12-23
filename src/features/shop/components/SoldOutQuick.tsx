import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api.ts";
import { fetchRecent, last } from "@/lib/recent.ts";
import { t } from "@/lib/i18n.ts";

type Item = { id: string; name: string; available: number };
type Ing = { id: string; name: string; available: number };

/** ปุ่ม "หมด" แบบกดเดียวจากหน้าออเดอร์ (ไม่ต้องเข้าหน้าเมนู) */
export function SoldOutQuick({ defaultOpen = false }: { defaultOpen?: boolean } = {}) {
  const [items, setItems] = useState<Item[] | null>(() => (defaultOpen ? (last<{ items: Item[] }>("/shop/menu")?.items ?? null) : null));
  const [ings, setIngs] = useState<Ing[]>(() => (defaultOpen ? (last<{ ingredients?: Ing[] }>("/shop/menu")?.ingredients ?? []) : []));
  const [open, setOpen] = useState(defaultOpen);
  const load = useCallback(
    () =>
      fetchRecent<{ items: Item[]; ingredients: Ing[] }>("/shop/menu").then((r) => {
        setItems(r.items);
        setIngs(r.ingredients ?? []);
      }),
    []
  );
  useEffect(() => {
    if (open) load().catch(() => {});
  }, [open, load]);
  const out = (items?.filter((i) => !i.available).length ?? 0) + ings.filter((x) => !x.available).length;

  async function toggleIng(x: Ing) {
    setIngs((list) => list.map((y) => (y.id === x.id ? { ...y, available: y.available ? 0 : 1 } : y)));
    try {
      await api(`/shop/ingredients/${x.id}`, { method: "PATCH", json: { available: !x.available } });
    } catch {
      load();
    }
  }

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
        <span className="small muted">{open ? t("ซ่อน") : out ? t("หมดอยู่ {n} รายการ", { n: out }) : t("เปิดดู")}</span>
      </button>
      {open && ings.length > 0 && (
        <>
          <span className="small muted">{t("วัตถุดิบ (หมดแล้วเมนู/ตัวเลือกที่ผูกไว้หมดตาม)")}</span>
          <div className="chips" style={{ flexWrap: "wrap" }}>
            {ings.map((x) => (
              <button key={x.id} className={`chip${x.available ? "" : " off"}`} aria-pressed={!x.available} onClick={() => toggleIng(x)}>
                {x.available ? x.name : `${x.name} · ${t("หมด")}`}
              </button>
            ))}
          </div>
          <span className="small muted">{t("เมนู")}</span>
        </>
      )}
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
