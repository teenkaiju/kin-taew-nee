/** เลือกวัตถุดิบจากรายชื่อสำเร็จรูป (ค้นหา แยกหมวด เลือกหลายอย่าง) ไม่มีค่อยพิมพ์เพิ่ม · คู่กับ IngredientPicker.swift และ IngredientPicker.kt */
import { useEffect, useState } from "react";
import { api } from "@/lib/api.ts";
import { ErrorBox, Loading } from "@/components/ui.tsx";
import { t } from "@/lib/i18n.ts";
import { toast } from "@/lib/motion.tsx";
import type { Ingredient } from "@/features/shop/components/OptionsEditor.tsx";
import type { NameGroup } from "@shared/ingredient-names.ts";

type ItemLite = { id: string; name: string; ingredients?: string[] };
const flat = (s: string) => s.replace(/\s+/g, "").toLowerCase();
const MAX = 8;

/** draft = เลือกในฟอร์มเมนู (ยังไม่บันทึก คืนชื่อที่เลือก) · item = เลือกวัตถุดิบของเมนูนี้ · ไม่มี item = เพิ่มเข้าร้าน แล้วเลือกได้ว่าใช้กับเมนูไหน */
export function IngredientPicker({
  item: saved,
  draft,
  own,
  items,
  onDone,
}: {
  item?: ItemLite;
  draft?: { name: string; picked: string[]; onPick: (names: string[]) => void };
  own: Ingredient[];
  items: ItemLite[];
  onDone: () => void;
}) {
  const item = saved ?? (draft && { id: "", name: draft.name, ingredients: [] });
  const [data, setData] = useState<{ groups: NameGroup[]; suggest: string[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [picked, setPicked] = useState<string[]>(() => draft?.picked ?? own.filter((x) => item?.ingredients?.includes(x.id)).map((x) => x.name));
  const [q, setQ] = useState("");
  const [using, setUsing] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    api<{ groups: NameGroup[]; suggest: string[] }>(`/shop/ingredient-names?for=${encodeURIComponent(item?.name ?? "")}`).then(setData, (e) =>
      setError(t(e.message))
    );
  }, [item?.name]);

  const flip = (name: string) => {
    if (picked.includes(name)) return setPicked(picked.filter((x) => x !== name));
    if (item && picked.length >= MAX) return toast(t("เมนูหนึ่งเลือกวัตถุดิบได้ไม่เกิน 8 อย่าง"));
    setPicked([...picked, name]);
  };
  const find = flat(q);
  const hit = (name: string, also: string[] = []) => !find || [name, ...also].some((x) => flat(x).includes(find));
  const mine = own.filter((x) => hit(x.name));
  const groups = (data?.groups ?? []).map((g) => ({ ...g, names: g.names.filter((n) => hit(n.name, n.also)) })).filter((g) => g.names.length);
  const known = [...own.map((x) => x.name), ...(data?.groups ?? []).flatMap((g) => g.names.flatMap((n) => [n.name, ...n.also]))].some((x) => flat(x) === find);
  const typed = picked.filter((x) => !own.some((o) => o.name === x) && !data?.groups.some((g) => g.names.some((n) => n.name === x)));

  async function save(itemIds?: string[]) {
    if (draft) {
      draft.onPick(picked);
      return onDone();
    }
    setBusy(true);
    setError(null);
    try {
      await api("/shop/ingredients", { method: "POST", json: item ? { names: picked, set_item: item.id } : { names: picked, item_ids: itemIds } });
      onDone();
    } catch (e: any) {
      setError(t(e.message));
      setBusy(false);
    }
  }

  const chip = (name: string, label = name) => (
    <button key={name} type="button" className={picked.includes(name) ? "on" : ""} aria-pressed={picked.includes(name)} onClick={() => flip(name)}>
      {label}
    </button>
  );

  if (using)
    return (
      <div className="sa-pick">
        <span className="small muted">{t("เลือกเมนูที่ใช้ {0} ของหมดแล้วเมนูจะปิดให้เอง", { 0: picked.join(", ") })}</span>
        <ErrorBox message={error} />
        <div className="sa-pick-list ch-chips">
          {items.map((i) => (
            <button
              key={i.id}
              type="button"
              className={using.includes(i.id) ? "on" : ""}
              aria-pressed={using.includes(i.id)}
              onClick={() => setUsing(using.includes(i.id) ? using.filter((x) => x !== i.id) : [...using, i.id])}
            >
              {i.name}
            </button>
          ))}
        </div>
        <footer>
          <button type="button" className="btn" disabled={busy} onClick={() => setUsing(null)}>
            {t("ย้อนกลับ")}
          </button>
          <button type="button" className="btn primary" disabled={busy} onClick={() => save(using)}>
            {using.length ? t("เพิ่มและผูก {0} เมนู", { 0: using.length }) : t("เพิ่มโดยยังไม่ผูกเมนู")}
          </button>
        </footer>
      </div>
    );
  return (
    <div className="sa-pick">
      <input
        className="input"
        type="search"
        value={q}
        maxLength={40}
        onChange={(e) => setQ(e.target.value)}
        placeholder={t("ค้นหา หรือพิมพ์ชื่อใหม่")}
        aria-label={t("ค้นหาวัตถุดิบ")}
      />
      <ErrorBox message={error} />
      <div className="sa-pick-list">
        {!data && !error && <Loading />}
        {find && !known && (
          <button
            type="button"
            className="btn"
            onClick={() => {
              if (!picked.includes(q.trim())) flip(q.trim());
              setQ("");
            }}
          >
            {t("+ เพิ่ม “{0}”", { 0: q.trim() })}
          </button>
        )}
        {!find && !!data?.suggest.length && (
          <section>
            <h3>{t("แนะนำสำหรับเมนูนี้")}</h3>
            <div className="ch-chips">{data.suggest.map((n) => chip(n))}</div>
          </section>
        )}
        {!find && typed.length > 0 && (
          <section>
            <h3>{t("พิมพ์เพิ่มเอง")}</h3>
            <div className="ch-chips">{typed.map((n) => chip(n))}</div>
          </section>
        )}
        {mine.length > 0 && (item || find) && (
          <section>
            <h3>{t("ร้านมีอยู่แล้ว")}</h3>
            <div className="ch-chips">
              {item ? (
                mine.map((x) => chip(x.name, x.available ? x.name : t("{0} (หมด)", { 0: x.name })))
              ) : (
                <span className="small muted">{mine.map((x) => x.name).join(" · ")}</span>
              )}
            </div>
          </section>
        )}
        {groups.map((g) => (
          <section key={g.title}>
            <h3>{t(g.title)}</h3>
            <div className="ch-chips">{g.names.map((n) => chip(n.name))}</div>
          </section>
        ))}
      </div>
      <footer>
        <button
          type="button"
          className="btn primary"
          disabled={busy || !data || (!item && !picked.length)}
          onClick={() => (item || !items.length ? save() : setUsing([]))}
        >
          {draft
            ? t("ใช้ {0}/8 อย่างนี้", { 0: picked.length })
            : item
              ? t("บันทึก {0}/8 อย่าง", { 0: picked.length })
              : picked.length
                ? t("ต่อไป · เลือกแล้ว {0} อย่าง", { 0: picked.length })
                : t("แตะเลือกวัตถุดิบ")}
        </button>
      </footer>
    </div>
  );
}
