import { useCallback, useEffect, useState, type FormEvent } from "react";
import { api, baht, upload } from "@/lib/api.ts";
import { fetchRecent, last } from "@/lib/recent.ts";
import { ImageTips, useImageCrop } from "@/components/ImageCrop.tsx";
import { makeThumb } from "@/lib/image.ts";
import { thumbUrl } from "@/lib/thumb.ts";
import { ErrorBox, Loading } from "@/components/ui.tsx";
import type { OptGroup } from "@shared/menu.ts";
import { OptionsEditor, type Ingredient } from "@/features/shop/components/OptionsEditor.tsx";
import { IngredientsPanel, ItemIngredients } from "@/features/shop/components/IngredientsPanel.tsx";
import { t } from "@/lib/i18n.ts";
import { useNarrow } from "@/lib/use-narrow.ts";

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
  const [kept] = useState(() => last<{ items: Item[]; categories: Cat[]; ingredients: Ingredient[] }>("/shop/menu"));
  const [items, setItems] = useState<Item[] | null>(kept?.items ?? null);
  const [cats, setCats] = useState<Cat[]>(kept?.categories ?? []);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({ name: "", price: "", category_id: "" });
  const [newCat, setNewCat] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [linking, setLinking] = useState<string | null>(null);
  const [photoFor, setPhotoFor] = useState<string | null>(null);
  const crop = useImageCrop("menu", (f) => {
    const id = photoFor;
    if (id) run(async () => upload(`/shop/menu/items/${id}/image`, f, await makeThumb(f, "menu")));
  });
  const [ings, setIngs] = useState<Ingredient[]>(kept?.ingredients ?? []);
  const [tab, setTab] = useState<"menu" | "ingredients">(() => (location.hash === "#ingredients" ? "ingredients" : "menu"));
  const [adding, setAdding] = useState(false);
  const [addingCat, setAddingCat] = useState(false);
  const [cat, setCat] = useState<string>("all");
  const [openRow, setOpenRow] = useState<string | null>(null);
  const narrow = useNarrow();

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
  const subTabs = (
    <div className="lang-switch shop-subtabs" role="tablist" aria-label={t("หน้าย่อย")}>
      <button role="tab" aria-selected={tab === "menu"} className={tab === "menu" ? "on" : ""} onClick={() => setTab("menu")}>
        {t("เมนู")}
      </button>
      <button role="tab" aria-selected={tab === "ingredients"} className={tab === "ingredients" ? "on" : ""} onClick={() => setTab("ingredients")}>
        {t("วัตถุดิบ")}
        {outCount > 0 && <span className="unread">{outCount}</span>}
      </button>
    </div>
  );

  const shown = (items ?? []).filter((i) => cat === "all" || i.category_id === cat);
  const outNames = ings.filter((x) => !x.available).map((x) => x.name);
  // เปลี่ยนบนจอทันที แล้วค่อยบันทึก · บันทึกไม่ได้ = กลับเป็นของเดิม
  const toggleItem = (i: Item) => {
    const set = (available: number) => setItems((list) => list?.map((x) => (x.id === i.id ? { ...x, available } : x)) ?? null);
    set(i.available ? 0 : 1);
    void run(() =>
      api(`/shop/menu/items/${i.id}`, { method: "PATCH", json: { available: !i.available } }).catch((e) => {
        set(i.available);
        throw e;
      })
    );
  };
  const editPrice = (i: Item) => {
    const p = prompt(t("ราคาใหม่ของ {0} (บาท)", { 0: i.name }), String(i.price / 100));
    if (p) run(() => api(`/shop/menu/items/${i.id}`, { method: "PATCH", json: { price: Math.round(Number(p) * 100) } }));
  };
  const photoInput = (i: Item) => (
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
  );
  const statusBtn = (i: Item, short = false) => (
    <button className={`shop-stock${i.available ? " on" : narrow ? " bad" : ""}`} aria-pressed={!i.available} onClick={() => toggleItem(i)}>
      {short ? (i.available ? t("มีขาย") : t("หมด")) : i.available ? t("มีขาย · กดเพื่อปิด") : t("หมด · กดเพื่อเปิดขาย")}
    </button>
  );
  const actions = (i: Item) => (
    <span className="shop-row-actions">
      <button className="btn sm" onClick={() => editPrice(i)}>
        {t("แก้ราคา")}
      </button>
      <button className="btn sm" onClick={() => (setLinking(null), setEditing(i.id))}>
        {t("ตัวเลือก")}
        {i.options.length ? ` (${i.options.length})` : ""}
      </button>
      <button className="btn sm" onClick={() => (setEditing(null), setLinking(i.id))}>
        {t("วัตถุดิบ")}
        {i.ingredients.length ? ` (${i.ingredients.length})` : ""}
      </button>
      <button
        className="btn sm danger"
        onClick={() => confirm(t("ลบ {0}?", { 0: i.name })) && run(() => api(`/shop/menu/items/${i.id}`, { method: "PATCH", json: { deleted: true } }))}
      >
        {t("ลบ")}
      </button>
    </span>
  );
  const why = (i: Item) =>
    i.available && !i.sellable
      ? i.stock_out.length
        ? t("หมดเพราะวัตถุดิบ: {0}", { 0: i.stock_out.map(ingName).join(", ") })
        : t("หมดเพราะตัวเลือกบังคับหมดทุกตัว")
      : null;

  return (
    <div className="stack shop-menu" style={{ gap: 16 }}>
      <div className="row between wrap shop-head">
        <h1 style={{ fontSize: 26 }}>{narrow ? t("เมนู") : t("เมนูและวัตถุดิบ")}</h1>
        <div className="row" style={{ gap: 10 }}>
          {!narrow && subTabs}
          {tab === "menu" && (
            <button className="btn primary" onClick={() => setAdding(!adding)} aria-expanded={adding}>
              {narrow ? t("+ เพิ่ม") : t("+ เพิ่มเมนู")}
            </button>
          )}
        </div>
      </div>
      {narrow && subTabs}
      <ErrorBox message={error} />
      {crop.dialog}
      {outNames.length > 0 && <div className="shop-out-alert">{t("วัตถุดิบหมด: {0} · เมนูและตัวเลือกที่ผูกไว้ปิดอยู่", { 0: outNames.join(", ") })}</div>}
      {tab === "ingredients" &&
        (items ? (
          <div className="shop-ing-grid">
            <IngredientsPanel ingredients={ings} items={items} run={run} />
            {linking && items.find((i) => i.id === linking) && (
              <ItemIngredients key={linking} item={items.find((i) => i.id === linking)!} ingredients={ings} run={run} onDone={() => setLinking(null)} />
            )}
          </div>
        ) : (
          <Loading />
        ))}
      {tab === "menu" && (
        <>
          {adding && (
            <form className="card stack an-down" onSubmit={addItem}>
              <h2>{t("เพิ่มเมนู")}</h2>
              <div className="grid" style={{ gap: 10 }}>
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
              </div>
              <div className="row" style={{ gap: 8 }}>
                <button className="btn primary">{t("เพิ่มเมนู")}</button>
                <button type="button" className="btn" onClick={() => setAdding(false)}>
                  {t("ปิด")}
                </button>
              </div>
            </form>
          )}
          <div className="chips shop-cats" role="group" aria-label={t("หมวดเมนู")}>
            <button className={`chip${cat === "all" ? " on" : ""}`} aria-pressed={cat === "all"} onClick={() => setCat("all")}>
              {t("ทั้งหมด · {n}", { n: items?.length ?? 0 })}
            </button>
            {cats.map((c) => (
              <button key={c.id} className={`chip${cat === c.id ? " on" : ""}`} aria-pressed={cat === c.id} onClick={() => setCat(c.id)}>
                {c.name} · {(items ?? []).filter((i) => i.category_id === c.id).length}
              </button>
            ))}
            <button className="chip dashed" onClick={() => setAddingCat(!addingCat)} aria-expanded={addingCat}>
              {t("+ หมวด")}
            </button>
          </div>
          {addingCat && (
            <form className="row wrap an-down" style={{ gap: 8 }} onSubmit={addCat}>
              <input
                className="input"
                style={{ flex: "1 1 200px", width: "auto" }}
                required
                value={newCat}
                onChange={(e) => setNewCat(e.target.value)}
                placeholder={t("เช่น เครื่องดื่ม")}
                aria-label={t("ชื่อหมวดใหม่")}
              />
              <button className="btn">{t("เพิ่มหมวด")}</button>
            </form>
          )}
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
            <div className="empty">{t('ยังไม่มีเมนู กด "+ เพิ่มเมนู" เพื่อเริ่ม')}</div>
          ) : narrow ? (
            <ul className="shop-mlist">
              {shown.map((i) => (
                <li key={i.id}>
                  <div className="shop-mrow">
                    <label className="thumb img-pick" title={t("เปลี่ยนรูป {0}", { 0: i.name })}>
                      {i.image_url ? <img src={thumbUrl(i.image_url)!} alt={i.name} /> : null}
                      {photoInput(i)}
                    </label>
                    <button className="txt" onClick={() => setOpenRow(openRow === i.id ? null : i.id)} aria-expanded={openRow === i.id}>
                      <strong className={i.sellable ? "" : "off"}>{i.name}</strong>
                      <span className="small muted">
                        {baht(i.price)}
                        {why(i)
                          ? ` · ${why(i)}`
                          : i.ingredients.length
                            ? ` · ${t("ใช้ {0}", { 0: i.ingredients.map(ingName).filter(Boolean).join(", ") })}`
                            : ""}
                      </span>
                    </button>
                    {statusBtn(i, true)}
                  </div>
                  {openRow === i.id && <div className="shop-mrow-more an-down">{actions(i)}</div>}
                </li>
              ))}
            </ul>
          ) : (
            <div className="shop-table">
              <table className="tbl" style={{ minWidth: 560 }}>
                <thead>
                  <tr>
                    <th>{t("รูป")}</th>
                    <th>{t("เมนู")}</th>
                    <th>{t("ราคา")}</th>
                    <th>{t("หมวด")}</th>
                    <th>{t("สถานะ")}</th>
                    <th style={{ textAlign: "right" }}>{t("จัดการ")}</th>
                  </tr>
                </thead>
                <tbody>
                  {shown.map((i) => (
                    <tr key={i.id}>
                      <td style={{ width: 76 }}>
                        <label
                          className="item-img img-pick"
                          style={{ display: "flex", alignItems: "center", justifyContent: "center" }}
                          title={t("เปลี่ยนรูป {0}", { 0: i.name })}
                        >
                          {i.image_url ? <img src={thumbUrl(i.image_url)!} alt={i.name} /> : <span className="small muted">{t("+ รูป")}</span>}
                          {photoInput(i)}
                        </label>
                      </td>
                      <td style={{ fontWeight: 500, color: i.sellable ? undefined : "var(--muted)" }}>
                        {i.name}
                        {i.ingredients.length > 0 && (
                          <span className="opt-line" style={{ display: "block", fontWeight: 400 }}>
                            {t("วัตถุดิบ: {0}", { 0: i.ingredients.map(ingName).filter(Boolean).join(", ") })}
                          </span>
                        )}
                        {why(i) ? (
                          <span className="small" style={{ display: "block", color: "var(--bad)", fontWeight: 400 }}>
                            {why(i)}
                          </span>
                        ) : null}
                        {i.options.length > 0 && (
                          <span className="opt-line" style={{ display: "block", fontWeight: 400 }}>
                            {i.options.map((g) => `${g.name}: ${g.choices.map((c) => c.name).join("/")}`).join(" · ")}
                          </span>
                        )}
                      </td>
                      <td style={{ color: i.sellable ? undefined : "var(--muted)" }}>{baht(i.price)}</td>
                      <td className="muted">{catName(i.category_id)}</td>
                      <td>{statusBtn(i)}</td>
                      <td style={{ textAlign: "right" }}>{actions(i)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {items && items.length > 0 && <span className="small muted">{t('ปิดเมนูที่หมดแล้ว ลูกค้าจะเห็นเป็น "หมดแล้ว" และสั่งไม่ได้ทันที')}</span>}
        </>
      )}
    </div>
  );
}
