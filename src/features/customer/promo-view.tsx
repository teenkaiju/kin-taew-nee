/** โปรของร้านฝั่งลูกค้า: บรรทัดตะกร้า (รวมชุดคอมโบ) และการ์ดโปรในหน้าร้าน/หน้าโปร */
import { baht } from "@/lib/api.ts";
import { parseLineKey, type Cart } from "@/lib/cart.ts";
import { describeChoices } from "@shared/menu.ts";
import { comboIdOf, comboKey, type PromoKind, type PromoSchedule } from "@shared/promo.ts";
import { locale, t } from "@/lib/i18n.ts";
import type { ShopDetail } from "./pages/ShopPage.tsx";
import { thumbUrl } from "@/lib/thumb.ts";

export type PublicPromo = {
  id: string;
  kind: PromoKind;
  name: string;
  schedule: PromoSchedule;
  ends_at: number | null;
  text: string;
  available: boolean;
  /** คอมโบเท่านั้น */
  price?: number;
  normal?: number;
  image_url?: string | null;
};
export type Deal = { kind: "item" | "bogo"; saving: number; name: string };

export type CartLine = {
  key: string;
  id: string;
  name: string;
  price: number;
  qty: number;
  optText: string | null;
  choices: string[];
  note: string;
  combo: boolean;
  image_url?: string | null;
};

/** บรรทัดในตะกร้าที่ยังมีอยู่ในร้าน (คอมโบที่หมดเวลาแล้วหายไปเอง) */
export function cartLines(data: ShopDetail | null, cart: Cart): CartLine[] {
  const byId = new Map((data?.items ?? []).map((i) => [i.id, i]));
  const combos = new Map((data?.promos ?? []).filter((p) => p.kind === "combo").map((p) => [p.id, p]));
  return Object.entries(cart).flatMap(([key, qty]): CartLine[] => {
    if (qty <= 0) return [];
    const p = parseLineKey(key);
    const cid = comboIdOf(p.id);
    if (cid) {
      const c = combos.get(cid);
      if (!c || c.price == null) return [];
      return [{ key, id: p.id, name: c.name, price: c.price, qty, optText: c.text, choices: [], note: p.note, combo: true, image_url: c.image_url }];
    }
    const it = byId.get(p.id);
    if (!it) return [];
    const d = describeChoices(it.options, p.choices);
    return [
      {
        key,
        id: it.id,
        name: it.name,
        price: it.price + d.extra,
        qty,
        optText: d.text || null,
        choices: p.choices,
        note: p.note,
        combo: false,
        image_url: it.image_url,
      },
    ];
  });
}

/** "ถึง 16:00" (ช่วงเวลาวันนี้) หรือ "ถึง 31 ธ.ค." (วันหมด) */
export function promoUntil(p: Pick<PublicPromo, "schedule" | "ends_at">): string {
  if (p.schedule) {
    const m = p.schedule.to;
    return t("ถึง {0} วันนี้", { 0: `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}` });
  }
  if (p.ends_at) return t("ถึง {0}", { 0: new Date(p.ends_at * 1000).toLocaleDateString(locale(), { day: "numeric", month: "short" }) });
  return "";
}

const KIND_TH: Record<PromoKind, string> = { combo: "คอมโบ", item: "ลดราคา", spend: "ซื้อครบ", bogo: "1 แถม 1" };

/** การ์ดโปร: คอมโบกดเพิ่มลงตะกร้าได้ · โปรอื่นเป็นข้อมูล (ลดให้อัตโนมัติในตะกร้า) */
export function PromoCards({
  promos,
  inCart,
  onAdd,
  canAdd,
  big = false,
}: {
  promos: PublicPromo[];
  inCart: (key: string) => number;
  onAdd: (key: string) => void;
  canAdd: boolean;
  big?: boolean;
}) {
  if (!promos.length) return null;
  const sorted = [...promos].sort((a, b) => Number(b.available) - Number(a.available) || Number(b.kind === "combo") - Number(a.kind === "combo"));
  return (
    <div className="stack" style={{ gap: 8 }}>
      {sorted.map((p) => {
        const until = promoUntil(p);
        if (p.kind === "combo") {
          const key = comboKey(p.id);
          const q = inCart(key);
          return (
            <div key={p.id} className={`list-row promo-row${p.available ? "" : " off"}`} style={{ alignItems: "center" }}>
              <div className="promo-thumb" style={big ? { width: 72, height: 72 } : undefined}>
                {p.image_url ? <img src={thumbUrl(p.image_url)!} alt="" loading="lazy" /> : t("โปร")}
              </div>
              <div className="stack spacer" style={{ gap: 2, minWidth: 0 }}>
                <div className="row" style={{ gap: 6 }}>
                  <span className="badge brand">{t("โปร")}</span>
                  <strong style={{ fontSize: 15 }}>{p.name}</strong>
                </div>
                <span className="small muted">
                  {p.text}
                  {until ? ` · ${until}` : ""}
                </span>
                <span>
                  <b className="price">{baht(p.price!)}</b> {p.normal! > p.price! && <s className="small muted">{baht(p.normal!)}</s>}
                  {!p.available && <span className="small muted"> · {t("หมดแล้ว · ของในเซ็ตหมด")}</span>}
                </span>
              </div>
              {p.available && (
                <>
                  {q > 0 && (
                    <span className="in-cart">
                      {q} {t("ในตะกร้า")}
                    </span>
                  )}
                  <button
                    className={`round-add${q > 0 ? "" : " ghost"}`}
                    style={{ width: 44, height: 44, borderRadius: 22 }}
                    aria-label={t("เพิ่ม {0}", { 0: p.name })}
                    onClick={() => onAdd(key)}
                    disabled={!canAdd}
                  >
                    +
                  </button>
                </>
              )}
            </div>
          );
        }
        return (
          <div
            key={p.id}
            className={`row promo-row${p.available ? "" : " off"}`}
            style={{ gap: 10, border: "1px solid var(--line)", borderRadius: 12, padding: "10px 12px" }}
          >
            <span className="promo-thumb" style={{ width: 40, height: 40 }} aria-hidden="true">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M3 12V4h8l10 10-8 8z" />
                <circle cx="7.5" cy="8.5" r="1.5" />
              </svg>
            </span>
            <span className="stack spacer" style={{ gap: 0, minWidth: 0 }}>
              <strong style={{ fontSize: 15 }}>{p.name}</strong>
              <span className="small muted">
                {t(KIND_TH[p.kind])} · {p.text}
                {" · "}
                {p.available ? t("ลดอัตโนมัติในตะกร้า") : t("หมดแล้ววันนี้")}
                {until ? ` · ${until}` : ""}
              </span>
            </span>
          </div>
        );
      })}
    </div>
  );
}
