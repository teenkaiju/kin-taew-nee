import { useCallback, useEffect, useState } from "react";
import { api, baht } from "@/lib/api.ts";
import { fetchRecent, last } from "@/lib/recent.ts";
import { useOnShopLive } from "@/features/shop/live.ts";
import { thumbUrl } from "@/lib/thumb.ts";
import { ErrorBox, Loading } from "@/components/ui.tsx";
import { ItemForm, type MenuItem } from "@/features/shop/components/ItemForm.tsx";
import type { Ingredient } from "@/features/shop/components/OptionsEditor.tsx";
import { IngredientsPanel } from "@/features/shop/components/IngredientsPanel.tsx";
import { IngredientPicker } from "@/features/shop/components/IngredientPicker.tsx";
import { Glyph } from "@/features/shop/icons.tsx";
import { StockGrid } from "@/features/shop/components/SoldOutQuick.tsx";
import { BulkBar, CategorySheet, type Cat } from "@/features/shop/components/MenuTools.tsx";
import { shopAsk } from "@/features/shop/components/ShopAsk.tsx";
import { PintoEmpty, Sheet, Switch } from "@/features/shop/components/Sheet.tsx";
import { toast } from "@/lib/motion.tsx";
import { t } from "@/lib/i18n.ts";

type Item = MenuItem;
type Menu = { items: Item[]; categories: Cat[]; ingredients: Ingredient[]; category_ideas?: string[] };
/** เมนูเกินนี้ขึ้นช่องค้นหา · วัตถุดิบเกินนี้พับไว้ */
const SEARCH_FROM = 10;
const STOCK_SHOWN = 6;
const flat = (x: string) => x.replace(/\s+/g, "").toLowerCase();

export default function MenuPage() {
  const [kept] = useState(() => last<Menu>("/shop/menu"));
  const [items, setItems] = useState<Item[] | null>(kept?.items ?? null);
  const [cats, setCats] = useState<Cat[]>(kept?.categories ?? []);
  const [error, setError] = useState<string | null>(null);
  const [ideas, setIdeas] = useState<string[]>(kept?.category_ideas ?? []);
  const [q, setQ] = useState("");
  const [allStock, setAllStock] = useState(false);
  /** null = ดูปกติ · Set = กำลังเลือกหลายเมนู */
  const [picks, setPicks] = useState<Set<string> | null>(null);
  const [addingIng, setAddingIng] = useState(false);
  const [ings, setIngs] = useState<Ingredient[]>(kept?.ingredients ?? []);
  const [tab, setTab] = useState<"menu" | "ingredients">(() => (location.hash === "#ingredients" ? "ingredients" : "menu"));
  const [adding, setAdding] = useState(false);
  const [addingCat, setAddingCat] = useState(false);
  const [cat, setCat] = useState<string>("all");
  // ?item= มาจากหน้าร้านที่ลูกค้าเห็น (ใส่รูป)
  const [openRow, setOpenRow] = useState<string | null>(() => new URLSearchParams(location.search).get("item"));

  const load = useCallback(async () => {
    try {
      const r = await fetchRecent<Menu>("/shop/menu");
      setItems(r.items);
      setCats(r.categories);
      setIngs(r.ingredients ?? []);
      setIdeas(r.category_ideas ?? []);
    } catch (e: any) {
      setError(e.message);
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);
  useOnShopLive(load);

  async function run(fn: () => Promise<unknown>) {
    setError(null);
    try {
      await fn();
      await load();
    } catch (e: any) {
      setError(e.message);
    }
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
    if (i.available) toast(t("ปิดขาย {0} แล้ว", { 0: i.name }), { action: { label: t("เลิกทำ"), run: () => void bulk([i.id], { available: true }) } });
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
  const bulk = (ids: string[], json: Record<string, unknown>) => run(() => api("/shop/menu/bulk", { method: "PATCH", json: { ids, ...json } }));

  /** แก้หลายเมนู แล้วให้กดเลิกทำได้ · คืน true เมื่อบันทึกได้ */
  async function apply(list: Item[], json: Record<string, unknown>): Promise<boolean> {
    const hit = "available" in json ? list.filter((i) => !!i.available !== json.available) : list;
    if (!hit.length) return (toast(t("เป็นแบบนี้อยู่แล้ว")), true);
    setError(null);
    try {
      await api("/shop/menu/bulk", { method: "PATCH", json: { ids: hit.map((i) => i.id), ...json } });
    } catch (e: any) {
      toast(e.message);
      return false;
    }
    const undo = async () => {
      if ("category_id" in json) {
        for (const from of new Set(hit.map((i) => i.category_id ?? null)))
          await bulk(
            hit.filter((i) => (i.category_id ?? null) === from).map((i) => i.id),
            { category_id: from }
          );
        return;
      }
      const back = "price_add" in json ? { price_add: -(json.price_add as number) } : "deleted" in json ? { deleted: false } : { available: !json.available };
      await bulk(
        hit.map((i) => i.id),
        back
      );
    };
    const n = hit.length;
    const said =
      "deleted" in json
        ? t("ลบ {0} เมนูแล้ว", { 0: n })
        : "price_add" in json
          ? t("แก้ราคา {0} เมนูแล้ว", { 0: n })
          : "category_id" in json
            ? t("ย้าย {0} เมนูแล้ว", { 0: n })
            : json.available
              ? t("เปิดขาย {0} เมนูแล้ว", { 0: n })
              : t("ปิดขาย {0} เมนูแล้ว", { 0: n });
    toast(said, { action: { label: t("เลิกทำ"), run: () => void undo() } });
    if ("deleted" in json) setPicks((p) => p && new Set());
    await load();
    return true;
  }

  async function reopen() {
    const ok = await shopAsk({ title: t("เปิดขายทุกอย่างที่หมด?"), body: t("เมนูที่ปิดไว้และวัตถุดิบที่หมดจะกลับมามีของทั้งหมด"), ok: t("เปิดทั้งหมด") });
    if (ok) void run(() => api("/shop/menu/reopen", { method: "POST" }));
  }

  // มีหมวด = แยกกลุ่มตามหมวด · ไม่มี = กลุ่มเดียว
  const known = new Set(cats.map((c) => c.id));
  const word = flat(q);
  const off = (items ?? []).filter((i) => !i.sellable);
  const seen = (items ?? []).filter((i) => (cat !== "out" || !i.sellable) && (!word || flat(i.name).includes(word)));
  const rest = seen.filter((i) => !i.category_id || !known.has(i.category_id));
  const groups = [
    ...cats.map((c) => ({ id: c.id, name: c.name, items: seen.filter((i) => i.category_id === c.id) })),
    { id: "", name: cats.length && rest.length !== seen.length ? t("ไม่มีหมวด") : "", items: rest },
  ].filter((g) => g.items.length && (cat === "all" || cat === "out" || g.id === cat));
  const listed = groups.flatMap((g) => g.items);
  const picked = (items ?? []).filter((i) => picks?.has(i.id));
  const cur = items?.find((i) => i.id === openRow) ?? null;
  const close = () => setOpenRow(null);

  /** เลื่อนลำดับในกลุ่มเดียวกัน (เลือกอยู่เมนูเดียว) */
  const one = picked.length === 1 && !word && cat !== "out" ? picked[0] : null;
  const peers = one ? (groups.find((g) => g.items.includes(one))?.items ?? []) : [];
  const move = (d: number) => {
    const at = peers.indexOf(one!);
    const other = peers[at + d];
    if (!other || !items) return;
    const next = [...items];
    const [a, b] = [next.indexOf(one!), next.indexOf(other)];
    [next[a], next[b]] = [next[b], next[a]];
    setItems(next);
    void run(() => api("/shop/menu/order", { method: "PUT", json: { items: next.map((i) => i.id) } }));
  };

  const row = (i: Item) => {
    const w = why(i);
    if (picks) {
      const on = picks.has(i.id);
      return (
        <li key={i.id} className={`sa-item pick${on ? " on" : ""}`}>
          <button
            className="open"
            role="checkbox"
            aria-checked={on}
            onClick={() => {
              const next = new Set(picks);
              if (!next.delete(i.id)) next.add(i.id);
              setPicks(next);
            }}
          >
            <span className="box">{on && <Glyph name="check" size={16} />}</span>
            <span className="txt">
              <strong className={i.sellable ? "" : "off"}>{i.name}</strong>
              <span className={w || !i.available ? "why" : "price"}>
                {baht(i.price)} {w ?? (i.available ? "" : t("ปิดขายไว้"))}
              </span>
            </span>
          </button>
        </li>
      );
    }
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
        {tab === "ingredients" && (
          <button className="sa-cap" onClick={() => setTab("menu")}>
            {t("กลับไปเมนู")}
          </button>
        )}
        {tab === "menu" && !!items?.length && (
          <button className="sa-cap" aria-pressed={!!picks} onClick={() => setPicks(picks ? null : new Set())}>
            {picks ? t("เสร็จ") : t("แก้หลายเมนู")}
          </button>
        )}
        {tab === "menu" && !picks && (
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
              {[
                { id: "all", name: t("ทั้งหมด"), n: items.length },
                ...(off.length ? [{ id: "out", name: t("หมดอยู่"), n: off.length }] : []),
                ...cats.map((c) => ({ ...c, n: items.filter((i) => i.category_id === c.id).length })),
              ].map((c) => (
                <button key={c.id} aria-pressed={cat === c.id} onClick={() => setCat(c.id)}>
                  <span>{c.name}</span>
                  <span>{c.n}</span>
                </button>
              ))}
              <button className="add" onClick={() => setAddingCat(true)} aria-haspopup="dialog">
                {cats.length ? t("จัดหมวด") : t("+ หมวด")}
              </button>
            </div>
            {!picks && (
              <>
                <span className="sa-side-h">
                  {ings.length ? t("วัตถุดิบ แตะเมื่อหมด") : t("เพิ่มวัตถุดิบแล้วผูกกับเมนู กดหมดครั้งเดียวปิดทุกเมนูที่ใช้")}
                  {outCount > 0 && <b> · {t("หมด {0}", { 0: outCount })}</b>}
                </span>
                <StockGrid list={ings} onToggle={toggleIng} limit={allStock ? undefined : STOCK_SHOWN} />
                <div className="sa-links">
                  {ings.length > STOCK_SHOWN && (
                    <button type="button" className="sa-addline" aria-expanded={allStock} onClick={() => setAllStock(!allStock)}>
                      {allStock ? t("ย่อวัตถุดิบ") : t("ดูวัตถุดิบทั้งหมด {0}", { 0: ings.length })}
                    </button>
                  )}
                  <button type="button" className="sa-addline" onClick={() => setAddingIng(true)} aria-haspopup="dialog">
                    {t("+ เพิ่มวัตถุดิบ")}
                  </button>
                  {ings.length > 0 && (
                    <button type="button" className="sa-addline" onClick={() => setTab("ingredients")}>
                      {t("จัดการวัตถุดิบ")}
                    </button>
                  )}
                </div>
              </>
            )}
          </div>
          <div className="sa-menu-list">
            {items.length > SEARCH_FROM && (
              <input className="input" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("ค้นหาเมนู")} aria-label={t("ค้นหาเมนู")} />
            )}
            {cat === "out" && !picks && (
              <button type="button" className="sv2-btn sa-block" onClick={reopen}>
                {t("เปิดขายทุกอย่างที่หมด")}
              </button>
            )}
            {items.length > 0 && !listed.length && <PintoEmpty title={word ? t("ไม่พบเมนูนี้") : t("ไม่มีเมนูในหมวดนี้")} />}
            {items.length === 0 && <PintoEmpty title={t("ยังไม่มีเมนู")} sub={t("แตะเพิ่มเมนูเพื่อเริ่มขาย")} />}
            {groups.map((g) => (
              <section key={g.id} aria-label={g.name || t("เมนู")}>
                {g.name && (
                  <div className="sa-group-h">
                    <h2>{g.name}</h2>
                    {!picks && !word && cat !== "out" && (
                      <button type="button" onClick={() => apply(g.items, { available: !g.items.some((i) => i.available) })}>
                        {g.items.some((i) => i.available) ? t("ปิดทั้งหมวด") : t("เปิดทั้งหมวด")}
                      </button>
                    )}
                  </div>
                )}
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
      {addingCat && <CategorySheet cats={cats} items={items ?? []} ideas={ideas} reload={load} onClose={() => setAddingCat(false)} />}
      {picks && tab === "menu" && (
        <BulkBar
          picked={picked}
          cats={cats}
          allPicked={listed.length > 0 && listed.every((i) => picks.has(i.id))}
          onAll={() => setPicks(listed.every((i) => picks.has(i.id)) ? new Set() : new Set(listed.map((i) => i.id)))}
          onApply={(json) => apply(picked, json)}
          onMove={one && peers.length > 1 ? move : null}
          onClose={() => setPicks(null)}
        />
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
              // ลบแล้วเลิกทำได้ จึงไม่ต้องถามก่อน
              close();
              void apply([cur], { deleted: true });
            }}
          />
        </Sheet>
      )}
    </div>
  );
}
