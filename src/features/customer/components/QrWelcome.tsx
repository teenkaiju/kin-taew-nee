/** สแกน QR ที่ร้านครั้งแรก (ยังไม่มีบัญชี): บอกว่าสั่งอย่างไร แล้วเข้าเมนูได้เลย ไม่ต้องสมัครก่อน · ขึ้นครั้งเดียวต่อเครื่อง */
import { baht } from "@/lib/api.ts";
import { fmtMinute, currentSlot } from "@shared/hours.ts";
import { initialOf } from "@/lib/initial.ts";
import { thumbUrl } from "@/lib/thumb.ts";
import { Photo } from "@/lib/transitions.tsx";
import { t } from "@/lib/i18n.ts";
import type { MenuItem, ShopDetail } from "@/features/customer/pages/ShopPage.tsx";
import { PhIcon, type PhIconName } from "@/features/customer/phone/kit.tsx";

const KEY = "ktn_qr_seen";
export function qrWelcomeSeen(): boolean {
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}
export function markQrWelcome() {
  try {
    localStorage.setItem(KEY, "1");
  } catch {
    // จำไม่ได้: ครั้งหน้าเห็นอีกครั้ง
  }
}

export function QrWelcome({ data, table, onMenu, onAdd }: { data: ShopDetail; table: string | null; onMenu: () => void; onAdd: (it: MenuItem) => void }) {
  const { shop, items } = data;
  const slot = shop.hours.auto ? currentSlot(shop.hours, Math.floor(Date.now() / 1000)) : null;
  const line = !shop.is_open
    ? [t("ร้านปิดอยู่ ดูเมนูไว้ก่อนได้")]
    : [
        slot ? t("เปิดถึง {0}", { 0: fmtMinute(slot[1] % 1440) }) : t("เปิดอยู่"),
        shop.queue_count ? t("คิวตอนนี้ {0}", { 0: shop.queue_count }) : t("ไม่มีคิว"),
        shop.queue_minutes ? t("รอราว {0} นาที", { 0: shop.queue_minutes }) : "",
      ];
  const dine = !!table && shop.methods.dinein;
  const steps: [PhIconName, string][] = [
    ["search", t("เลือกเมนู")],
    ["wallet", t("สแกนจ่ายเข้าบัญชีร้านโดยตรง")],
    [dine ? "table" : "check", dine ? t("ร้านเสิร์ฟที่โต๊ะ {0}", { 0: table }) : t("เสร็จแล้วมือถือเตือน แล้วค่อยเดินมารับ")],
  ];
  // เมนูที่มีรูปและสั่งได้ขึ้นก่อน
  const some = items
    .filter((i) => i.available)
    .sort((a, b) => Number(!!b.image_url) - Number(!!a.image_url))
    .slice(0, 3);
  return (
    <div className="phone ph ph-qrhi">
      <div className="cover">
        {shop.image_url ? <Photo src={shop.image_url} alt={t("รูปร้าน {0}", { 0: shop.name })} lazy={false} /> : initialOf(shop.name)}
        <span className="here">{t("คุณอยู่ที่ร้านนี้")}</span>
      </div>
      <main>
        <h1>{shop.name}</h1>
        <p className="ph-sub">{line.filter(Boolean).join(" · ")}</p>
        <section className="ph-group">
          <h2>{t("สั่งจากมือถือ ไม่ต้องยืนต่อคิว")}</h2>
          <ol>
            {steps.map(([icon, text]) => (
              <li key={text}>
                <span className="ic">
                  <PhIcon name={icon} size={20} />
                </span>
                {text}
              </li>
            ))}
          </ol>
        </section>
        {some.length > 0 && (
          <section className="ph-group">
            <h2>{t("เมนูของร้าน")}</h2>
            {some.map((it) => (
              <div key={it.id} className="ph-menu">
                <button type="button" className="main" onClick={onMenu}>
                  <span className="txt">
                    <strong>{it.name}</strong>
                    <span>{baht(it.price)}</span>
                  </span>
                  {it.image_url && (
                    <span className="pic">
                      <Photo src={thumbUrl(it.image_url)!} />
                    </span>
                  )}
                </button>
                <button type="button" className="plus" disabled={!shop.is_open} aria-label={t("เพิ่ม {0}", { 0: it.name })} onClick={() => onAdd(it)}>
                  <PhIcon name="plus" size={20} width={2.2} />
                </button>
              </div>
            ))}
          </section>
        )}
      </main>
      <footer>
        <button type="button" className="ph-btn primary" onClick={onMenu}>
          {t("ดูเมนูทั้งหมด")}
        </button>
        <span>{t("ดูได้เลย ยังไม่ต้องสมัคร")}</span>
      </footer>
    </div>
  );
}
