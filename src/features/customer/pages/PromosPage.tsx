/** หน้าโปรและโค้ดส่วนลดทั้งหมดของร้าน (ลูกค้า) */
import { useEffect, useState } from "react";
import { api } from "@/lib/api.ts";
import { useCart } from "@/lib/cart.ts";
import { Link } from "@/app/router.tsx";
import { BackBar, ErrorBox, Loading } from "@/components/ui.tsx";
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

  if (error) return <ErrorBox message={error} />;
  if (!data) return <Loading />;
  const promos = data.promos ?? [];
  const count = Object.values(cart).reduce((s, q) => s + q, 0);

  return (
    <div className="phone">
      <BackBar href={`/s/${shopId}`} title={t("โปรและโค้ดส่วนลด")} />
      <div className="phone-body">
        <p className="small muted" style={{ margin: 0 }}>
          {data.shop.name}
        </p>
        <section className="stack" style={{ gap: 8 }} aria-labelledby="promo-h">
          <h2 id="promo-h">{t("โปรโมชันวันนี้")}</h2>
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
          <h2 id="code-h">{t("โค้ดส่วนลด")}</h2>
          <p className="small muted" style={{ margin: 0 }}>
            {t("ใช้ได้ 1 โค้ดต่อออเดอร์ · ลดหลังคิดโปรอื่นแล้ว · ส่วนลดเป็นของร้าน")}
          </p>
          <ShopCodes shopId={shopId} />
        </section>
      </div>
      {count > 0 && (
        <div className="bottom-bar">
          <Link href={`/s/${shopId}/checkout`} className="btn primary block">
            {t("ไปตะกร้า ({0})", { 0: count })}
          </Link>
        </div>
      )}
    </div>
  );
}
