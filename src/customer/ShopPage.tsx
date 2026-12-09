import { useEffect, useMemo, useState } from "react";
import { api, baht } from "../lib/api.ts";
import { useCart } from "../lib/cart.ts";
import { Link } from "../lib/router.tsx";
import { BackBar, ErrorBox, Loading } from "../lib/ui.tsx";

export type MenuItem = { id: string; category_id: string | null; name: string; description: string; price: number; available: number; image_url: string | null };
export type ShopDetail = {
  shop: {
    id: string;
    image_url: string | null;
    name: string;
    description: string;
    is_open: boolean;
    methods: { pickup: boolean; delivery: boolean; dinein: boolean };
    delivery_summary: string;
    prep_minutes: number;
  };
  categories: { id: string; name: string }[];
  items: MenuItem[];
};

export default function ShopPage({ shopId }: { shopId: string }) {
  const [data, setData] = useState<ShopDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cart, setCart] = useCart(shopId);
  const [cat, setCat] = useState<string>("all");

  useEffect(() => {
    api<ShopDetail>(`/shops/${shopId}`).then(setData).catch((e) => setError(e.message));
  }, [shopId]);

  const { count, total } = useMemo(() => {
    let count = 0;
    let total = 0;
    for (const it of data?.items ?? []) {
      const q = cart[it.id] ?? 0;
      count += q;
      total += q * it.price;
    }
    return { count, total };
  }, [cart, data]);

  if (error) return <div className="phone"><BackBar href="/" title="ร้าน" /><div className="phone-body"><ErrorBox message={error} /></div></div>;
  if (!data) return <Loading />;
  const { shop, categories, items } = data;
  const shown = items.filter((i) => cat === "all" || i.category_id === cat);
  const add = (id: string, d: number) => setCart({ ...cart, [id]: Math.max(0, (cart[id] ?? 0) + d) });

  return (
    <div className="phone">
      <BackBar href="/" title={shop.name} />
      <div className="cover" aria-hidden={!shop.image_url}>
        {shop.image_url ? <img src={shop.image_url} alt={`รูปร้าน ${shop.name}`} /> : shop.name.slice(0, 1)}
      </div>
      <div className="phone-body">
        <div className="stack" style={{ gap: 6 }}>
          <span className={`badge ${shop.is_open ? "ok" : "bad"}`} style={{ alignSelf: "flex-start" }}>
            {shop.is_open ? "เปิดอยู่" : "ปิดอยู่ · สั่งไม่ได้ตอนนี้"}
          </span>
          {shop.description && <span className="muted">{shop.description}</span>}
          <div className="row wrap" style={{ gap: 6 }}>
            {shop.methods.pickup && <span className="tag">รับที่ร้าน</span>}
            {shop.methods.delivery && <span className="tag">ร้านส่ง</span>}
            {shop.methods.dinein && <span className="tag">กินที่ร้าน</span>}
            <span className="tag">ทำ ~{shop.prep_minutes} นาที</span>
          </div>
          {shop.methods.delivery && shop.delivery_summary && <span className="small price">{shop.delivery_summary}</span>}
        </div>
        {categories.length > 0 && (
          <div className="chips" role="group" aria-label="หมวดเมนู">
            <button className={`chip${cat === "all" ? " on" : ""}`} onClick={() => setCat("all")}>
              ทั้งหมด
            </button>
            {categories.map((c) => (
              <button key={c.id} className={`chip${cat === c.id ? " on" : ""}`} onClick={() => setCat(c.id)}>
                {c.name}
              </button>
            ))}
          </div>
        )}
        <div>
          {shown.length === 0 && <div className="empty">ร้านยังไม่มีเมนู</div>}
          {shown.map((it) => {
            const q = cart[it.id] ?? 0;
            return (
              <div key={it.id} className="list-row">
                {it.image_url && (
                  <div className="item-img" style={{ opacity: it.available ? 1 : 0.5 }}>
                    <img src={it.image_url} alt={it.name} loading="lazy" />
                  </div>
                )}
                <div className="stack spacer" style={{ gap: 2 }}>
                  <span style={{ fontWeight: 500, color: it.available ? undefined : "var(--muted)" }}>{it.name}</span>
                  <span className="small muted">
                    {baht(it.price)}
                    {it.description ? ` · ${it.description}` : ""}
                  </span>
                </div>
                {!it.available ? (
                  <span className="tag">หมดแล้ว</span>
                ) : q > 0 ? (
                  <div className="row" style={{ gap: 6 }}>
                    <button className="round-add ghost" aria-label={`ลด ${it.name}`} onClick={() => add(it.id, -1)}>
                      −
                    </button>
                    <span aria-live="polite" style={{ minWidth: 20, textAlign: "center" }}>
                      {q}
                    </span>
                    <button className="round-add" aria-label={`เพิ่ม ${it.name}`} onClick={() => add(it.id, 1)} disabled={!shop.is_open}>
                      +
                    </button>
                  </div>
                ) : (
                  <button className="round-add" aria-label={`เพิ่ม ${it.name}`} onClick={() => add(it.id, 1)} disabled={!shop.is_open}>
                    +
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
      {count > 0 && (
        <div className="bottom-bar">
          <Link href={`/s/${shopId}/checkout`} className="btn primary block" style={{ justifyContent: "space-between" }}>
            <span>ดูตะกร้า · {count} รายการ</span>
            <span>{baht(total)}</span>
          </Link>
        </div>
      )}
    </div>
  );
}
