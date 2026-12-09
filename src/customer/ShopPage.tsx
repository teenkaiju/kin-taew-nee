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
      <div className="cover-wrap">
        <div className="cover">{shop.image_url ? <img src={shop.image_url} alt={`รูปร้าน ${shop.name}`} /> : shop.name.slice(0, 1)}</div>
        <Link href="/" className="back" aria-label="กลับ">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="M15 5l-7 7 7 7" />
          </svg>
        </Link>
      </div>
      <div className="shop-info">
        <h1>{shop.name}</h1>
        <span className="small" style={{ color: shop.is_open ? "var(--ok)" : "var(--bad)" }}>
          {shop.is_open ? `เปิดอยู่ · ทำ ${shop.prep_minutes} นาที` : "ปิดอยู่ · สั่งไม่ได้ตอนนี้"}
        </span>
        <div className="row wrap" style={{ gap: 6 }}>
          {shop.methods.pickup && <span className="tag">รับที่ร้าน</span>}
          {shop.methods.delivery && <span className="tag">ร้านส่ง</span>}
          {shop.methods.dinein && <span className="tag">กินที่ร้าน</span>}
        </div>
        {shop.methods.delivery && shop.delivery_summary && <span className="small price">{shop.delivery_summary}</span>}
      </div>
      {categories.length > 0 && (
        <div className="underline-tabs" role="tablist" aria-label="หมวดเมนู">
          <button role="tab" aria-selected={cat === "all"} className={cat === "all" ? "on" : ""} onClick={() => setCat("all")}>
            ทั้งหมด
          </button>
          {categories.map((c) => (
            <button key={c.id} role="tab" aria-selected={cat === c.id} className={cat === c.id ? "on" : ""} onClick={() => setCat(c.id)}>
              {c.name}
            </button>
          ))}
        </div>
      )}
      <div style={{ padding: "0 16px", flex: 1 }}>
        {shown.length === 0 && <div className="empty">ร้านยังไม่มีเมนู</div>}
        {shown.map((it) => {
          const q = cart[it.id] ?? 0;
          return (
            <div key={it.id} className="list-row">
              {it.image_url && (
                <div className="item-img" style={{ opacity: it.available ? 1 : 0.5 }}>
                  <img src={it.image_url} alt="" loading="lazy" />
                </div>
              )}
              <div className="stack spacer" style={{ gap: 2, minWidth: 0 }}>
                <span style={{ fontSize: 15, fontWeight: 500, color: it.available ? undefined : "var(--muted)" }}>{it.name}</span>
                <span className="small muted">
                  {baht(it.price)}
                  {it.description ? ` · ${it.description}` : ""}
                </span>
              </div>
              {!it.available ? (
                <span className="badge" style={{ background: "var(--line-soft)", color: "#4b5563" }}>
                  หมดแล้ว
                </span>
              ) : (
                <>
                  {q > 0 && (
                    <button className="in-cart" style={{ border: 0, background: "none", cursor: "pointer" }} onClick={() => add(it.id, -1)} aria-label={`ลด ${it.name} (มี ${q} ในตะกร้า)`}>
                      {q} ในตะกร้า −
                    </button>
                  )}
                  <button
                    className={`round-add${q > 0 ? "" : " ghost"}`}
                    style={{ width: 44, height: 44, borderRadius: 22 }}
                    aria-label={`เพิ่ม ${it.name}`}
                    onClick={() => add(it.id, 1)}
                    disabled={!shop.is_open}
                  >
                    +
                  </button>
                </>
              )}
            </div>
          );
        })}
      </div>
      {count > 0 && (
        <div className="bottom-bar">
          <Link href={`/s/${shopId}/checkout`} className="btn primary block" style={{ justifyContent: "space-between", padding: "0 16px" }}>
            <span>ดูตะกร้า · {count} รายการ</span>
            <span>{baht(total)}</span>
          </Link>
        </div>
      )}
    </div>
  );
}
