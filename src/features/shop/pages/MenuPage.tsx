import { useCallback, useEffect, useState, type FormEvent } from "react";
import { api, baht, upload } from "@/lib/api.ts";
import { ImageTips, useImageCrop } from "@/components/ImageCrop.tsx";
import { ErrorBox, Loading } from "@/components/ui.tsx";
import type { OptGroup } from "@shared/menu.ts";
import { OptionsEditor, type Ingredient } from "@/features/shop/components/OptionsEditor.tsx";
import { IngredientsPanel, ItemIngredients } from "@/features/shop/components/IngredientsPanel.tsx";
import { t } from "@/lib/i18n.ts";

type Item = {
  id: string;
  name: string;
  price: number;
  available: number;
  sellable: number;
  stock_out: string[];
  ingredients: string[];
  category_id: string | null;
  image_url: string | null;
  options: OptGroup[];
};
type Cat = { id: string; name: string };

export default function MenuPage() {
  const [items, setItems] = useState<Item[] | null>(null);
  const [cats, setCats] = useState<Cat[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({ name: "", price: "", category_id: "" });
  const [newCat, setNewCat] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [linking, setLinking] = useState<string | null>(null);
  const [photoFor, setPhotoFor] = useState<string | null>(null);
  const crop = useImageCrop("menu", (f) => {
    const id = photoFor;
    if (id) run(() => upload(`/shop/menu/items/${id}/image`, f));
  });
  const [ings, setIngs] = useState<Ingredient[]>([]);
  const [tab, setTab] = useState<"menu" | "ingredients">(() => (location.hash === "#ingredients" ? "ingredients" : "menu"));

  const load = useCallback(async () => {
    try {
      const r = await api<{ items: Item[]; categories: Cat[]; ingredients: Ingredient[] }>("/shop/menu");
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

  function addItem(e: FormEvent) {
    e.preventDefault();
    const price = Math.round(Number(form.price) * 100);
    run(async () => {
      await api("/shop/menu/items", { method: "POST", json: { name: form.name, price, category_id: form.category_id || null } });
      setForm({ ...form, name: "", price: "" });
    });
  }

  function addCat(e: FormEvent) {
    e.preventDefault();
    run(async () => {
      await api("/shop/menu/categories", { method: "POST", json: { name: newCat } });
      setNewCat("");
    });
  }

  const catName = (id: string | null) => cats.find((c) => c.id === id)?.name ?? "-";
  const ingName = (id: string) => ings.find((x) => x.id === id)?.name ?? "";
  const outCount = ings.filter((x) => !x.available).length;

  return (
    <div className="stack" style={{ gap: 16 }}>
      <h1 style={{ fontSize: 26 }}>{t("เมนูและวัตถุดิบ")}</h1>
      <ErrorBox message={error} />
      {crop.dialog}
      <div className="underline-tabs" role="tablist" style={{ padding: 0 }}>
        <button role="tab" aria-selected={tab === "menu"} className={tab === "menu" ? "on" : ""} onClick={() => setTab("menu")}>
          {t("เมนู")}
        </button>
        <button role="tab" aria-selected={tab === "ingredients"} className={tab === "ingredients" ? "on" : ""} onClick={() => setTab("ingredients")}>
          {t("วัตถุดิบ")}
          {outCount > 0 && <span className="unread">{outCount}</span>}
        </button>
      </div>
      {tab === "ingredients" && (items ? <IngredientsPanel ingredients={ings} items={items} run={run} /> : <Loading />)}
      {tab === "menu" && (
        <>
          <div className="grid">
            <form className="card stack" onSubmit={addItem}>
              <h2>{t("เพิ่มเมนู")}</h2>
              <label className="field">
                {t("ชื่อเมนู")}
                <input className="input" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              </label>
              <label className="field">
                {t("ราคา (บาท)")}
                <input
                  className="input"
                  required
                  type="number"
                  min="1"
                  step="0.5"
                  inputMode="decimal"
                  value={form.price}
                  onChange={(e) => setForm({ ...form, price: e.target.value })}
                />
              </label>
              <label className="field">
                {t("หมวด")}
                <select className="input" value={form.category_id} onChange={(e) => setForm({ ...form, category_id: e.target.value })}>
                  <option value="">{t("ไม่ระบุ")}</option>
                  {cats.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>
              <button className="btn primary">{t("เพิ่มเมนู")}</button>
            </form>
            <form className="card stack" onSubmit={addCat}>
              <h2>{t("หมวดเมนู")}</h2>
              <div className="chips">
                {cats.length === 0 && <span className="small muted">{t("ยังไม่มีหมวด")}</span>}
                {cats.map((c) => (
                  <span key={c.id} className="tag">
                    {c.name}
                  </span>
                ))}
              </div>
              <label className="field">
                {t("ชื่อหมวดใหม่")}
                <input className="input" required value={newCat} onChange={(e) => setNewCat(e.target.value)} placeholder={t("เช่น เครื่องดื่ม")} />
              </label>
              <button className="btn">{t("เพิ่มหมวด")}</button>
            </form>
          </div>
          {editing && items?.find((i) => i.id === editing) && (
            <OptionsEditor
              key={editing}
              itemId={editing}
              itemName={items.find((i) => i.id === editing)!.name}
              initial={items.find((i) => i.id === editing)!.options}
              ingredients={ings}
              onDone={() => {
                setEditing(null);
                load();
              }}
            />
          )}
          {linking && items?.find((i) => i.id === linking) && (
            <ItemIngredients key={linking} item={items.find((i) => i.id === linking)!} ingredients={ings} run={run} onDone={() => setLinking(null)} />
          )}
          {!items ? (
            <Loading />
          ) : items.length === 0 ? (
            <div className="empty">{t("ยังไม่มีเมนู เพิ่มเมนูแรกด้านบน")}</div>
          ) : (
            <div className="scroll-x">
              <table className="tbl" style={{ minWidth: 560 }}>
                <thead>
                  <tr>
                    <th>{t("รูป")}</th>
                    <th>{t("เมนู")}</th>
                    <th>{t("ราคา")}</th>
                    <th>{t("หมวด")}</th>
                    <th>{t("สถานะ")}</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {items.map((i) => (
                    <tr key={i.id}>
                      <td style={{ width: 76 }}>
                        <label
                          className="item-img img-pick"
                          style={{ display: "flex", alignItems: "center", justifyContent: "center" }}
                          title={t("เปลี่ยนรูป {0}", { 0: i.name })}
                        >
                          {i.image_url ? <img src={i.image_url} alt={i.name} /> : <span className="small muted">{t("+ รูป")}</span>}
                          <input
                            type="file"
                            accept="image/*"
                            aria-label={t("เพิ่มรูป {0}", { 0: i.name })}
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              e.target.value = "";
                              if (f) {
                                setPhotoFor(i.id);
                                crop.pick(f);
                              }
                            }}
                          />
                        </label>
                      </td>
                      <td style={{ fontWeight: 500, color: i.sellable ? undefined : "var(--muted)" }}>
                        {i.name}
                        {i.ingredients.length > 0 && (
                          <span className="opt-line" style={{ display: "block", fontWeight: 400 }}>
                            {t("วัตถุดิบ: {0}", { 0: i.ingredients.map(ingName).filter(Boolean).join(", ") })}
                          </span>
                        )}
                        {i.available && !i.sellable ? (
                          <span className="small" style={{ display: "block", color: "var(--bad)", fontWeight: 400 }}>
                            {i.stock_out.length ? t("หมดเพราะวัตถุดิบ: {0}", { 0: i.stock_out.map(ingName).join(", ") }) : t("หมดเพราะตัวเลือกบังคับหมดทุกตัว")}
                          </span>
                        ) : null}
                        {i.options.length > 0 && (
                          <span className="opt-line" style={{ display: "block", fontWeight: 400 }}>
                            {i.options.map((g) => `${g.name}: ${g.choices.map((c) => c.name).join("/")}`).join(" · ")}
                          </span>
                        )}
                      </td>
                      <td>{baht(i.price)}</td>
                      <td className="muted">{catName(i.category_id)}</td>
                      <td>
                        <button
                          className={`badge ${i.available ? "ok" : ""}`}
                          style={{ border: 0, cursor: "pointer", minHeight: 36, background: i.available ? undefined : "var(--line-soft)" }}
                          onClick={() => run(() => api(`/shop/menu/items/${i.id}`, { method: "PATCH", json: { available: !i.available } }))}
                        >
                          {i.available ? t("มีขาย · กดเมื่อหมด") : t("หมด · กดเพื่อเปิดขาย")}
                        </button>
                      </td>
                      <td style={{ textAlign: "right" }}>
                        <button
                          className="btn sm"
                          onClick={() => {
                            const p = prompt(t("ราคาใหม่ของ {0} (บาท)", { 0: i.name }), String(i.price / 100));
                            if (p) run(() => api(`/shop/menu/items/${i.id}`, { method: "PATCH", json: { price: Math.round(Number(p) * 100) } }));
                          }}
                        >
                          {t("แก้ราคา")}
                        </button>{" "}
                        <button className="btn sm" onClick={() => (setLinking(null), setEditing(i.id))}>
                          {t("ตัวเลือก")}
                          {i.options.length ? ` (${i.options.length})` : ""}
                        </button>{" "}
                        <button className="btn sm" onClick={() => (setEditing(null), setLinking(i.id))}>
                          {t("วัตถุดิบ")}
                          {i.ingredients.length ? ` (${i.ingredients.length})` : ""}
                        </button>{" "}
                        <button
                          className="btn sm danger"
                          onClick={() =>
                            confirm(t("ลบ {0}?", { 0: i.name })) && run(() => api(`/shop/menu/items/${i.id}`, { method: "PATCH", json: { deleted: true } }))
                          }
                        >
                          {t("ลบ")}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
}
