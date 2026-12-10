import { useState, type FormEvent } from "react";
import { api } from "@/lib/api.ts";
import type { OptGroup } from "@shared/menu.ts";
import type { Ingredient } from "@/features/shop/components/OptionsEditor.tsx";
import { t } from "@/lib/i18n.ts";

type ItemLite = { id: string; name: string; ingredients?: string[]; options: OptGroup[] };

/** ใช้ที่ไหนบ้าง: เมนูที่ผูกเป็นวัตถุดิบหลัก + ตัวเลือกที่ผูกไว้ */
export function ingredientUsage(id: string, items: ItemLite[]) {
  const menus = items.filter((i) => i.ingredients?.includes(id)).map((i) => i.name);
  const choices: string[] = [];
  for (const i of items) for (const g of i.options) for (const c of g.choices) if (c.ingredients?.includes(id)) choices.push(`${i.name} · ${c.name}`);
  return { menus, choices };
}

/** แท็บ "วัตถุดิบ": เพิ่ม/ลบ และกด หมด/มีของ ครั้งเดียว เมนูและตัวเลือกที่ผูกไว้หมดตาม */
export function IngredientsPanel({ ingredients, items, run }: { ingredients: Ingredient[]; items: ItemLite[]; run: (fn: () => Promise<unknown>) => void }) {
  const [name, setName] = useState("");

  function add(e: FormEvent) {
    e.preventDefault();
    run(async () => {
      await api("/shop/ingredients", { method: "POST", json: { name } });
      setName("");
    });
  }

  return (
    <div className="stack" style={{ gap: 12 }}>
      <p className="small muted" style={{ margin: 0 }}>
        {t('กด "หมด" ครั้งเดียว → ทุกเมนู/ตัวเลือกที่ใช้วัตถุดิบนี้หมดตามทันที · กด "มีของ" เพื่อเปิดขายคืน')}
      </p>
      <form className="row wrap" style={{ gap: 8 }} onSubmit={add}>
        <input
          className="input"
          style={{ flex: "1 1 200px" }}
          required
          maxLength={40}
          aria-label={t("ชื่อวัตถุดิบใหม่")}
          placeholder={t("เช่น หมูแดง ไข่ต้ม")}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <button className="btn">{t("+ เพิ่มวัตถุดิบ")}</button>
      </form>
      {ingredients.length === 0 ? (
        <div className="empty">{t("ยังไม่มีวัตถุดิบ เพิ่มแล้วไปผูกกับเมนูหรือตัวเลือกในแท็บเมนู")}</div>
      ) : (
        <div className="stack" style={{ gap: 8 }}>
          {ingredients.map((x) => {
            const use = ingredientUsage(x.id, items);
            const used = use.menus.length + use.choices.length;
            return (
              <div key={x.id} className="card row between wrap" style={{ gap: 8, padding: 12 }}>
                <div className="stack" style={{ gap: 2, minWidth: 0, flex: "1 1 200px" }}>
                  <strong style={{ color: x.available ? undefined : "var(--muted)" }}>{x.name}</strong>
                  <span className="small muted">
                    {used === 0
                      ? t("ยังไม่ได้ผูกกับเมนูไหน")
                      : [
                          use.menus.length ? t("เมนู: {0}", { 0: use.menus.join(", ") }) : "",
                          use.choices.length ? t("ตัวเลือก: {0}", { 0: use.choices.join(", ") }) : "",
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                  </span>
                </div>
                <div className="row" style={{ gap: 8 }}>
                  <button
                    className={`badge ${x.available ? "ok" : "bad"}`}
                    style={{ border: 0, cursor: "pointer", minHeight: 36 }}
                    aria-pressed={!x.available}
                    onClick={() => run(() => api(`/shop/ingredients/${x.id}`, { method: "PATCH", json: { available: !x.available } }))}
                  >
                    {x.available ? t("มีของ · กดเมื่อหมด") : t("หมด · กดเมื่อมีของ")}
                  </button>
                  <button
                    className="btn sm danger"
                    onClick={() =>
                      confirm(t("ลบวัตถุดิบ {0}?", { 0: x.name })) && run(() => api(`/shop/ingredients/${x.id}`, { method: "PATCH", json: { deleted: true } }))
                    }
                  >
                    {t("ลบ")}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/** ผูกวัตถุดิบหลักกับเมนู 1 รายการ (หมดตัวไหน = เมนูหมด) */
export function ItemIngredients({
  item,
  ingredients,
  onDone,
  run,
}: {
  item: ItemLite;
  ingredients: Ingredient[];
  onDone: () => void;
  run: (fn: () => Promise<unknown>) => void;
}) {
  const [picked, setPicked] = useState<string[]>(item.ingredients ?? []);
  const flip = (id: string) => setPicked(picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id].slice(0, 8));
  return (
    <section className="card stack" aria-label={t("วัตถุดิบของ {0}", { 0: item.name })}>
      <div className="row between">
        <h2>{t("ผูกวัตถุดิบกับเมนู: {0}", { 0: item.name })}</h2>
        <button className="btn sm" onClick={onDone}>
          {t("ปิด")}
        </button>
      </div>
      <p className="small muted" style={{ margin: 0 }}>
        {t('วัตถุดิบหลักของเมนู (หมด = เมนูหมด) · ถ้าใช้แค่บางตัวเลือก ให้ผูกที่ปุ่ม "ตัวเลือก" แทน')}
      </p>
      {ingredients.length === 0 ? (
        <span className="small muted">{t("ยังไม่มีวัตถุดิบ เพิ่มได้ที่แท็บวัตถุดิบ")}</span>
      ) : (
        <div className="chips" style={{ flexWrap: "wrap" }}>
          {ingredients.map((x) => (
            <button key={x.id} className={`chip${picked.includes(x.id) ? " on" : ""}`} aria-pressed={picked.includes(x.id)} onClick={() => flip(x.id)}>
              {x.available ? x.name : t("{0} (หมด)", { 0: x.name })}
            </button>
          ))}
        </div>
      )}
      <button
        className="btn primary"
        style={{ alignSelf: "flex-start" }}
        onClick={() =>
          run(async () => {
            await api(`/shop/menu/items/${item.id}`, { method: "PATCH", json: { ingredients: picked } });
            onDone();
          })
        }
      >
        {t("บันทึก")}
      </button>
    </section>
  );
}
