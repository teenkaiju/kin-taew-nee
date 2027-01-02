/** ฟอร์มเมนูหน้าเดียวครบ (เพิ่มและแก้): รูป ชื่อ ราคา หมวด คำอธิบาย ตัวเลือก วัตถุดิบ เปิดขาย · บังคับแค่ชื่อกับราคา */
import { useEffect, useMemo, useState } from "react";
import { api, baht, upload } from "@/lib/api.ts";
import { useImageCrop } from "@/components/ImageCrop.tsx";
import { makeThumb } from "@/lib/image.ts";
import { thumbUrl } from "@/lib/thumb.ts";
import { ErrorBox } from "@/components/ui.tsx";
import type { OptGroup } from "@shared/menu.ts";
import { OptionsEditor, type Ingredient } from "@/features/shop/components/OptionsEditor.tsx";
import { IngredientPicker } from "@/features/shop/components/IngredientPicker.tsx";
import { Switch } from "@/features/shop/components/Sheet.tsx";
import { Glyph } from "@/features/shop/icons.tsx";
import { toast } from "@/lib/motion.tsx";
import { t } from "@/lib/i18n.ts";
import { ShortAbout } from "@/components/ShortAbout.tsx";

export type MenuItem = {
  id: string;
  name: string;
  price: number;
  description?: string | null;
  available: number;
  sellable: number;
  stock_out: string[];
  ingredients: string[];
  category_id: string | null;
  image_url: string | null;
  options: OptGroup[];
};
type Draft = { name: string; price: string; category_id: string; description: string; options: OptGroup[]; ingredients: string[]; available: boolean };
const EMPTY: Draft = { name: "", price: "", category_id: "", description: "", options: [], ingredients: [], available: true };

/** ร่างของเมนูใหม่ (เครื่องนี้เท่านั้น): ปิดแผ่นไปแล้วกลับมาทำต่อได้ */
const KEY = "ktn.menu-draft";
const readDraft = (): Draft | null => {
  try {
    const d = JSON.parse(localStorage.getItem(KEY) ?? "null");
    return d && typeof d.name === "string" ? { ...EMPTY, ...d } : null;
  } catch {
    return null;
  }
};
const keepDraft = (d: Draft | null) => {
  try {
    if (d && JSON.stringify({ ...d, category_id: "" }) !== JSON.stringify(EMPTY)) localStorage.setItem(KEY, JSON.stringify(d));
    else localStorage.removeItem(KEY);
  } catch {}
};

export function ItemForm({
  item,
  items,
  cats,
  ings,
  startCat,
  onSaved,
  onDelete,
}: {
  item?: MenuItem;
  items: MenuItem[];
  cats: { id: string; name: string }[];
  ings: Ingredient[];
  startCat?: string;
  /** more = เพิ่มเมนูต่อ แผ่นยังเปิดอยู่ */
  onSaved: (more: boolean) => void;
  onDelete?: () => void;
}) {
  const nameOf = (id: string) => ings.find((x) => x.id === id)?.name;
  const fill = (i: MenuItem): Draft => ({
    name: i.name,
    price: String(i.price / 100),
    category_id: i.category_id ?? "",
    description: i.description ?? "",
    options: i.options,
    ingredients: i.ingredients.map(nameOf).filter((x): x is string => !!x),
    available: !!i.available,
  });
  const [kept] = useState(() => (item ? null : readDraft()));
  const [d, setD] = useState<Draft>(() => (item ? fill(item) : (kept ?? { ...EMPTY, category_id: startCat ?? "" })));
  const [resumed, setResumed] = useState(!!kept);
  const [photo, setPhoto] = useState<File | null>(null);
  const [step, setStep] = useState<"options" | "ingredients" | null>(null);
  const [newCat, setNewCat] = useState<string | null>(null);
  const [extraCats, setExtraCats] = useState<{ id: string; name: string }[]>([]);
  const [suggest, setSuggest] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const crop = useImageCrop("menu", setPhoto);
  const set = (p: Partial<Draft>) => {
    setError(null);
    setD((x) => ({ ...x, ...p }));
  };
  const allCats = [...cats, ...extraCats.filter((x) => !cats.some((c) => c.id === x.id))];
  const preview = useMemo(() => (photo ? URL.createObjectURL(photo) : null), [photo]);
  useEffect(() => () => void (preview && URL.revokeObjectURL(preview)), [preview]);
  useEffect(() => {
    if (!item) keepDraft(d);
  }, [d, item]);
  // แนะนำวัตถุดิบหลังหยุดพิมพ์ชื่อ
  const name = d.name.trim();
  useEffect(() => {
    if (name.length < 2) return setSuggest([]);
    let live = true;
    const id = setTimeout(() => {
      api<{ suggest: string[] }>(`/shop/ingredient-names?for=${encodeURIComponent(name)}`).then(
        (r) => live && setSuggest(r.suggest),
        () => {}
      );
    }, 500);
    return () => {
      live = false;
      clearTimeout(id);
    };
  }, [name]);
  const chips = [...d.ingredients, ...suggest.filter((x) => !d.ingredients.includes(x))];
  const src = preview ?? (item?.image_url ? thumbUrl(item.image_url) : null);
  // 0 บาทตั้งได้ (เมนูฟรี หรือราคาขึ้นกับตัวเลือก) แต่ต้องใส่เลขมา
  const satang = String(d.price).trim() === "" ? NaN : Math.round(Number(d.price) * 100);

  async function addCat() {
    const n = newCat?.trim();
    if (!n) return;
    setError(null);
    try {
      const same = allCats.find((c) => c.name === n);
      const id = same?.id ?? (await api<{ id: string }>("/shop/menu/categories", { method: "POST", json: { name: n } })).id;
      if (!same) setExtraCats([...extraCats, { id, name: n }]);
      set({ category_id: id });
      setNewCat(null);
    } catch (e: any) {
      setError(t(e.message));
    }
  }

  async function save(more: boolean) {
    if (!name) return setError(t("ใส่ชื่อเมนูก่อน"));
    if (!(satang >= 0)) return setError(t("ใส่ราคาก่อน"));
    setBusy(true);
    setError(null);
    const json = {
      name,
      price: satang,
      category_id: d.category_id || null,
      description: d.description,
      options: d.options,
      ingredient_names: d.ingredients,
      available: d.available,
    };
    try {
      const id = item ? item.id : (await api<{ id: string }>("/shop/menu/items", { method: "POST", json })).id;
      if (item) await api(`/shop/menu/items/${id}`, { method: "PATCH", json });
      let photoOk = true;
      if (photo)
        photoOk = await upload(`/shop/menu/items/${id}/image`, photo, await makeThumb(photo, "menu")).then(
          () => true,
          () => false
        );
      toast(!photoOk ? t("บันทึกเมนูแล้ว แต่รูปส่งไม่ผ่าน แตะเมนูเพื่อใส่รูปใหม่") : item ? t("บันทึกแล้ว") : t("เพิ่ม {0} แล้ว", { 0: name }));
      if (!item) keepDraft(null);
      if (more) {
        setD({ ...EMPTY, category_id: d.category_id });
        setPhoto(null);
        setResumed(false);
      }
      onSaved(more);
    } catch (e: any) {
      setError(t(e.message));
    } finally {
      setBusy(false);
    }
  }

  if (step === "options")
    return (
      <OptionsEditor
        itemName={name || t("เมนูใหม่")}
        initial={d.options}
        ingredients={ings}
        onPick={(options) => set({ options })}
        onDone={() => setStep(null)}
      />
    );
  if (step === "ingredients")
    return (
      <IngredientPicker
        draft={{ name, picked: d.ingredients, onPick: (ingredients) => set({ ingredients }) }}
        own={ings}
        items={items}
        onDone={() => setStep(null)}
      />
    );

  return (
    <form
      className="mi"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        save(false);
      }}
    >
      {crop.dialog}
      {resumed && (
        <div className="mi-note" role="status">
          <span>{t("ทำต่อจากที่กรอกค้างไว้ (รูปต้องใส่ใหม่)")}</span>
          <button
            type="button"
            onClick={() => {
              setD({ ...EMPTY, category_id: startCat ?? "" });
              setResumed(false);
            }}
          >
            {t("เริ่มใหม่")}
          </button>
        </div>
      )}
      {!item && items.length > 0 && !name && (
        <label className="field">
          {t("คัดลอกจากเมนูเดิม (ไม่บังคับ)")}
          <select
            className="input"
            value=""
            onChange={(e) => {
              const from = items.find((x) => x.id === e.target.value);
              if (from) setD({ ...fill(from), available: true });
            }}
          >
            <option value="">{t("เลือกเมนู")}</option>
            {items.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </select>
        </label>
      )}
      <div className="mi-top">
        <label className="mi-photo">
          {src ? (
            <img src={src} alt="" />
          ) : (
            <span>
              <Glyph name="camera" size={26} />
              {t("ใส่รูป")}
            </span>
          )}
          {src && <small>{t("เปลี่ยนรูป")}</small>}
          <input
            type="file"
            accept="image/*"
            aria-label={src ? t("เปลี่ยนรูป") : t("ใส่รูป")}
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) crop.pick(f);
            }}
          />
        </label>
        <div className="mi-main">
          <label className="field">
            {t("ชื่อเมนู")}
            <input className="input" maxLength={80} value={d.name} onChange={(e) => set({ name: e.target.value })} placeholder={t("เช่น ข้าวกะเพราหมูสับ")} />
          </label>
          <label className="field">
            {t("ราคา (บาท)")}
            <input className="input" type="number" min="0" step="0.5" inputMode="decimal" value={d.price} onChange={(e) => set({ price: e.target.value })} />
          </label>
        </div>
      </div>

      <section>
        <h3>{t("หมวด")}</h3>
        <div className="ch-chips">
          {[{ id: "", name: t("ไม่ระบุ") }, ...allCats].map((c) => (
            <button
              key={c.id}
              type="button"
              className={d.category_id === c.id ? "on" : ""}
              aria-pressed={d.category_id === c.id}
              onClick={() => set({ category_id: c.id })}
            >
              {c.name}
            </button>
          ))}
          {newCat === null && (
            <button type="button" className="dash" onClick={() => setNewCat("")}>
              {t("+ หมวดใหม่")}
            </button>
          )}
        </div>
        {newCat !== null && (
          <div className="mi-line">
            <input
              className="input"
              autoFocus
              maxLength={40}
              value={newCat}
              aria-label={t("ชื่อหมวดใหม่")}
              placeholder={t("เช่น เครื่องดื่ม")}
              onChange={(e) => setNewCat(e.target.value)}
              onKeyDown={(e) => {
                if (e.key !== "Enter") return;
                e.preventDefault();
                addCat();
              }}
            />
            <button type="button" className="btn" disabled={!newCat.trim()} onClick={addCat}>
              {t("เพิ่ม")}
            </button>
          </div>
        )}
      </section>

      <section>
        <h3>
          {t("วัตถุดิบหลัก")} <small>{t("หมดตัวไหน เมนูนี้ปิดให้เอง")}</small>
        </h3>
        <div className="ch-chips">
          {chips.map((n) => {
            const on = d.ingredients.includes(n);
            return (
              <button
                key={n}
                type="button"
                className={on ? "on" : ""}
                aria-pressed={on}
                onClick={() => {
                  if (on) set({ ingredients: d.ingredients.filter((x) => x !== n) });
                  else if (d.ingredients.length < 8) set({ ingredients: [...d.ingredients, n] });
                  else toast(t("เมนูหนึ่งเลือกวัตถุดิบได้ไม่เกิน 8 อย่าง"));
                }}
              >
                {on ? n : `+ ${n}`}
              </button>
            );
          })}
          <button type="button" className="dash" onClick={() => setStep("ingredients")}>
            {t("เลือกจากรายชื่อ")}
          </button>
        </div>
      </section>

      <section>
        <h3>{t("ตัวเลือก")}</h3>
        <button type="button" className="mi-row" onClick={() => setStep("options")}>
          <span>
            {d.options.length ? d.options.map((g) => `${g.name}: ${g.choices.map((x) => x.name).join(", ")}`).join(" · ") : t("เช่น ธรรมดา/พิเศษ หรือเพิ่มไข่ดาว")}
          </span>
          <Glyph name="chev-r" size={16} />
        </button>
      </section>

      <label className="field">
        <span className="row between">
          {t("คำอธิบาย (ไม่บังคับ)")}
          <small className="muted" aria-live="polite">
            {d.description.length}/200
          </small>
        </span>
        <textarea className="input" rows={2} maxLength={200} value={d.description} onChange={(e) => set({ description: e.target.value })} />
        <small className="muted">{t("หน้าร้านแสดงไม่เกิน 2 บรรทัด ที่เหลือลูกค้ากดอ่านต่อได้")}</small>
      </label>

      <div className="mi-line between">
        <span>{t("เปิดขายทันที")}</span>
        <Switch on={d.available} label={t("เปิดขายทันที")} onChange={() => set({ available: !d.available })} />
      </div>

      {name && satang >= 0 && (
        <section>
          <h3>{t("ลูกค้าเห็นแบบนี้")}</h3>
          <div className={`mi-preview${d.available ? "" : " off"}`}>
            {src ? <img src={src} alt="" /> : <span className="none" />}
            <span>
              <strong>{name}</strong>
              {d.description.trim() && <ShortAbout text={d.description.trim()} />}
              <b>{baht(satang)}</b>
            </span>
            {!d.available && <em>{t("หมด")}</em>}
          </div>
        </section>
      )}

      <footer className="mi-foot">
        <ErrorBox message={error} />
        <button className="btn primary" disabled={busy}>
          {busy ? t("กำลังบันทึก…") : item ? t("บันทึก") : t("เพิ่มเมนู")}
        </button>
        {!item && (
          <button type="button" className="btn" disabled={busy} onClick={() => save(true)}>
            {t("เพิ่มต่ออีกเมนู")}
          </button>
        )}
        {onDelete && (
          <button type="button" className="mi-del" disabled={busy} onClick={onDelete}>
            {t("ลบเมนู")}
          </button>
        )}
      </footer>
    </form>
  );
}
