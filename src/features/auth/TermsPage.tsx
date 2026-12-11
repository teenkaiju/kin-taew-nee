/** ยอมรับข้อกำหนด: ลูกค้า (ครั้งแรก / ฉบับใหม่) และร้านค้า (เจ้าของร้านและพนักงาน ครั้งเดียว) · ข้อความยังเป็นร่าง */
import { useState } from "react";
import { api } from "@/lib/api.ts";
import { Link } from "@/app/router.tsx";
import { useSession } from "@/app/session.tsx";
import { ErrorBox } from "@/components/ui.tsx";
import { toast } from "@/lib/motion.tsx";
import { logoutTo } from "@/features/auth/LoginOptions.tsx";
import { CUSTOMER_TERMS_EFFECTIVE } from "../../../shared/terms.ts";
import { t, locale } from "@/lib/i18n.ts";
import { StepBar } from "@/features/customer/components/kit.tsx";

type Point = [string, string];

const CUSTOMER_POINTS = (): Point[] => [
  [t("กินแถวนี้คืออะไร"), t("ที่สั่งอาหารจากร้านหลัง มจพ ร้านเป็นคนทำอาหาร รับเงิน และส่งอาหารเอง")],
  [t("การจ่ายเงิน"), t("จ่ายตรงกับร้าน เงินไม่ผ่านแอป เรื่องเงินคืนคุยกับร้าน ทีมงานช่วยประสานได้")],
  [t("การยกเลิก"), t("ยกเลิกเองได้ก่อนร้านรับออเดอร์ หลังจากนั้นติดต่อร้านในแชตออเดอร์")],
  [t("สิ่งที่ห้ามทำ"), t("สั่งปลอม รีวิวปลอม หรือใช้บัญชีคนอื่น ทีมงานระงับบัญชีได้")],
  [t("ข้อมูลของคุณ"), t("เก็บชื่อ อีเมล รูปจาก Google หรือ LINE ที่ส่งประจำ และประวัติออเดอร์ ส่งให้เฉพาะร้านที่คุณสั่ง ขอลบบัญชีได้ที่หน้าบัญชี")],
];
const SHOP_POINTS = (): Point[] => [
  [t("ร้านรับผิดชอบอะไร"), t("คุณภาพและความสะอาดของอาหาร ราคาในเมนู และการส่งตามที่รับออเดอร์")],
  [t("การรับเงิน"), t("ร้านรับเงินจากลูกค้าเองผ่านบัญชีของร้าน แอปไม่ได้รับเงินแทน")],
  [t("ข้อมูลลูกค้า"), t("ชื่อและที่ส่งของลูกค้า ใช้ทำและส่งออเดอร์นั้นเท่านั้น ติดต่อลูกค้าผ่านแชตออเดอร์ในแอป")],
  [t("บัญชีพนักงาน"), t("เจ้าของร้านเป็นคนเชิญและนำพนักงานออก พนักงานเห็นเฉพาะงานตามสิทธิ์ที่ได้")],
  [t("การระงับร้าน"), t("ทีมงานพักร้านได้เมื่อมีการร้องเรียนซ้ำ หรือข้อมูลร้านไม่ตรงจริง")],
];

export default function TermsPage({ kind, mode = "new" }: { kind: "customer" | "shop"; mode?: "new" | "update" }) {
  const { me, reload } = useSession();
  const [accept, setAccept] = useState(false);
  const [second, setSecond] = useState(false);
  const [promo, setPromo] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const shop = kind === "shop";
  const update = !shop && mode === "update";
  const ready = accept && (update || second);

  async function submit() {
    if (!ready) {
      setError(t("ติ๊กยอมรับข้อกำหนดและนโยบายก่อนดำเนินการต่อ"));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await api("/account/terms", {
        method: "POST",
        json: shop ? { kind: "shop", accept: true, customer_data: true } : { accept: true, privacy: true, promo: update ? undefined : promo },
      });
      await reload();
    } catch (e: any) {
      setError(e.message);
      setBusy(false);
    }
  }
  async function decline() {
    await logoutTo(reload, shop ? "/shop" : "/");
    toast(t("ออกจากระบบแล้ว ยังดูร้านได้โดยไม่เข้าสู่ระบบ"));
  }

  const nick = me?.user?.nickname || me?.user?.name || "";
  const title = shop ? t("ข้อกำหนดสำหรับร้านค้า") : update ? t("ข้อกำหนดการใช้งานมีการเปลี่ยนแปลง") : t("ข้อกำหนดการใช้งาน");
  const lead = shop
    ? t("เจ้าของร้านและพนักงานกดยอมรับครั้งเดียว ก่อนเปิดร้านหรือเข้าร่วมร้าน")
    : update
      ? t("มีผลวันที่ {0} กดยอมรับเพื่อสั่งอาหารต่อ", {
          0: new Date(CUSTOMER_TERMS_EFFECTIVE).toLocaleDateString(locale(), { day: "numeric", month: "short", year: "numeric" }),
        })
      : t("อ่านสรุปแล้วกดยอมรับก่อนเริ่มใช้ กินแถวนี้");
  const points = shop ? SHOP_POINTS() : CUSTOMER_POINTS();

  return (
    <div className={shop ? "terms-desk" : "phone cust-terms"}>
      <div className="phone-body terms-page">
        {!shop && !update && me?.needs?.profile && <StepBar step={1} of={2} />}
        {update && nick && <span className="muted">{t("สวัสดี {0}", { 0: nick })}</span>}
        <h1 style={{ marginBottom: 0 }}>{title}</h1>
        <p className="muted" style={{ margin: 0 }}>
          {lead}
        </p>
        <span className="badge warn" style={{ alignSelf: "flex-start" }}>
          {t("ร่าง · ต้องตรวจข้อความก่อนใช้จริง")}
        </span>
        <div className="card stack terms-points" role="region" aria-label={t("สรุปข้อกำหนด")} tabIndex={0}>
          {points.map(([head, body]) => (
            <div key={head} className="stack" style={{ gap: 2 }}>
              <strong>{head}</strong>
              <span className="terms-body">{body}</span>
            </div>
          ))}
          <Link href="/terms" className="small">
            {t("อ่านฉบับเต็ม")}
          </Link>
        </div>
        <ErrorBox message={error} />
        <label className="check">
          <input type="checkbox" checked={accept} onChange={(e) => setAccept(e.target.checked)} />
          <span>{shop ? t("ฉันอ่านและยอมรับข้อกำหนดสำหรับร้านค้า") : update ? t("ฉันอ่านและยอมรับข้อกำหนดฉบับใหม่") : t("ฉันอ่านและยอมรับข้อกำหนดการใช้งาน")}</span>
        </label>
        {!update && (
          <label className="check">
            <input type="checkbox" checked={second} onChange={(e) => setSecond(e.target.checked)} />
            <span>
              {shop ? (
                t("ฉันจะใช้ข้อมูลลูกค้าเฉพาะเพื่อทำและส่งออเดอร์")
              ) : (
                <>
                  {t("ฉันรับทราบ")} <Link href="/privacy">{t("นโยบายความเป็นส่วนตัว")}</Link>
                </>
              )}
            </span>
          </label>
        )}
        {!shop && !update && (
          <label className="check">
            <input type="checkbox" checked={promo} onChange={(e) => setPromo(e.target.checked)} />
            <span>
              {t("รับข่าวโปรโมชันของร้านแถวนี้")} <span className="muted small">{t("(ไม่บังคับ)")}</span>
            </span>
          </label>
        )}
        <button className={`btn primary block${shop ? "" : " xl"}`} aria-disabled={!ready} disabled={busy} onClick={submit}>
          {busy ? t("กำลังบันทึก…") : update ? t("ยอมรับ") : t("ยอมรับและดำเนินการต่อ")}
        </button>
        {!shop && !update && !ready && (
          <span className="small muted" style={{ textAlign: "center" }}>
            {t("ปุ่มกดได้เมื่อติ๊กครบ 2 ช่องแรก")}
          </span>
        )}
        <button className={`btn link block${shop ? "" : " xl text-muted"}`} disabled={busy} onClick={decline}>
          {t("ไม่ยอมรับ ออกจากระบบ")}
        </button>
      </div>
    </div>
  );
}
