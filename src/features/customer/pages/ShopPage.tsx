import { useEffect, useMemo, useState } from "react";
import { api, baht } from "@/lib/api.ts";
import { lineKey, parseLineKey, useCart } from "@/lib/cart.ts";
import { distanceTo, useMyLocation } from "@/lib/location.ts";
import { describeChoices, type OptGroup } from "@shared/menu.ts";
import { ItemSheet } from "@/features/customer/components/ItemSheet.tsx";
import { Link } from "@/app/router.tsx";
import { BackBar, ErrorBox, Loading } from "@/components/ui.tsx";

export type MenuItem = {
  id: string;
  category_id: string | null;
  name: string;
  description: string;
  price: number;
  available: number;
  image_url: string | null;
  options?: OptGroup[];
};
export type ShopDetail = {
  shop: {
    id: string;
    image_url: string | null;
    name: string;
    description: string;
    lat: number | null;
    lng: number | null;
    cuisine: string | null;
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
  const [open, setOpen] = useState<MenuItem | null>(null);
  const [myLoc] = useMyLocation();

  useEffect(() => {
    api<ShopDetail>(`/shops/${shopId}`)
      .then(setData)
      .catch((e) => setError(e.message));
  }, [shopId]);

  const { count, total } = useMemo(() => {
    let count = 0;
    let total = 0;
    const byId = new Map((data?.items ?? []).map((i) => [i.id, i]));
    for (const [k, q] of Object.entries(cart)) {
      const l = parseLineKey(k);
      const it = byId.get(l.id);
      if (!it) continue;
      count += q;
      total += q * (it.price + describeChoices(it.options, l.choices).extra);
    }
    return { count, total };
  }, [cart, data]);

  if (error)
    return (
      <div className="phone">
        <BackBar href="/" title="ร้าน" />
        <div className="phone-body">
          <ErrorBox message={error} />
        </div>
      </div>
    );
  if (!data) return <Loading />;
  const { shop, categories, items } = data;
  const shown = items.filter((i) => cat === "all" || i.category_id === cat);
  const add = (id: string, d: number) => setCart({ ...cart, [id]: Math.max(0, (cart[id] ?? 0) + d) });
  const qtyOf = (id: string) => Object.entries(cart).reduce((s, [k, q]) => (parseLineKey(k).id === id ? s + q : s), 0);
  const hasOpts = (it: MenuItem) => (it.options?.length ?? 0) > 0;
  const priceText = (it: MenuItem) => {
    const g = it.options?.[0];
    if (g && g.min >= 1 && g.max === 1 && g.choices.length <= 3) return g.choices.map((c) => `${c.name} ${baht(it.price + c.price)}`).join(" · ");
    return hasOpts(it) ? `เริ่มต้น ${baht(it.price)}` : baht(it.price);
  };
  const dist = distanceTo(myLoc, shop);
  const mapUrl = shop.lat != null && shop.lng != null ? `https://www.google.com/maps/dir/?api=1&destination=${shop.lat},${shop.lng}` : null;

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
        <div className="row" style={{ justifyContent: "space-between", gap: 8 }}>
          <h1>{shop.name}</h1>
          {mapUrl && (
            <a
              className="nav-btn"
              href={mapUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`นำทางไปร้าน ${shop.name}${dist ? ` ระยะ ${dist.text}` : ""} (เปิด Google Maps)`}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d="M3 11l18-8-8 18-2-8-8-2z" />
              </svg>
              นำทาง{dist ? ` · ${dist.text}` : ""}
            </a>
          )}
        </div>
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
          const q = qtyOf(it.id);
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
                  {priceText(it)}
                  {it.description ? ` · ${it.description}` : ""}
                </span>
              </div>
              {!it.available ? (
                <span className="badge" style={{ background: "var(--line-soft)", color: "#4b5563" }}>
                  หมดแล้ว
                </span>
              ) : (
                <>
                  {q > 0 && hasOpts(it) && <span className="in-cart">{q} ในตะกร้า</span>}
                  {q > 0 && !hasOpts(it) && (
                    <button
                      className="in-cart"
                      style={{ border: 0, background: "none", cursor: "pointer" }}
                      onClick={() => add(it.id, -1)}
                      aria-label={`ลด ${it.name} (มี ${q} ในตะกร้า)`}
                    >
                      {q} ในตะกร้า −
                    </button>
                  )}
                  <button
                    className={`round-add${q > 0 ? "" : " ghost"}`}
                    style={{ width: 44, height: 44, borderRadius: 22 }}
                    aria-label={`เพิ่ม ${it.name}`}
                    onClick={() => (hasOpts(it) ? setOpen(it) : add(it.id, 1))}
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
      {open && (
        <ItemSheet
          item={open}
          shopName={shop.name}
          disabled={!shop.is_open}
          onClose={() => setOpen(null)}
          onAdd={(choices, note, n) => {
            const k = lineKey(open.id, choices, note);
            setCart({ ...cart, [k]: (cart[k] ?? 0) + n });
            setOpen(null);
          }}
        />
      )}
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
