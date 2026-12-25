/** โปรโมทร้าน: ขึ้นอันดับต้น และแบนเนอร์หน้าแรก · เห็นตัวอย่างก่อน แตะเลือกงบ แล้วรู้ว่าได้อะไร */
import { useRef, useState } from "react";
import { api, upload } from "@/lib/api.ts";
import { compressImage } from "@/lib/image.ts";
import { ImageTips, useImageCrop } from "@/components/ImageCrop.tsx";
import { ErrorBox, Loading } from "@/components/ui.tsx";
import { Info } from "@/features/shop/components/Deals.tsx";
import { t, locale } from "@/lib/i18n.ts";
import type { MyShop } from "../ShopApp.tsx";
import { n, useTokens, type TokenData } from "./TokensPage.tsx";

export default function AdsPage({ shop }: { shop: MyShop }) {
  const { data, error, setError, load } = useTokens();
  if (!data) return error ? <ErrorBox message={error} /> : <Loading />;
  return (
    <div className="sa-page wide">
      <h1>{t("โปรโมทร้าน")}</h1>
      <span className="muted">{t("เหลือ {0} Token", { 0: n(data.balance) })}</span>
      <ErrorBox message={error} />
      <div className="shop-ads-grid">
        <SearchAd data={data} shop={shop} onDone={load} onError={setError} />
        <BannerAd data={data} shop={shop} onDone={load} onError={setError} />
      </div>
    </div>
  );
}

const Photo = ({ shop }: { shop: MyShop }) => (shop.image_url ? <img src={shop.image_url} alt="" /> : <span className="none">{shop.name.slice(0, 1)}</span>);

/** ตัวอย่างการ์ดโฆษณาที่ลูกค้าเห็น */
function AdCardPreview({ shop }: { shop: MyShop }) {
  return (
    <div className="sa-ad-pre" role="img" aria-label={t("ตัวอย่างการ์ดโฆษณาที่ลูกค้าเห็น")}>
      <div className="one">
        <Photo shop={shop} />
        <span>
          <b>{shop.name}</b>
          <i>{t("โฆษณา")}</i>
        </span>
      </div>
      <div className="ghost" />
    </div>
  );
}

/** ตัวอย่างแบนเนอร์หน้าแรก */
function BannerPreview({ shop }: { shop: MyShop }) {
  return (
    <div className="sa-ad-pre" role="img" aria-label={t("ตัวอย่างแบนเนอร์ที่ลูกค้าเห็น")}>
      <div className="banner">
        <Photo shop={shop} />
        <i>{t("โฆษณา")}</i>
        <b>{shop.name}</b>
      </div>
    </div>
  );
}

/** งบต่อวัน: แตะเลือกหรือพิมพ์เอง แล้วบอกว่าได้อะไร */
function Budget({ value, set, min, result }: { value: string; set: (v: string) => void; min: number; result: (budget: number) => string }) {
  const b = Number(value);
  const low = !(b >= min);
  const picks = [...new Set([min, 50, 100, 200])].filter((v) => v >= min).sort((x, y) => x - y);
  return (
    <div className="stack" style={{ gap: 6 }}>
      <span>{t("งบต่อวันสูงสุด")}</span>
      <div className="sa-chips">
        {picks.map((v) => (
          <button key={v} type="button" className={`chip${b === v ? " on" : ""}`} aria-pressed={b === v} onClick={() => set(String(v))}>
            {n(v)}
          </button>
        ))}
        <input
          className="input sm"
          type="number"
          min={min}
          inputMode="numeric"
          aria-label={t("งบต่อวันสูงสุด")}
          value={value}
          onChange={(e) => set(e.target.value)}
          aria-invalid={low || undefined}
        />
      </div>
      <strong className={low ? "bad" : ""} role="status">
        {low ? t("งบต่อวันขั้นต่ำ {0} token", { 0: n(min) }) : result(b)}
      </strong>
    </div>
  );
}

function SearchAd({ data, shop, onDone, onError }: { shop: MyShop; data: TokenData; onDone: () => void; onError: (m: string) => void }) {
  const s = data.ads.search;
  const [budget, setBudget] = useState(String(s.daily_budget));
  const min = s.min_daily_budget ?? 1;
  const tooLow = Number(budget) < min;
  async function save(active: boolean) {
    if (active && tooLow) return onError(t("งบต่อวันขั้นต่ำ {0} token", { 0: n(min) }));
    try {
      await api("/shop/ads/search", { method: "PUT", json: { active, daily_budget: Number(budget) } });
      onDone();
    } catch (e: any) {
      onError(e.message);
    }
  }
  return (
    <section className="shop-ad">
      <AdCardPreview shop={shop} />
      <h3>{t("ขึ้นอันดับต้นในหน้าแรกและการค้นหา")}</h3>
      <span className="small muted sa-how">
        {t("จ่ายเฉพาะเมื่อขายได้ {0} Token ต่อออเดอร์", { 0: n(data.ads.order_price) })}{" "}
        <Info title={t("ขึ้นอันดับต้นคิดเงินยังไง")}>
          <span>{t("ร้านได้การ์ดโฆษณาแยกด้านบนรายการร้าน และยังอยู่ตำแหน่งปกติด้วย")}</span>
          <span>{t("หัก {0} Token ต่อออเดอร์ที่ลูกค้าสั่งจากการ์ดโฆษณาแล้วสำเร็จ ออเดอร์ที่ยกเลิกไม่คิด", { 0: n(data.ads.order_price) })}</span>
          <span>{t("ครบงบของวันแล้วหยุดเอง พรุ่งนี้กลับมาแสดงใหม่")}</span>
        </Info>
      </span>
      <Budget
        value={budget}
        set={setBudget}
        min={min}
        result={(b) => t("ได้สูงสุดราว {0} ออเดอร์ต่อวัน", { 0: n(Math.floor(b / Math.max(1, data.ads.order_price))) })}
      />
      <span className="small">
        {t("วันนี้: กดการ์ด {0} ครั้ง · ออเดอร์จากโฆษณา {1} · ใช้ไป {2} token", { 0: n(s.today_clicks), 1: n(s.today_orders), 2: n(s.today_spent) })}
      </span>
      <button className={`btn ${s.active ? "shop-ad-on" : "primary"}`} onClick={() => save(!s.active)}>
        {s.active ? t("กำลังแสดง · กดเพื่อหยุด") : t("เริ่มโฆษณา")}
      </button>
      {s.active && budget !== String(s.daily_budget) && (
        <button className="btn sm" onClick={() => save(true)}>
          {t("บันทึกงบใหม่")}
        </button>
      )}
    </section>
  );
}

function BannerAd({ data, shop, onDone, onError }: { shop: MyShop; data: TokenData; onDone: () => void; onError: (m: string) => void }) {
  const b = data.ads.banner;
  const mine = b.mine;
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [budget, setBudget] = useState(String(mine?.daily_budget || b.min_daily_budget));
  const min = b.min_daily_budget;
  const tooLow = !(Number(budget) >= min);
  const lowBalance = data.balance < min;
  const crop = useImageCrop("banner", (f) => book(f));
  const price = t("{0} Token ต่อการแสดง {1} ครั้ง", { 0: n(b.view_tokens), 1: n(b.view_count) });
  async function book(file: File) {
    if (tooLow) return onError(t("งบต่อวันขั้นต่ำ {0} token", { 0: n(min) }));
    if (!confirm(t("ส่งแบนเนอร์ให้แอดมินตรวจ? ผ่านแล้วจะหัก {0} ไม่เกินวันละ {1} Token", { 0: price, 1: n(Number(budget)) }))) return;
    setBusy(true);
    try {
      await upload(`/shop/ads/banner?daily_budget=${Number(budget)}`, await compressImage(file, 1200));
      onDone();
    } catch (e: any) {
      onError(e.message);
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }
  async function saveBudget() {
    if (tooLow) return onError(t("งบต่อวันขั้นต่ำ {0} token", { 0: n(min) }));
    try {
      await api("/shop/ads/banner/budget", { method: "PUT", json: { daily_budget: Number(budget) } });
      onDone();
    } catch (e: any) {
      onError(e.message);
    }
  }
  async function stop() {
    if (!confirm(mine?.review === "pending" ? t("ยกเลิกแบนเนอร์ที่รอตรวจ?") : t("หยุดแสดงแบนเนอร์ตอนนี้? ถ้าจะลงอีกต้องส่งรูปให้ตรวจใหม่"))) return;
    try {
      await api("/shop/ads/banner/stop", { method: "POST" });
      onDone();
    } catch (e: any) {
      onError(e.message);
    }
  }
  const budgetField = (
    <Budget
      value={budget}
      set={setBudget}
      min={min}
      result={(b2) => t("แสดงได้สูงสุดราว {0} ครั้งต่อวัน", { 0: n(Math.floor(b2 / Math.max(1, b.view_tokens)) * b.view_count) })}
    />
  );
  return (
    <section className="shop-ad">
      <BannerPreview shop={shop} />
      <h3>{t("แบนเนอร์หน้าแรก")}</h3>
      {mine?.billing === "flat" ? (
        <span className="small muted">
          {t("เหมาจ่าย")} {b.days} {t("วัน ·")} {n(b.price)} token
        </span>
      ) : (
        <span className="small muted sa-how">
          {price}{" "}
          <Info title={t("แบนเนอร์คิดเงินยังไง")}>
            <span>{t("หักตามการแสดงจริง · {0} (1 คนนับครั้งเดียวในครึ่งชั่วโมง)", { 0: price })}</span>
            <span>{t("แบนเนอร์หลายร้านสลับกันขึ้นเป็นรูปแรกแบบสุ่ม ร้านที่ตั้งงบเท่ากันได้โอกาสเท่ากัน")}</span>
            <span>{t("แอดมินตรวจรูปก่อนขึ้น ยังไม่หัก Token จนกว่าแบนเนอร์จะแสดงจริง")}</span>
          </Info>
        </span>
      )}
      {mine?.review === "pending" ? (
        <div className="stack" style={{ gap: 4 }}>
          <span className="badge warn">{t("รอแอดมินตรวจแบนเนอร์")}</span>
          <span className="small muted">
            {mine.billing === "flat"
              ? t("ผ่านแล้วจะขึ้นหน้าแรกและเริ่มนับ {0} วัน ถ้าไม่ผ่าน ร้านได้ Token คืนเต็มจำนวน", { 0: b.days })
              : t("ผ่านแล้วขึ้นหน้าแรกทันที ยังไม่หัก Token จนกว่าแบนเนอร์จะแสดงจริง")}
          </span>
          {mine.billing === "per_view" && (
            <>
              {budgetField}
              {budget !== String(mine.daily_budget) && (
                <button className="btn sm" onClick={saveBudget}>
                  {t("บันทึกงบใหม่")}
                </button>
              )}
              <button className="btn sm" onClick={stop}>
                {t("ยกเลิกแบนเนอร์")}
              </button>
            </>
          )}
        </div>
      ) : mine ? (
        <div className="stack" style={{ gap: 4 }}>
          <span className="badge ok">
            {mine.billing === "flat"
              ? `${t("แบนเนอร์ของร้านแสดงถึง")} ${new Date(mine.ends_at * 1000).toLocaleDateString(locale(), { day: "numeric", month: "short" })}`
              : t("แบนเนอร์ของร้านกำลังแสดง")}
          </span>
          {mine.stats && (
            <span className="small">
              {t("วันนี้: แสดง {0} ครั้ง · กด {1} ครั้ง", { 0: n(mine.stats.today_views), 1: n(mine.stats.today_taps) })}
              {mine.billing === "per_view" && <> · {t("ใช้ไป {0}/{1} Token", { 0: n(mine.stats.today_cost), 1: n(mine.daily_budget) })}</>}
              <br />
              {t("ทั้งแคมเปญ: แสดง {0} ครั้ง · กด {1} ครั้ง", { 0: n(mine.stats.views), 1: n(mine.stats.taps) })}
              {mine.billing === "per_view" && <> · {t("ใช้ไป {0} Token", { 0: n(mine.stats.cost) })}</>}
            </span>
          )}
          {mine.billing === "per_view" && (mine.stats?.today_cost ?? 0) >= mine.daily_budget && (
            <span className="small muted">{t("งบวันนี้ครบแล้ว แบนเนอร์จะกลับมาแสดงพรุ่งนี้")}</span>
          )}
          {mine.billing === "per_view" && data.balance <= 0 && <span className="small">{t("Token หมด แบนเนอร์หยุดแสดงจนกว่าจะเติม Token")}</span>}
          {mine.billing === "per_view" && (
            <>
              {budgetField}
              {budget !== String(mine.daily_budget) && (
                <button className="btn sm" onClick={saveBudget}>
                  {t("บันทึกงบใหม่")}
                </button>
              )}
              <button className="btn sm" onClick={stop}>
                {t("หยุดแบนเนอร์")}
              </button>
            </>
          )}
        </div>
      ) : (
        <>
          {b.rejected && (
            <div className="notice" role="status">
              {b.rejected.price > 0
                ? t("แบนเนอร์ล่าสุดไม่ผ่านการตรวจ: {0} · คืน {1} Token แล้ว", { 0: b.rejected.review_note, 1: n(b.rejected.price) })
                : t("แบนเนอร์ล่าสุดไม่ผ่านการตรวจ: {0}", { 0: b.rejected.review_note })}
            </div>
          )}
          {budgetField}
          <span className="row small muted" style={{ gap: 6 }}>
            {t("รูปแบนเนอร์ 1200×400 (3:1) ปรับกรอบได้หลังเลือกรูป")} <ImageTips kind="banner" />
          </span>
          {crop.dialog}
          <input
            ref={fileRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) crop.pick(f);
            }}
          />
          <button className="btn shop-ad-book" disabled={busy || lowBalance || tooLow} onClick={() => fileRef.current?.click()}>
            {busy ? t("กำลังส่ง…") : lowBalance ? t("Token ไม่พอ (ต้องมีอย่างน้อย {0})", { 0: n(min) }) : t("เลือกรูปแล้วส่งแบนเนอร์ให้ตรวจ")}
          </button>
        </>
      )}
    </section>
  );
}
