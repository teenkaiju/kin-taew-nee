import { useCallback, useEffect, useState, type FormEvent } from "react";
import { api, baht } from "@/lib/api.ts";
import { fetchRecent, last } from "@/lib/recent.ts";
import { thumbUrl } from "@/lib/thumb.ts";
import { ErrorBox, Loading } from "@/components/ui.tsx";
import { ItemForm, type MenuItem } from "@/features/shop/components/ItemForm.tsx";
import type { Ingredient } from "@/features/shop/components/OptionsEditor.tsx";
import { IngredientsPanel } from "@/features/shop/components/IngredientsPanel.tsx";
import { IngredientPicker } from "@/features/shop/components/IngredientPicker.tsx";
import { Glyph } from "@/features/shop/icons.tsx";
import { StockGrid } from "@/features/shop/components/SoldOutQuick.tsx";
import { PintoEmpty, Sheet, Switch } from "@/features/shop/components/Sheet.tsx";
import { toast } from "@/lib/motion.tsx";
import { t } from "@/lib/i18n.ts";

type Item = MenuItem;
type Cat = { id: string; name: string };

export default function MenuPage() {
  const [kept] = useState(() => last<{ items: Item[]; categories: Cat[]; ingredients: Ingredient[] }>("/shop/menu"));
  const [items, setItems] = useState<Item[] | null>(kept?.items ?? null);
  const [cats, setCats] = useState<Cat[]>(kept?.categories ?? []);
  const [error, setError] = useState<string | null>(null);
  const [newCat, setNewCat] = useState("");
  const [addingIng, setAddingIng] = useState(false);
  const [ings, setIngs] = useState<Ingredient[]>(kept?.ingredients ?? []);
  const [tab, setTab] = useState<"menu" | "ingredients">(() => (location.hash === "#ingredients" ? "ingredients" : "menu"));
  const [adding, setAdding] = useState(false);
  const [addingCat, setAddingCat] = useState(false);
  const [cat, setCat] = useState<string>("all");
  const [openRow, setOpenRow] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const r = await fetchRecent<{ items: Item[]; categories: Cat[]; ingredients: Ingredient[] }>("/shop/menu");
      setItems(r.items);
      setCats(r.categories);
      setIngs(r.ingredients ?? []);
    } catch (e: any) {
      setError(e.message);
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  async function run(fn: () => Promise<unknown>) {
    setError(null);
    try {
      await fn();
      await load();
    } catch (e: any) {
      setError(e.message);
    }
  }

  function addCat(e: FormEvent) {
    e.preventDefault();
    run(async () => {
      await api("/shop/menu/categories", { method: "POST", json: { name: newCat } });
      setNewCat("");
      setAddingCat(false);
    });
  }

  const why = (i: Item) =>
    i.available && !i.sellable
      ? i.stock_out.length
        ? t("หมดเพราะวัตถุดิบ: {0}", { 0: i.stock_out.map(ingName).join(", ") })
        : t("หมดเพราะตัวเลือกบังคับหมดทุกตัว")
      : null;

  const ingName = (id: string) => ings.find((x) => x.id === id)?.name ?? "";
  const outCount = ings.filter((x) => !x.available).length;
  // เปลี่ยนบนจอทันที แล้วค่อยบันทึก · บันทึกไม่ได้ = กลับเป็นของเดิม
  const toggleItem = (i: Item) => {
    const w = why(i);
    if (i.available && w) return toast(t("{0} · เปิดวัตถุดิบก่อนถึงจะขายได้", { 0: w }));
    const set = (x: Item) => setItems((list) => list?.map((y) => (y.id === i.id ? x : y)) ?? null);
    set({ ...i, available: i.available ? 0 : 1, sellable: i.available ? 0 : 1 });
    void run(() =>
      api(`/shop/menu/items/${i.id}`, { method: "PATCH", json: { available: !i.available } }).catch((e) => {
        set(i);
        throw e;
      })
    );
  };
  const toggleIng = (x: { id: string; available: number }) => {
    const set = (available: number) => setIngs((l) => l.map((y) => (y.id === x.id ? { ...y, available } : y)));
    set(x.available ? 0 : 1);
    void run(() =>
      api(`/shop/ingredients/${x.id}`, { method: "PATCH", json: { available: !x.available } }).catch((e) => {
        set(x.available);
        throw e;
      })
    );
  };
  // มีหมวด = แยกกลุ่มตามหมวด · ไม่มี = กลุ่มเดียว
  const known = new Set(cats.map((c) => c.id));
  const rest = (items ?? []).filter((i) => !i.category_id || !known.has(i.category_id));
  const groups = [
    ...cats.map((c) => ({ id: c.id, name: c.name, items: (items ?? []).filter((i) => i.category_id === c.id) })),
    { id: "", name: cats.length && rest.length !== items?.length ? t("ไม่มีหมวด") : "", items: rest },
  ].filter((g) => g.items.length && (cat === "all" || g.id === cat));
  const cur = items?.find((i) => i.id === openRow) ?? null;
  const close = () => setOpenRow(null);

  const row = (i: Item) => {
    const w = why(i);
    return (
      <li key={i.id} className="sa-item">
        <button className="open" onClick={() => setOpenRow(i.id)} aria-haspopup="dialog" aria-label={t("แก้เมนู {0}", { 0: i.name })}>
          {i.image_url ? (
            <img className="pic" src={thumbUrl(i.image_url)!} alt="" loading="lazy" />
          ) : (
            <span className="pic none">
              <Glyph name="camera" size={18} />
            </span>
          )}
          <span className="txt">
            <strong className={i.sellable ? "" : "off"}>{i.name}</strong>
            <span className={w || !i.available ? "why" : "price"}>
              {baht(i.price)} {w ?? (i.available ? "" : t("ปิดขายไว้"))}
            </span>
          </span>
        </button>
        <Switch on={!!i.sellable} label={t("ขาย {0}", { 0: i.name })} onChange={() => toggleItem(i)} />
      </li>
    );
  };

  return (
    <div className="sa-page wide">
      <div className="sa-title">
        <h1>{t("เมนู")}</h1>
        <button className="sa-cap" onClick={() => setTab(tab === "menu" ? "ingredients" : "menu")}>
          {tab === "menu" ? t("จัดการวัตถุดิบ") : t("กลับไปเมนู")}
        </button>
        {tab === "menu" && (
          <button className="sa-cap ink" onClick={() => setAdding(true)} aria-haspopup="dialog">
            <Glyph name="plus" />
            {t("เพิ่มเมนู")}
          </button>
        )}
      </div>
      <ErrorBox message={error} />
      {!items ? (
        !error && <Loading />
      ) : tab === "ingredients" ? (
        <IngredientsPanel ingredients={ings} items={items} run={run} />
      ) : (
        <div className="sa-menu">
          <div className="sa-menu-side">
            <div className="sa-cats" role="group" aria-label={t("หมวดเมนู")}>
              {[{ id: "all", name: t("ทั้งหมด"), n: items.length }, ...cats.map((c) => ({ ...c, n: items.filter((i) => i.category_id === c.id).length }))].map(
                (c) => (
                  <button key={c.id} aria-pressed={cat === c.id} onClick={() => setCat(c.id)}>
                    <span>{c.name}</span>
                    <span>{c.n}</span>
                  </button>
                )
              )}
              <button className="add" onClick={() => setAddingCat(true)} aria-haspopup="dialog">
                {t("+ หมวด")}
              </button>
            </div>
            <span className="sa-side-h">
              {ings.length ? t("วัตถุดิบ แตะเมื่อหมด") : t("เพิ่มวัตถุดิบแล้วผูกกับเมนู กดหมดครั้งเดียวปิดทุกเมนูที่ใช้")}
              {outCount > 0 && <b> · {t("หมด {0}", { 0: outCount })}</b>}
            </span>
            <StockGrid list={ings} onToggle={toggleIng} />
            <button type="button" className="sa-addline" onClick={() => setAddingIng(true)} aria-haspopup="dialog">
              {t("+ เพิ่มวัตถุดิบ")}
            </button>
          </div>
          <div className="sa-menu-list">
            {items.length === 0 && <PintoEmpty title={t("ยังไม่มีเมนู")} sub={t("แตะเพิ่มเมนูเพื่อเริ่มขาย")} />}
            {groups.map((g) => (
              <section key={g.id} aria-label={g.name || t("เมนู")}>
                {g.name && <h2>{g.name}</h2>}
                <ul className="sa-items">{g.items.map(row)}</ul>
              </section>
            ))}
          </div>
        </div>
      )}
      {adding && (
        <Sheet title={t("เพิ่มเมนู")} wide onClose={() => setAdding(false)}>
          <ItemForm
            items={items ?? []}
            cats={cats}
            ings={ings}
            startCat={cats.some((c) => c.id === cat) ? cat : undefined}
            onSaved={(more) => {
              if (!more) setAdding(false);
              load();
            }}
          />
        </Sheet>
      )}
      {addingIng && (
        <Sheet title={t("เพิ่มวัตถุดิบ")} wide onClose={() => setAddingIng(false)}>
          <IngredientPicker
            own={ings}
            items={items ?? []}
            onDone={() => {
              setAddingIng(false);
              load();
            }}
          />
        </Sheet>
      )}
      {addingCat && (
        <Sheet title={t("เพิ่มหมวด")} onClose={() => setAddingCat(false)}>
          <form className="stack" style={{ gap: 14 }} onSubmit={addCat}>
            <ErrorBox message={error} />
            <label className="field">
              {t("ชื่อหมวดใหม่")}
              <input className="input" required maxLength={40} value={newCat} onChange={(e) => setNewCat(e.target.value)} placeholder={t("เช่น เครื่องดื่ม")} />
            </label>
            <button className="sv2-btn primary sa-block">{t("เพิ่มหมวด")}</button>
          </form>
        </Sheet>
      )}
      {cur && (
        <Sheet key={cur.id} title={t("แก้เมนู")} wide onClose={close}>
          <ItemForm
            item={cur}
            items={items ?? []}
            cats={cats}
            ings={ings}
            onSaved={() => {
              close();
              load();
            }}
            onDelete={() => {
              if (!confirm(t("ลบ {0}?", { 0: cur.name }))) return;
              close();
              run(() => api(`/shop/menu/items/${cur.id}`, { method: "PATCH", json: { deleted: true } }));
            }}
          />
        </Sheet>
      )}
    </div>
  );
}
