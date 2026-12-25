/** หน้าร้านบนจอกว้าง (แบบ C2-Shop / C2-ShopP): หมวด | เมนู | ตะกร้าและการสั่ง */
import { Suspense, lazy, useState } from "react";
import { useSession } from "@/app/session.tsx";
import { Link, navigate } from "@/app/router.tsx";
import { Loading } from "@/components/ui.tsx";
import { Stars } from "@/components/Stars.tsx";
import { MapView } from "@/components/MapPicker.tsx";
import { baht } from "@/lib/api.ts";
import { lineKey, parseLineKey, type Cart } from "@/lib/cart.ts";
import { deliveryText } from "@/lib/delivery-text.ts";
import type { useFavoriteMenus, useFavorites } from "@/lib/favorites.ts";
import { t } from "@/lib/i18n.ts";
import { toast } from "@/lib/motion.tsx";
import { waitMinutes } from "@/lib/queue-text.ts";
import { thumbUrl } from "@/lib/thumb.ts";
import { Photo } from "@/lib/transitions.tsx";
import { useRoomy } from "@/lib/use-wide.ts";
import { bkkClock, currentSlot, fmtMinute } from "@shared/hours.ts";
import { FavButton } from "@/features/customer/components/FavButton.tsx";
import { ItemSheet } from "@/features/customer/components/ItemSheet.tsx";
import { ClosureBox, PartClosureBox, HoursTable, Reviews, ShopCodes, openLine, type MenuItem, type ShopDetail } from "@/features/customer/pages/ShopPage.tsx";
import { Mark, WideDialog, WideHead, WideIcon, shopLabel } from "./kit.tsx";
import { initialOf } from "@/lib/initial.ts";

const CheckoutPage = lazy(() => import("@/features/customer/pages/CheckoutPage.tsx"));

type Props = {
  shopId: string;
  data: ShopDetail;
  cart: Cart;
  setCart: (c: Cart) => void;
  distance: string | null;
  mapUrl: string | null;
  favs: ReturnType<typeof useFavorites>;
  favMenus: ReturnType<typeof useFavoriteMenus>;
  /** สแกนโต๊ะแล้ว = เลขโต๊ะ */
  seated: string | null;
  /** สแกนโต๊ะมา แต่ร้านไม่เปิดกินที่ร้าน */
  noDineIn: boolean;
};

export default function WideShop({ shopId, data, cart, setCart, distance, mapUrl, favs, favMenus, seated, noDineIn }: Props) {
  const { me } = useSession();
  const roomy = useRoomy();
  const [cat, setCat] = useState("all");
  const [open, setOpen] = useState<MenuItem | null>(null);
  const [info, setInfo] = useState(false);
  // null = ยังไม่เปิดช่องค้นหา
  const [find, setFind] = useState<string | null>(null);
  const { shop, categories, items } = data;
  const deals = data.deals ?? {};
  const word = (find ?? "").trim().toLowerCase();
  const shown = items.filter((i) =>
    word ? i.name.toLowerCase().includes(word) || i.description.toLowerCase().includes(word) : cat === "all" || i.category_id === cat
  );
  const slot = shop.hours.auto && shop.is_open ? currentSlot(shop.hours, Math.floor(Date.now() / 1000)) : null;
  const wait = waitMinutes(shop.queue_count, shop.prep_minutes, shop.queue_minutes);
  const add = (k: string, n: number) => setCart({ ...cart, [k]: (cart[k] ?? 0) + n });
  const qtyOf = (id: string) => Object.entries(cart).reduce((s, [k, q]) => (parseLineKey(k).id === id ? s + q : s), 0);
  const cats = [{ id: "all", name: t("ทั้งหมด") }, ...categories];
  const count = (id: string) => (id === "all" ? items.length : items.filter((i) => i.category_id === id).length);
  const ways = [shop.methods.pickup && t("รับที่ร้าน"), shop.methods.dinein && t("กินที่ร้าน")].filter(Boolean).join(" · ");

  async function share() {
    const url = `${location.origin}/s/${shopId}`;
    try {
      if (navigator.share) await navigator.share({ title: shopLabel(shop.name), url });
      else {
        await navigator.clipboard.writeText(url);
        toast(t("คัดลอกลิงก์ร้านแล้ว"));
      }
    } catch {}
  }

  return (
    <>
      <WideHead
        back="/"
        title={shop.name}
        marks={
          <>
            {shop.rating != null && (
              <button type="button" className="w-mark warn big" onClick={() => setInfo(true)}>
                {t("{0} จาก {1} รีวิว", { 0: shop.rating.toFixed(1), 1: shop.rating_count })}
              </button>
            )}
            <Mark big icon="clock" tone={shop.is_open ? "ok" : "bad"}>
              {!shop.is_open ? t("ปิดอยู่") : shop.queue_count ? t("{0} คิว ~{1} นาที", { 0: shop.queue_count, 1: wait }) : t("{0} นาที", { 0: shop.prep_minutes })}
            </Mark>
            {roomy && slot && <Mark big>{t("เปิดถึง {0}", { 0: fmtMinute(slot[1] % 1440) })}</Mark>}
          </>
        }
      >
        {find == null ? (
          <button type="button" className="w-round" aria-label={t("ค้นหาในร้าน")} onClick={() => setFind("")}>
            <WideIcon name="search" />
          </button>
        ) : (
          <label className="w-search in-shop">
            <WideIcon name="search" size={18} />
            <input autoFocus placeholder={t("ค้นหาในร้าน")} aria-label={t("ค้นหาในร้าน")} value={find} onChange={(e) => setFind(e.target.value)} />
            <button type="button" aria-label={t("ปิดการค้นหา")} onClick={() => setFind(null)}>
              <WideIcon name="close" size={18} />
            </button>
          </label>
        )}
        <button type="button" className="w-round" aria-label={t("แชร์ร้าน")} onClick={share}>
          <WideIcon name="share" />
        </button>
        <FavButton
          className="w-round w-heart"
          on={favs.ids.has(shop.id)}
          name={shop.name}
          onToggle={() => (me?.user ? favs.toggle(shop.id) : navigate(`/login?next=${encodeURIComponent(`/s/${shopId}`)}`))}
        />
      </WideHead>
      <div className="w-shop">
        {roomy && (
          <nav className="w-cats" aria-label={t("หมวดเมนู")}>
            <Cover shop={shop} />
            <div className="w-cats-list">
              {cats.map((c) => (
                <button key={c.id} type="button" aria-pressed={cat === c.id} onClick={() => setCat(c.id)}>
                  <span>{c.name}</span>
                  <span>{count(c.id)}</span>
                </button>
              ))}
            </div>
            <button type="button" className="w-about" onClick={() => setInfo(true)}>
              {shop.methods.delivery && deliveryText(shop.delivery) && <strong>{deliveryText(shop.delivery)}</strong>}
              {ways && <span>{ways}</span>}
              {distance && <span>{t("ห่าง {0}", { 0: distance })}</span>}
              <b>{t("ดูข้อมูลร้านและรีวิว")}</b>
            </button>
          </nav>
        )}
        <main className="w-menu">
          {!roomy && (
            <>
              <button type="button" className="w-cover-btn" aria-label={t("ดูข้อมูลร้านและรีวิว")} onClick={() => setInfo(true)}>
                <Cover shop={shop} />
              </button>
              <div className="chips w-cat-chips" role="group" aria-label={t("หมวดเมนู")}>
                {cats.map((c) => (
                  <button key={c.id} type="button" className={`chip${cat === c.id ? " on" : ""}`} aria-pressed={cat === c.id} onClick={() => setCat(c.id)}>
                    {c.name}
                  </button>
                ))}
              </div>
            </>
          )}
          {shop.closure && <ClosureBox c={shop.closure} />}
          {!shop.closure?.now && shop.closure_part && <PartClosureBox c={shop.closure_part} />}
          {seated && <div className="w-note ok">{t("สแกนโต๊ะ {0} แล้ว", { 0: seated })}</div>}
          {noDineIn && <div className="w-note">{t("ร้านนี้ยังไม่เปิดสั่งแบบกินที่ร้าน · สั่งแบบอื่นได้ตามปกติ")}</div>}
          {!shop.is_open && !shop.closure?.now && <div className="w-note">{t("ปิดอยู่ · สั่งไม่ได้ตอนนี้")}</div>}
          {shop.is_open && shop.busy?.delivery_offered && shop.busy.delivery_paused_until && (
            <div className="w-note">
              {t("ร้านพักการส่งชั่วคราวถึง {0} · รับที่ร้านหรือกินที่ร้านได้ตามปกติ", { 0: fmtMinute(bkkClock(shop.busy.delivery_paused_until).minute) })}
            </div>
          )}
          {data.promos?.length > 0 && (
            <div className="w-promos">
              {data.promos.map((p) => (
                <Link key={p.id} href={`/s/${shopId}/promos`} className="w-mark brand big">
                  {p.name}
                </Link>
              ))}
            </div>
          )}
          <div className="w-items">
            {shown.map((it) => {
              const qty = qtyOf(it.id);
              const deal = deals[it.id];
              const less = deal?.kind === "item" && deal.saving > 0 ? deal.saving : 0;
              return (
                <div key={it.id} id={`item-${it.id}`} className={`w-item${qty ? " on" : ""}${it.available ? "" : " off"}`}>
                  <button type="button" className="w-item-main" disabled={!it.available || !shop.is_open} onClick={() => setOpen(it)}>
                    {it.image_url && (
                      <span className="w-item-img">
                        <Photo src={thumbUrl(it.image_url)!} />
                      </span>
                    )}
                    <span className="txt">
                      <span className="name">
                        {it.name}
                        {favMenus.ids.has(it.id) && (
                          <span className="w-fav" aria-label={t("เมนูโปรด")}>
                            {" "}
                            ♥
                          </span>
                        )}
                      </span>
                      <span className="cost">
                        {baht(it.price - less)} {less > 0 && <s>{baht(it.price)}</s>} {deal?.kind === "bogo" && <Mark tone="brand">{t("1 แถม 1")}</Mark>}
                      </span>
                    </span>
                  </button>
                  {it.available ? (
                    <button
                      type="button"
                      className="w-add"
                      disabled={!shop.is_open}
                      aria-label={qty ? t("เพิ่ม {0} (มี {1} ในตะกร้า)", { 0: it.name, 1: qty }) : t("เพิ่ม {0}", { 0: it.name })}
                      onClick={() => (it.options?.length ? setOpen(it) : add(it.id, 1))}
                    >
                      {qty ? (
                        <span key={qty} className="an-pop">
                          {qty}
                        </span>
                      ) : (
                        "+"
                      )}
                    </button>
                  ) : (
                    <Mark tone="bad">{t("หมด")}</Mark>
                  )}
                </div>
              );
            })}
          </div>
          {!shown.length && <div className="empty">{word ? t("ไม่เจอเมนูนี้ในร้าน") : t("ร้านยังไม่มีเมนู")}</div>}
        </main>
        <aside className="w-panel w-cart" aria-label={t("ตะกร้า")}>
          <Suspense fallback={<Loading />}>
            <CheckoutPage shopId={shopId} />
          </Suspense>
        </aside>
      </div>
      {open && (
        <ItemSheet
          item={open}
          shopName={shop.name}
          disabled={!shop.is_open}
          onClose={() => setOpen(null)}
          fav={
            favMenus.ready && (
              <FavButton className="fav-menu" kind="menu" on={favMenus.ids.has(open.id)} name={open.name} onToggle={() => favMenus.toggle(open.id)} />
            )
          }
          onAdd={(choices, note, n) => {
            add(lineKey(open.id, choices, note), n);
            setOpen(null);
          }}
        />
      )}
      {info && (
        <WideDialog title={shop.name} onClose={() => setInfo(false)}>
          <span className="small" style={{ color: shop.is_open ? "var(--ok)" : "var(--bad)" }}>
            {shop.is_open ? openLine(shop) : t("ปิดอยู่ · สั่งไม่ได้ตอนนี้")}
          </span>
          {shop.description && <p style={{ margin: 0 }}>{shop.description}</p>}
          {shop.rating != null && (
            <span className="row small" style={{ gap: 6 }}>
              <Stars value={shop.rating} /> {t("{0} จาก {1} รีวิว", { 0: shop.rating.toFixed(1), 1: shop.rating_count })}
            </span>
          )}
          {shop.payshop && <Mark>{t("จ่ายผ่านเป๋าตังได้")}</Mark>}
          <ShopCodes shopId={shop.id} />
          {shop.lat != null && shop.lng != null && <MapView point={{ lat: shop.lat, lng: shop.lng }} height={200} />}
          {mapUrl && (
            <a className="w-btn line" href={mapUrl} target="_blank" rel="noopener noreferrer">
              <WideIcon name="nav" /> {t("นำทางไปร้าน")}
            </a>
          )}
          {shop.hours.auto && <HoursTable hours={shop.hours} />}
          <Reviews shopId={shop.id} count={shop.rating_count} />
        </WideDialog>
      )}
    </>
  );
}

const Cover = ({ shop }: { shop: ShopDetail["shop"] }) => (
  <span className="w-cover">{shop.image_url ? <Photo src={shop.image_url} alt={t("รูปร้าน {0}", { 0: shop.name })} lazy={false} /> : initialOf(shop.name)}</span>
);
