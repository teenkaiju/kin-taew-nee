/** หน้าโปรและโค้ดส่วนลดทั้งหมดของร้าน (ลูกค้า) */
import { useEffect, useState } from "react";
import { api } from "@/lib/api.ts";
import { useCart } from "@/lib/cart.ts";
import { Link } from "@/app/router.tsx";
import { LoadError, Loading } from "@/components/ui.tsx";
import { PageHead } from "@/features/customer/components/kit.tsx";
import { t } from "@/lib/i18n.ts";
import { PromoCards } from "@/features/customer/promo-view.tsx";
import { ShopCodes, type ShopDetail } from "./ShopPage.tsx";

export default function PromosPage({ shopId }: { shopId: string }) {
  const [data, setData] = useState<ShopDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cart, setCart] = useCart(shopId);

  useEffect(() => {
    api<ShopDetail>(`/shops/${shopId}`)
      .then(setData)
      .catch((e) => setError(e.message));
  }, [shopId]);

  if (error) return <LoadError message={error} home={{ href: `/s/${shopId}`, label: t("กลับไปหน้าร้าน") }} />;
  if (!data) return <Loading />;
  const promos = data.promos ?? [];
  const count = Object.values(cart).reduce((s, q) => s + q, 0);

  return (
    <div className="phone">
      <PageHead href={`/s/${shopId}`} title={t("โปรและโค้ดส่วนลด")} sub={data.shop.name} />
      <div className="phone-body" style={{ paddingTop: 4, gap: 14 }}>
        <section className="stack" style={{ gap: 8 }} aria-labelledby="promo-h">
          <h2 id="promo-h" style={{ fontSize: 16 }}>
            {t("โปรโมชันวันนี้")}
          </h2>
          {promos.length ? (
            <PromoCards
              promos={promos}
              big
              inCart={(k) => cart[k] ?? 0}
              onAdd={(k) => setCart({ ...cart, [k]: (cart[k] ?? 0) + 1 })}
              canAdd={data.shop.is_open}
            />
          ) : (
            <div className="empty">{t("ตอนนี้ร้านยังไม่มีโปร")}</div>
          )}
        </section>
        <section className="stack" style={{ gap: 8 }} aria-labelledby="code-h">
          <div className="row between" style={{ alignItems: "baseline" }}>
            <h2 id="code-h" style={{ fontSize: 16 }}>
              {t("โค้ดส่วนลดของร้านนี้")}
            </h2>
            <span className="small muted">{t("ใช้ได้ 1 โค้ดต่อออเดอร์")}</span>
          </div>
          <ShopCodes shopId={shopId} />
          <Link href={`/s/${shopId}/checkout`} className="btn block" style={{ height: 44, borderRadius: 12 }}>
            {t("ไปใส่โค้ดในตะกร้า")}
          </Link>
          <span className="small muted" style={{ lineHeight: 1.55 }}>
            {t("ลดหลังคิดโปรอื่นแล้ว ส่วนลดเป็นของร้าน")}
          </span>
        </section>
      </div>
      {count > 0 && (
        <div className="bottom-bar">
          <Link href={`/s/${shopId}/checkout`} className="btn primary block xl">
            {t("ไปตะกร้า ({0})", { 0: count })}
          </Link>
        </div>
      )}
    </div>
  );
}
