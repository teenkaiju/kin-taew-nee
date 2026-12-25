/** ยอมรับข้อกำหนด: ลูกค้า (ครั้งแรก / ฉบับใหม่) และร้านค้า (เจ้าของร้านและพนักงาน ครั้งเดียว) · ข้อความยังเป็นร่าง */
import { useState } from "react";
import { api } from "@/lib/api.ts";
import { Link } from "@/app/router.tsx";
import { useSession } from "@/app/session.tsx";
import { toast } from "@/lib/motion.tsx";
import { logoutTo } from "@/features/auth/LoginOptions.tsx";
import { CUSTOMER_TERMS_EFFECTIVE } from "../../../shared/terms.ts";
import { t, locale } from "@/lib/i18n.ts";
import { useWide } from "@/lib/use-wide.ts";
import { AuthAlert, AuthButton, AuthHead, Ic, PintoMark } from "./kit/AuthKit.tsx";
import { AuthTick, IC, IcBox } from "./kit/AuthParts.tsx";

type Point = [icon: string, head: string, body: string];

const CUSTOMER_POINTS = (): Point[] => [
  [IC.store, t("กินแถวนี้คืออะไร"), t("ที่สั่งอาหารจากร้านหลัง มจพ ร้านเป็นคนทำอาหาร รับเงิน และส่งอาหารเอง")],
  [IC.money, t("การจ่ายเงิน"), t("จ่ายตรงกับร้าน เงินไม่ผ่านแอป เรื่องเงินคืนคุยกับร้าน ทีมงานช่วยประสานได้")],
  [IC.undo, t("การยกเลิก"), t("ยกเลิกเองได้ก่อนร้านรับออเดอร์ หลังจากนั้นติดต่อร้านในแชตออเดอร์")],
  [IC.ban, t("สิ่งที่ห้ามทำ"), t("สั่งปลอม รีวิวปลอม หรือใช้บัญชีคนอื่น ทีมงานระงับบัญชีได้")],
  [IC.lock, t("ข้อมูลของคุณ"), t("เก็บชื่อ อีเมล รูปจาก Google หรือ LINE ที่ส่งประจำ และประวัติออเดอร์ ส่งให้เฉพาะร้านที่คุณสั่ง ขอลบบัญชีได้ที่หน้าบัญชี")],
];
const SHOP_POINTS = (): Point[] => [
  [IC.pot, t("ร้านรับผิดชอบอะไร"), t("คุณภาพและความสะอาดของอาหาร ราคาในเมนู และการส่งตามที่รับออเดอร์")],
  [IC.money, t("การรับเงิน"), t("ร้านรับเงินจากลูกค้าเองผ่านบัญชีของร้าน แอปไม่ได้รับเงินแทน")],
  [IC.lock, t("ข้อมูลลูกค้า"), t("ชื่อและที่ส่งของลูกค้า ใช้ทำและส่งออเดอร์นั้นเท่านั้น ติดต่อลูกค้าผ่านแชตออเดอร์ในแอป")],
  [IC.team, t("บัญชีพนักงาน"), t("เจ้าของร้านเป็นคนเชิญและนำพนักงานออก พนักงานเห็นเฉพาะงานตามสิทธิ์ที่ได้")],
  [IC.ban, t("การระงับร้าน"), t("ทีมงานพักร้านได้เมื่อมีการร้องเรียนซ้ำ หรือข้อมูลร้านไม่ตรงจริง")],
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
  const wide = useWide();
  const ready = accept && (update || second);

  async function submit() {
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
  const title = shop ? t("ตกลงกันก่อนเปิดร้าน") : update ? t("ข้อกำหนดการใช้งานมีการเปลี่ยนแปลง") : t("ตกลงกันก่อนสั่ง");
  const lead = shop
    ? t("เจ้าของร้านและพนักงานกดครั้งเดียว")
    : update
      ? `${nick ? `${t("สวัสดี {0}", { 0: nick })} · ` : ""}${t("มีผลวันที่ {0} กดยอมรับเพื่อสั่งอาหารต่อ", {
          0: new Date(CUSTOMER_TERMS_EFFECTIVE).toLocaleDateString(locale(), { day: "numeric", month: "short", year: "numeric" }),
        })}`
      : t("สรุป 5 ข้อที่ควรรู้");
  const brand = shop ? "shop" : "customer";

  return (
    <main className={`ak ak-terms ${brand}`}>
      <div className="ak-read">
        <AuthHead title={title} sub={lead} />
        <span className="ak-draft">{t("ร่าง · ต้องตรวจข้อความก่อนใช้จริง")}</span>
        <ul className="ak-points">
          {(shop ? SHOP_POINTS() : CUSTOMER_POINTS()).map(([icon, head, body]) => (
            <li key={head}>
              <IcBox d={icon} size={22} />
              <span>
                <strong>{head}</strong>
                {body}
              </span>
            </li>
          ))}
        </ul>
        <Link href="/terms" className="ak-more">
          {t("อ่านฉบับเต็ม")}
          <Ic d={IC.chev} size={18} />
        </Link>
      </div>
      <div className="ak-side">
        {wide && (
          <div className="ak-grp">
            <PintoMark brand={brand} height={260} />
          </div>
        )}
        <div className="ak-ticks">
          <AuthTick on={accept} set={setAccept}>
            {shop ? t("ฉันอ่านและยอมรับข้อกำหนดสำหรับร้านค้า") : update ? t("ฉันอ่านและยอมรับข้อกำหนดฉบับใหม่") : t("ฉันอ่านและยอมรับข้อกำหนดการใช้งาน")}
          </AuthTick>
          {!update && (
            <AuthTick on={second} set={setSecond}>
              {shop ? (
                t("ฉันจะใช้ข้อมูลลูกค้าเฉพาะเพื่อทำและส่งออเดอร์")
              ) : (
                <>
                  {t("ฉันรับทราบ")} <Link href="/privacy">{t("นโยบายความเป็นส่วนตัว")}</Link>
                </>
              )}
            </AuthTick>
          )}
          {!shop && !update && (
            <AuthTick on={promo} set={setPromo} note={t("ไม่บังคับ ปิดได้ทุกเมื่อในตั้งค่า")}>
              {t("รับข่าวโปรโมชันของร้านแถวนี้")}
            </AuthTick>
          )}
          {error && <AuthAlert>{error}</AuthAlert>}
          <AuthButton disabled={!ready} busy={busy} onClick={submit}>
            {ready || busy ? (update ? t("ยอมรับ") : t("ยอมรับและไปต่อ")) : update ? t("ติ๊กยอมรับก่อนไปต่อ") : shop ? t("ติ๊กให้ครบก่อนไปต่อ") : t("ติ๊ก 2 ข้อแรกก่อนไปต่อ")}
          </AuthButton>
          <AuthButton kind="text" disabled={busy} onClick={decline}>
            {t("ไม่ยอมรับ ออกจากระบบ")}
          </AuthButton>
        </div>
      </div>
    </main>
  );
}
