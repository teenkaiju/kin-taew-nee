import { useState } from "react";
import { Sheet } from "@/features/shop/components/Sheet.tsx";
import { IngredientPicker } from "@/features/shop/components/IngredientPicker.tsx";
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
  const [adding, setAdding] = useState(false);

  return (
    <section className="shop-panel shop-ing" aria-label={t("วัตถุดิบ")}>
      <div className="row between" style={{ paddingBottom: 6 }}>
        <h2>{t("วัตถุดิบ")}</h2>
        <button className="btn sm" onClick={() => setAdding(true)} aria-haspopup="dialog">
          {t("+ เพิ่มวัตถุดิบ")}
        </button>
      </div>
      {adding && (
        <Sheet title={t("เพิ่มวัตถุดิบ")} wide onClose={() => setAdding(false)}>
          <IngredientPicker
            own={ingredients}
            items={items}
            onDone={() => {
              setAdding(false);
              run(async () => {});
            }}
          />
        </Sheet>
      )}
      {ingredients.length === 0 ? (
        <div className="empty">{t("ยังไม่มีวัตถุดิบ เพิ่มแล้วไปผูกกับเมนูหรือตัวเลือกในแท็บเมนู")}</div>
      ) : (
        <ul className="shop-ing-rows">
          {ingredients.map((x) => {
            const use = ingredientUsage(x.id, items);
            const used = use.menus.length + use.choices.length;
            const full = [
              use.menus.length ? t("เมนู: {0}", { 0: use.menus.join(", ") }) : "",
              use.choices.length ? t("ตัวเลือก: {0}", { 0: use.choices.join(", ") }) : "",
            ]
              .filter(Boolean)
              .join(" · ");
            return (
              <li key={x.id}>
                <div className="txt" title={full || undefined}>
                  <strong className={x.available ? "" : "out"}>{x.name}</strong>
                  <span className="small muted">
                    {used === 0
                      ? t("ยังไม่ได้ผูกกับเมนูไหน")
                      : [
                          use.menus.length ? t("ใช้ใน {n} เมนู", { n: use.menus.length }) : "",
                          use.choices.length ? t("ตัวเลือก: {0}", { 0: use.choices.join(", ") }) : "",
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                  </span>
                </div>
                <button
                  className={`shop-stock ${x.available ? "on" : "bad"}`}
                  aria-pressed={!x.available}
                  aria-label={x.available ? t("มีของ · กดเมื่อหมด") : t("หมด · กดเมื่อมีของ")}
                  onClick={() => run(() => api(`/shop/ingredients/${x.id}`, { method: "PATCH", json: { available: !x.available } }))}
                >
                  {x.available ? t("มีของ") : t("หมด")}
                </button>
                <button
                  className="icon-btn shop-del"
                  aria-label={t("ลบวัตถุดิบ {0}", { 0: x.name })}
                  onClick={() =>
                    confirm(t("ลบวัตถุดิบ {0}?", { 0: x.name })) && run(() => api(`/shop/ingredients/${x.id}`, { method: "PATCH", json: { deleted: true } }))
                  }
                >
                  ×
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <span className="small muted" style={{ paddingTop: 8 }}>
        {t('กด "หมด" ครั้งเดียว → ทุกเมนู/ตัวเลือกที่ใช้วัตถุดิบนี้หมดตามทันที · กด "มีของ" เพื่อเปิดขายคืน')}
      </span>
    </section>
  );
}
