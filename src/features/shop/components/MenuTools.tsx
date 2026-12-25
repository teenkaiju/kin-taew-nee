/** เครื่องมือหน้าเมนู: จัดหมวด (ชื่อ ลำดับ ลบ) · แถบแก้หลายเมนู */
import { useState, type FormEvent } from "react";
import { api, baht } from "@/lib/api.ts";
import { ErrorBox } from "@/components/ui.tsx";
import { t } from "@/lib/i18n.ts";
import { Sheet } from "@/features/shop/components/Sheet.tsx";
import { shopAsk } from "@/features/shop/components/ShopAsk.tsx";
import type { MenuItem } from "@/features/shop/components/ItemForm.tsx";
import { Glyph } from "@/features/shop/icons.tsx";

export type Cat = { id: string; name: string };

/** จัดหมวด: แตะชื่อสำเร็จรูปเพื่อเพิ่ม · เปลี่ยนชื่อ เลื่อนลำดับ ลบ (เมนูไม่หาย) */
export function CategorySheet({
  cats,
  items,
  ideas,
  reload,
  onClose,
}: {
  cats: Cat[];
  items: MenuItem[];
  ideas: string[];
  reload: () => Promise<void>;
  onClose: () => void;
}) {
  const [name, setName] = useState("");
  const [editing, setEditing] = useState<Cat | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function go(fn: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await fn();
      await reload();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  const add = (n: string) => go(() => api("/shop/menu/categories", { method: "POST", json: { name: n } }));
  function submit(e: FormEvent) {
    e.preventDefault();
    const n = name.trim();
    if (n) void add(n).then(() => setName(""));
  }
  function move(i: number, d: number) {
    const ids = cats.map((c) => c.id);
    [ids[i], ids[i + d]] = [ids[i + d], ids[i]];
    void go(() => api("/shop/menu/order", { method: "PUT", json: { categories: ids } }));
  }
  async function remove(c: Cat) {
    const n = items.filter((i) => i.category_id === c.id).length;
    const ok = await shopAsk({
      title: t("ลบหมวด {0}?", { 0: c.name }),
      body: n ? t("เมนู {0} รายการในหมวดนี้ไม่หาย จะย้ายไปอยู่ ไม่มีหมวด", { 0: n }) : undefined,
      ok: t("ลบหมวด"),
      danger: true,
    });
    if (ok) void go(() => api(`/shop/menu/categories/${c.id}`, { method: "PATCH", json: { deleted: true } }));
  }
  return (
    <Sheet title={t("จัดหมวด")} sub={t("ลูกค้าเห็นตามลำดับนี้ · หมวดที่ไม่มีเมนูไม่ขึ้นให้ลูกค้าเห็น")} wide onClose={onClose}>
      <div className="stack" style={{ gap: 16 }}>
        <ErrorBox message={error} />
        {cats.length > 0 && (
          <ul className="sa-catlist">
            {cats.map((c, i) => (
              <li key={c.id}>
                {editing?.id === c.id ? (
                  <form
                    className="row grow"
                    style={{ gap: 8 }}
                    onSubmit={(e) => {
                      e.preventDefault();
                      const n = editing.name.trim();
                      if (n && n !== c.name) void go(() => api(`/shop/menu/categories/${c.id}`, { method: "PATCH", json: { name: n } }));
                      setEditing(null);
                    }}
                  >
                    <input
                      className="input grow"
                      autoFocus
                      maxLength={40}
                      aria-label={t("ชื่อหมวด")}
                      value={editing.name}
                      onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                    />
                    <button className="sv2-btn">{t("บันทึก")}</button>
                  </form>
                ) : (
                  <>
                    <button type="button" className="name" onClick={() => setEditing(c)} aria-label={t("เปลี่ยนชื่อ {0}", { 0: c.name })}>
                      <strong>{c.name}</strong>
                      <span>{t("{0} เมนู", { 0: items.filter((x) => x.category_id === c.id).length })}</span>
                    </button>
                    <button
                      type="button"
                      className="sa-round"
                      disabled={busy || i === 0}
                      onClick={() => move(i, -1)}
                      aria-label={t("เลื่อน {0} ขึ้น", { 0: c.name })}
                    >
                      <Glyph name="chev-u" />
                    </button>
                    <button
                      type="button"
                      className="sa-round"
                      disabled={busy || i === cats.length - 1}
                      onClick={() => move(i, 1)}
                      aria-label={t("เลื่อน {0} ลง", { 0: c.name })}
                    >
                      <Glyph name="chev-d" />
                    </button>
                    <button type="button" className="sa-round" disabled={busy} onClick={() => remove(c)} aria-label={t("ลบหมวด {0}", { 0: c.name })}>
                      <Glyph name="trash" />
                    </button>
                  </>
                )}
              </li>
            ))}
          </ul>
        )}
        {ideas.length > 0 && (
          <div className="field">
            {t("แตะเพื่อเพิ่ม")}
            <div className="sa-chips">
              {ideas.map((n) => (
                <button key={n} type="button" className="chip" disabled={busy} onClick={() => add(n)}>
                  + {n}
                </button>
              ))}
            </div>
          </div>
        )}
        <form className="field" onSubmit={submit}>
          <label htmlFor="cat-new">{t("หรือพิมพ์ชื่อหมวดเอง")}</label>
          <div className="row" style={{ gap: 8 }}>
            <input id="cat-new" className="input grow" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} placeholder={t("เช่น เครื่องดื่ม")} />
            <button className="sv2-btn" disabled={busy || !name.trim()}>
              {t("เพิ่ม")}
            </button>
          </div>
        </form>
      </div>
    </Sheet>
  );
}

const STEPS = [5, 10, 20];

/** แถบล่างตอนเลือกหลายเมนู */
export function BulkBar({
  picked,
  cats,
  onAll,
  allPicked,
  onApply,
  onMove,
  onClose,
}: {
  picked: MenuItem[];
  cats: Cat[];
  onAll: () => void;
  allPicked: boolean;
  onApply: (json: Record<string, unknown>) => Promise<boolean>;
  onMove: ((d: number) => void) | null;
  onClose: () => void;
}) {
  const [sheet, setSheet] = useState<"price" | "cat" | null>(null);
  const [sign, setSign] = useState(1);
  const [amount, setAmount] = useState("5");
  const add = sign * Math.round(Number(amount) * 100);
  const n = picked.length;
  const done = async (json: Record<string, unknown>) => {
    if (await onApply(json)) setSheet(null);
  };
  return (
    <>
      <div className="sa-bulk" role="region" aria-label={t("แก้หลายเมนู")}>
        <div className="row between">
          <strong>{n ? t("เลือกแล้ว {0} เมนู", { 0: n }) : t("แตะเมนูที่จะแก้")}</strong>
          <span className="row" style={{ gap: 4 }}>
            <button type="button" className="link" onClick={onAll}>
              {allPicked ? t("ไม่เลือกเลย") : t("เลือกทั้งหมด")}
            </button>
            <button type="button" className="link" onClick={onClose}>
              {t("เสร็จ")}
            </button>
          </span>
        </div>
        <div className="acts">
          <button type="button" disabled={!n} onClick={() => done({ available: true })}>
            {t("เปิดขาย")}
          </button>
          <button type="button" disabled={!n} onClick={() => done({ available: false })}>
            {t("ปิดขาย")}
          </button>
          <button type="button" disabled={!n} onClick={() => setSheet("price")} aria-haspopup="dialog">
            {t("แก้ราคา")}
          </button>
          <button type="button" disabled={!n || !cats.length} onClick={() => setSheet("cat")} aria-haspopup="dialog">
            {t("ย้ายหมวด")}
          </button>
          {onMove && (
            <>
              <button type="button" onClick={() => onMove(-1)}>
                {t("เลื่อนขึ้น")}
              </button>
              <button type="button" onClick={() => onMove(1)}>
                {t("เลื่อนลง")}
              </button>
            </>
          )}
          <button type="button" className="bad" disabled={!n} onClick={() => done({ deleted: true })}>
            {t("ลบ")}
          </button>
        </div>
      </div>
      {sheet === "cat" && (
        <Sheet title={t("ย้าย {0} เมนูไปหมวด", { 0: n })} onClose={() => setSheet(null)}>
          <div className="sa-chips">
            {cats.map((c) => (
              <button key={c.id} type="button" className="chip" onClick={() => done({ category_id: c.id })}>
                {c.name}
              </button>
            ))}
            <button type="button" className="chip" onClick={() => done({ category_id: null })}>
              {t("ไม่มีหมวด")}
            </button>
          </div>
        </Sheet>
      )}
      {sheet === "price" && (
        <Sheet title={t("แก้ราคา {0} เมนู", { 0: n })} onClose={() => setSheet(null)}>
          <form
            className="stack"
            style={{ gap: 14 }}
            onSubmit={(e) => {
              e.preventDefault();
              if (add) void done({ price_add: add });
            }}
          >
            <div className="sa-chips" role="group" aria-label={t("ขึ้นหรือลดราคา")}>
              <button type="button" className={`chip${sign > 0 ? " on" : ""}`} aria-pressed={sign > 0} onClick={() => setSign(1)}>
                {t("ขึ้นราคา")}
              </button>
              <button type="button" className={`chip${sign < 0 ? " on" : ""}`} aria-pressed={sign < 0} onClick={() => setSign(-1)}>
                {t("ลดราคา")}
              </button>
            </div>
            <label className="field">
              {t("เมนูละกี่บาท")}
              <input
                className="input"
                type="number"
                inputMode="decimal"
                min={0.25}
                step={0.25}
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </label>
            <div className="sa-chips">
              {STEPS.map((s) => (
                <button key={s} type="button" className="chip" onClick={() => setAmount(String(s))}>
                  {s}
                </button>
              ))}
            </div>
            {!!add && picked[0] && (
              <p className="small muted">
                {t("เช่น {0} จาก {1} เป็น {2}", { 0: picked[0].name, 1: baht(picked[0].price), 2: baht(Math.max(0, picked[0].price + add)) })}
              </p>
            )}
            <button className="sv2-btn primary sa-block" disabled={!add}>
              {t("ใช้ราคาใหม่")}
            </button>
          </form>
        </Sheet>
      )}
    </>
  );
}
