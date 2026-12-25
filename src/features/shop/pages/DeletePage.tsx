/**
 * ลบบัญชีจากเว็บร้านค้า (คู่กับ ios-shop DeleteAccountView) · เจ้าของ = ร้านปิดถาวร · พนักงาน = ออกจากร้านให้เอง
 * หลังบ้านเป็นคนตัดสินว่าลบได้ไหม (/account/delete-check?with_shop=1) หน้านี้แค่บอกและให้พิมพ์ยืนยัน
 */
import { useEffect, useState } from "react";
import { api, baht } from "@/lib/api.ts";
import { Link, navigate } from "@/app/router.tsx";
import { useSession } from "@/app/session.tsx";
import { ErrorBox, Loading } from "@/components/ui.tsx";
import { clearLastLogin } from "@/lib/last-login.ts";
import { Glyph } from "@/features/shop/icons.tsx";
import { toast } from "@/lib/motion.tsx";
import { t } from "@/lib/i18n.ts";

type Check = {
  ok: boolean;
  block: { code: string; error: string } | null;
  shop?: { role: "owner" | "front" | "delivery"; name: string; tokens: number; staff: number; payback: number } | null;
};
/** เรื่องที่ค้าง → หน้าที่ไปเคลียร์ได้ */
const FIX: Record<string, [string, string]> = {
  shop_orders: ["/shop", "ไปหน้าออเดอร์"],
  shop_refunds: ["/shop/refunds", "ไปหน้าคืนเงิน"],
  shop_disputes: ["/shop/support", "ติดต่อทีมงาน"],
};

export default function DeletePage() {
  const { reload } = useSession();
  const [check, setCheck] = useState<Check | null>(null);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const word = t("ลบบัญชี");
  useEffect(() => {
    api<Check>("/account/delete-check?with_shop=1")
      .then(setCheck)
      .catch((e) => setError(e.message));
  }, []);

  async function del() {
    setBusy(true);
    setError(null);
    try {
      await api("/account?with_shop=1", { method: "DELETE" });
      clearLastLogin();
      toast(t("ลบบัญชีแล้ว"));
      await reload();
      navigate("/shop", true);
    } catch (e: any) {
      setError(e.message);
      setBusy(false);
    }
  }

  const shop = check?.shop;
  const owner = shop?.role === "owner";
  const fix = check?.block ? FIX[check.block.code] : undefined;
  return (
    <div className="sa-page sa-delete">
      <h1>{t("ลบบัญชี")}</h1>
      <ErrorBox message={error} />
      {!check ? (
        !error && <Loading />
      ) : (
        <>
          <section className="sa-card">
            <strong>{owner ? t("ร้าน {0} จะปิดถาวร", { 0: shop.name }) : t("สิ่งที่จะหายไป")}</strong>
            <ul>
              {owner && <li>{t("ลูกค้าไม่เห็นร้านและสั่งไม่ได้อีก เมนู โปรโมชัน และโฆษณาหายทั้งหมด")}</li>}
              {owner && shop.tokens > 0 && (
                <li>
                  <b>{t("Token ที่เหลือ {0} Token หายไป ไม่คืนเป็นเงิน", { 0: shop.tokens.toLocaleString() })}</b>
                </li>
              )}
              {owner && shop.staff > 0 && <li>{t("พนักงาน {0} คนออกจากร้านโดยอัตโนมัติ", { 0: shop.staff })}</li>}
              {owner && shop.payback > 0 && <li>{t("ยอดโอนคืนจากแอป {0} ยังโอนเข้าพร้อมเพย์เดิมตามรอบ", { 0: baht(shop.payback) })}</li>}
              {shop && !owner && <li>{t("ออกจากร้าน {0} ให้เอง งานส่งที่ถืออยู่กลับไปที่ร้าน", { 0: shop.name })}</li>}
              <li>{t("ชื่อ อีเมล เบอร์ ประวัติ และแชทของบัญชีนี้ รวมถึงฝั่งสั่งอาหาร")}</li>
              <li>{t("ออกจากระบบทุกเครื่อง กู้คืนไม่ได้")}</li>
            </ul>
          </section>
          {check.block ? (
            <section className="sa-card">
              <span className="sa-alert">
                <Glyph name="warn" size={16} />
                {check.block.error}
              </span>
              {fix && (
                <Link href={fix[0]} className="btn">
                  {t(fix[1])}
                </Link>
              )}
            </section>
          ) : (
            <section className="sa-card">
              <label className="stack" style={{ gap: 6 }}>
                <strong>{t('พิมพ์ "{0}" เพื่อยืนยัน', { 0: word })}</strong>
                <input className="input" value={typed} onChange={(e) => setTyped(e.target.value)} disabled={busy} autoComplete="off" />
              </label>
              <button className="btn block xl danger-solid" disabled={typed.trim() !== word || busy} onClick={del}>
                {owner ? t("ปิดร้านและลบบัญชีถาวร") : t("ลบบัญชีถาวร")}
              </button>
            </section>
          )}
        </>
      )}
    </div>
  );
}
