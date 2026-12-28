import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api.ts";
import { useOnShopLive } from "@/features/shop/live.ts";
import { fetchRecent, last } from "@/lib/recent.ts";
import { ErrorBox, Loading } from "@/components/ui.tsx";
import { toast } from "@/lib/motion.tsx";
import { t } from "@/lib/i18n.ts";
import { PintoEmpty, Switch } from "@/features/shop/components/Sheet.tsx";

type Item = { id: string; name: string; available: number; sellable: number };
type Ing = { id: string; name: string; available: number };
type Menu = { items: Item[]; ingredients?: Ing[] };

/** วัตถุดิบเป็นปุ่ม: แตะเมื่อหมด เมนูที่ใช้ปิดตามเอง (ของหมดขึ้นก่อน) */
export function StockGrid({ list, onToggle, limit }: { list: Ing[]; onToggle: (x: Ing) => void; /** พับไว้: ของหมดเห็นครบเสมอ */ limit?: number }) {
  if (!list.length) return null;
  return (
    <div className="sa-stock">
      {[...list]
        .sort((a, b) => a.available - b.available)
        .filter((x, n) => limit == null || n < limit || !x.available)
        .map((x) => (
          <button key={x.id} className={x.available ? "" : "out"} aria-pressed={!x.available} onClick={() => onToggle(x)}>
            <b>{x.name}</b>
            <span>{x.available ? t("มีของ") : t("หมด")}</span>
          </button>
        ))}
    </div>
  );
}

/** หน้า "ของหมด" ของพนักงานหน้าร้าน/ครัว: เปิดปิดขายอย่างเดียว */
export function SoldOutQuick() {
  const [kept] = useState(() => last<Menu>("/shop/menu"));
  const [items, setItems] = useState<Item[] | null>(kept?.items ?? null);
  const [ings, setIngs] = useState<Ing[]>(kept?.ingredients ?? []);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(
    () =>
      fetchRecent<Menu>("/shop/menu")
        .then((r) => {
          setItems(r.items);
          setIngs(r.ingredients ?? []);
          setError(null);
        })
        .catch((e) => setError(e.message)),
    []
  );
  useEffect(() => {
    load();
  }, [load]);
  useOnShopLive(load);

  /** เปลี่ยนบนจอทันที แล้วโหลดของจริงมาแทน (บันทึกไม่ได้ก็กลับเป็นของเดิม) */
  async function save(path: string, available: boolean) {
    try {
      await api(path, { method: "PATCH", json: { available } });
    } catch (e: any) {
      toast(e.message);
    }
    load();
  }
  function toggleIng(x: Ing) {
    setIngs((l) => l.map((y) => (y.id === x.id ? { ...y, available: x.available ? 0 : 1 } : y)));
    void save(`/shop/ingredients/${x.id}`, !x.available);
  }
  function toggle(i: Item) {
    if (i.available && !i.sellable) return toast(t("เปิดวัตถุดิบที่หมดก่อน ถึงจะขายเมนูนี้ได้"));
    setItems((l) => l?.map((x) => (x.id === i.id ? { ...x, available: i.available ? 0 : 1, sellable: i.available ? 0 : 1 } : x)) ?? null);
    void save(`/shop/menu/items/${i.id}`, !i.available);
  }

  return (
    <div className="sa-page">
      <h1>{t("ของหมด")}</h1>
      <ErrorBox message={error} />
      <p className="small muted">{t("แตะวัตถุดิบที่หมด เมนูที่ใช้จะปิดให้เอง · แก้เมนูและราคาได้เฉพาะเจ้าของร้าน")}</p>
      <StockGrid list={ings} onToggle={toggleIng} />
      {!items ? (
        !error && <Loading />
      ) : items.length === 0 ? (
        <PintoEmpty title={t("ยังไม่มีเมนู")} />
      ) : (
        <ul className="sa-items">
          {items.map((i) => (
            <li key={i.id} className="sa-item">
              <span className="txt">
                <strong className={i.sellable ? "" : "off"}>{i.name}</strong>
                {!i.sellable && <span className="why">{i.available ? t("วัตถุดิบหมด") : t("ปิดขายไว้")}</span>}
              </span>
              <Switch on={!!i.sellable} label={t("ขาย {0}", { 0: i.name })} onChange={() => toggle(i)} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
