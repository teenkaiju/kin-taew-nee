/** หน้าร้านที่ลูกค้าเห็น: การ์ดในหน้าแรก เมนูแนะนำ และสิ่งที่ยังขาด · เหมือน iOS Views/FrontPage.swift */
import { useCallback, useEffect, useState } from "react";
import { customerOriginFrom } from "@shared/table.ts";
import { Link } from "@/app/router.tsx";
import { ErrorBox, LoadError, Loading } from "@/components/ui.tsx";
import { baht } from "@/lib/api.ts";
import { t } from "@/lib/i18n.ts";
import { initialOf } from "@/lib/initial.ts";
import { fetchRecent, last } from "@/lib/recent.ts";
import { thumbUrl } from "@/lib/thumb.ts";
import { Glyph } from "@/features/shop/icons.tsx";
import { PintoEmpty } from "@/features/shop/components/Sheet.tsx";
import type { MyShop } from "@/features/shop/ShopApp.tsx";

type Dish = { id: string; name: string; price: number; image_url: string | null };
export type Front = {
  listed: boolean;
  top: (Dish & { sold: number })[];
  recommended: (Dish & { reviews: number })[];
  menus: number;
  no_photo: { id: string; name: string; first: boolean }[];
  has: { cover: boolean; about: boolean; pin: boolean; hours: boolean };
};
const PATH = "/shop/front";
/** เมนูที่ไม่มีรูปที่โชว์ก่อนกดดูทั้งหมด */
const SHORT = 5;

const Pic = ({ src }: { src: string | null }) => (
  <span className="pic">{src ? <img src={thumbUrl(src)!} alt="" loading="lazy" /> : <Glyph name="bowl" size={22} />}</span>
);

export default function FrontPage({ shop }: { shop: MyShop }) {
  const [f, setF] = useState<Front | null>(() => last<Front>(PATH));
  const [error, setError] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  const load = useCallback(() => {
    setError(null);
    fetchRecent<Front>(PATH).then(setF, (e) => setError(e.message));
  }, []);
  useEffect(load, [load]);
  if (!f) return error ? <LoadError message={error} onRetry={load} /> : <Loading />;

  const todo: [string, string, string][] = [
    ...(f.has.cover ? [] : ([["/shop/settings#shop-photo", "ใส่รูปหน้าร้าน", "ขึ้นในหน้าแรกและหัวหน้าร้าน"]] as [string, string, string][])),
    ...(f.has.pin ? [] : ([["/shop/settings", "ปักหมุดร้าน", "ลูกค้าเห็นระยะทางและกดนำทางมาได้"]] as [string, string, string][])),
    ...(f.has.hours ? [] : ([["/shop/settings", "ตั้งเวลาเปิด-ปิด", "ลูกค้าเห็นเวลาเปิดของแต่ละวัน"]] as [string, string, string][])),
    ...(f.has.about ? [] : ([["/shop/settings", "บอกว่าร้านขายอะไร", "ขึ้นใต้ชื่อร้าน"]] as [string, string, string][])),
  ];
  const bare = all ? f.no_photo : f.no_photo.slice(0, SHORT);
  return (
    <div className="sa-page sa-front">
      <h1>{t("หน้าร้านที่ลูกค้าเห็น")}</h1>
      <ErrorBox message={error} />
      {!f.listed && (
        <div className="sa-note warn" role="note">
          <Glyph name="warn" />
          <span>{t("ตอนนี้ลูกค้ายังไม่เห็นร้านในรายการ ทักทีมงานได้ในแชทแอดมิน")}</span>
        </div>
      )}
      {f.menus === 0 ? (
        <section className="sa-card">
          <PintoEmpty title={t("ยังไม่มีเมนู")} sub={t("เพิ่มเมนูแล้วจะเห็นว่าลูกค้าเห็นอะไรก่อน")} />
          <Link className="sa-go" href="/shop/menu">
            {t("ไปหน้าเมนู")}
          </Link>
        </section>
      ) : (
        <>
          <section className="sa-card" aria-labelledby="front-card">
            <h2 id="front-card">{t("การ์ดในหน้าแรก")}</h2>
            <div className="front-card">
              <div className="who">
                <span className="face">{shop.image_url ? <img src={thumbUrl(shop.image_url)!} alt="" /> : initialOf(shop.name)}</span>
                <span className="txt">
                  <strong>{shop.name}</strong>
                  {shop.description && <span>{shop.description}</span>}
                  <span>{shop.rating != null ? `★ ${shop.rating.toFixed(1)} (${shop.rating_count})` : `★ ${t("ใหม่")}`}</span>
                </span>
              </div>
              {f.top.length > 0 && (
                <ul>
                  {f.top.map((m) => (
                    <li key={m.id}>
                      <Pic src={m.image_url} />
                      <span>{m.name}</span>
                      <b>{baht(m.price)}</b>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <p className="sa-note-text">
              {f.top.length > 0 ? t("ระบบเลือก 3 เมนูที่ขายดีใน 30 วัน เมนูที่หมดไม่ขึ้น เปลี่ยนตามยอดขายเอง") : t("ทุกเมนูหมดอยู่ การ์ดจึงไม่มีเมนู เปิดขายแล้วจะขึ้นเอง")}
            </p>
            {f.top.length > 0 && (
              <ol className="front-why">
                {f.top.map((m) => (
                  <li key={m.id}>
                    <span>{m.name}</span>
                    <span>{m.sold ? t("ขายได้ {n} จาน", { n: m.sold }) : t("ยังไม่ขายใน 30 วัน ใช้ลำดับในเมนู")}</span>
                  </li>
                ))}
              </ol>
            )}
          </section>
          {f.recommended.length > 0 && (
            <section className="sa-card" aria-labelledby="front-best">
              <h2 id="front-best">{t("เมนูแนะนำในหน้าร้าน")}</h2>
              <p className="sa-note-text">
                {f.recommended[0]!.reviews ? t("นับจากออเดอร์ที่ลูกค้าให้ 4 ถึง 5 ดาว") : t("ยังไม่มีเมนูที่ได้ 4 ถึง 5 ดาวและเปิดขายอยู่ ระบบใช้เมนูขายดีแทน")}
              </p>
              <ul className="front-best">
                {f.recommended.map((m) => (
                  <li key={m.id}>
                    <Pic src={m.image_url} />
                    <span className="txt">
                      <strong>{m.name}</strong>
                      {m.reviews > 0 && <span>{t("ได้ดาวดีจาก {n} ออเดอร์", { n: m.reviews })}</span>}
                    </span>
                    <b>{baht(m.price)}</b>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
      {(todo.length > 0 || f.no_photo.length > 0) && (
        <section aria-labelledby="front-todo" className="front-todo">
          <h2 id="front-todo">{t("เพิ่มแล้วลูกค้าเห็นชัดขึ้น")}</h2>
          {todo.length > 0 && (
            <div className="sa-group">
              {todo.map(([href, label, why]) => (
                <Link key={label} href={href} className="sa-row">
                  <span className="txt">
                    <span className="lbl">{t(label)}</span>
                    <span className="sub">{t(why)}</span>
                  </span>
                  <Glyph name="chev-r" size={16} className="sa-chev" />
                </Link>
              ))}
            </div>
          )}
          {f.no_photo.length > 0 && (
            <div className="sa-group">
              <div className="sa-row static">
                <Glyph name="camera" />
                <span className="txt">
                  <span className="lbl">{t("ยังไม่มีรูป {n} จาก {all} เมนู", { n: f.no_photo.length, all: f.menus })}</span>
                  <span className="sub">{t("แตะเมนูเพื่อใส่รูป")}</span>
                </span>
              </div>
              {bare.map((m) => (
                <Link key={m.id} href={`/shop/menu?item=${m.id}`} className="sa-row">
                  <span className="txt">
                    <span className="lbl">{m.name}</span>
                    {m.first && <span className="sub hot">{t("ลูกค้าเห็นเมนูนี้ก่อน")}</span>}
                  </span>
                  <Glyph name="chev-r" size={16} className="sa-chev" />
                </Link>
              ))}
              {bare.length < f.no_photo.length && (
                <button type="button" className="sa-row" onClick={() => setAll(true)}>
                  <span className="txt">
                    <span className="lbl">{t("ดูอีก {n} เมนู", { n: f.no_photo.length - bare.length })}</span>
                  </span>
                  <Glyph name="chev-d" size={16} className="sa-chev" />
                </button>
              )}
            </div>
          )}
        </section>
      )}
      <a className="sa-go" href={`${customerOriginFrom(location.origin)}/s/${encodeURIComponent(shop.id)}`} target="_blank" rel="noopener noreferrer">
        {t("เปิดหน้าร้านจริง")}
      </a>
    </div>
  );
}
