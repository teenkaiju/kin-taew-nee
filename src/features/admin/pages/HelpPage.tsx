import { useCallback, useEffect, useState } from "react";
import { api, setHelpShop, timeTH } from "@/lib/api.ts";
import { Link, navigate } from "@/app/router.tsx";
import { ErrorBox, Loading } from "@/components/ui.tsx";
import { usePolling } from "@/lib/polling.ts";
import { useMinutesLeft, type HelpGrant } from "@/components/SupportThread.tsx";
import MenuPage from "@/features/shop/pages/MenuPage.tsx";
import SettingsPage from "@/features/shop/pages/SettingsPage.tsx";
import type { MyShop } from "@/features/shop/ShopApp.tsx";
import { t } from "@/lib/i18n.ts";
import { Icon, Note, PageHead } from "../components/AdminLayout.tsx";

type Status = { shop: { id: string; name: string }; grant: HelpGrant; now: number };

const TABS = [
  ["menu", "เมนู ราคา ตัวเลือก รูป"],
  ["settings", "เวลาเปิด-ปิด ค่าส่ง"],
] as const;
const LOCKED = ["พร้อมเพย์", "สลิป", "ยอดเงิน"];

/**
 * โหมดช่วยแก้ร้าน: ใช้หน้าเมนู/ตั้งค่าเดียวกับร้าน แต่ทุกคำขอแนบรหัสร้าน
 * เซิร์ฟเวอร์ตรวจสิทธิ์ทุกครั้ง แก้ได้เฉพาะเมนู ตัวเลือก รูป เวลาเปิด-ปิด ค่าส่ง และบันทึกให้ร้านเห็น
 */
export default function HelpPage({ shopId }: { shopId: string }) {
  const [st, setSt] = useState<Status | null>(null);
  const [shop, setShop] = useState<MyShop | null>(null);
  const [tab, setTab] = useState<(typeof TABS)[number][0]>("menu");
  const [error, setError] = useState<string | null>(null);

  const granted = st?.grant?.status === "granted";
  const left = useMinutesLeft(granted ? st!.grant!.expires_at : null, st?.now);

  const check = useCallback(async () => {
    try {
      const r = await api<Status>(`/admin/help/${shopId}`);
      setSt(r);
      setError(null);
    } catch (e: any) {
      setError(e.message);
    }
  }, [shopId]);
  useEffect(() => {
    check();
  }, [check]);
  usePolling(check, 30000);

  // เปิด/ปิดการแนบรหัสร้านตามสิทธิ์ (ปิดเสมอเมื่อออกจากหน้านี้)
  useEffect(() => {
    if (!granted) {
      setHelpShop(null);
      return;
    }
    setHelpShop(shopId);
    api<{ shop: MyShop }>("/shop")
      .then((r) => setShop(r.shop))
      .catch((e) => setError(e.message));
    return () => setHelpShop(null);
  }, [granted, shopId]);
  useEffect(() => {
    if (granted && left === 0) check();
  }, [granted, left, check]);

  async function exit() {
    try {
      await api(`/admin/support/${shopId}/grant-end`, { method: "POST" });
    } catch {}
    setHelpShop(null);
    navigate(`/admin/support?shop=${shopId}`);
  }

  if (!st) return error ? <ErrorBox message={error} /> : <Loading />;
  if (!granted)
    return (
      <div className="adm-card" style={{ maxWidth: 520 }}>
        <h1 style={{ fontSize: 22 }}>{t("ยังเข้าโหมดช่วยแก้ไม่ได้")}</h1>
        <p className="muted" style={{ margin: 0 }}>
          {t("{0} ยังไม่ได้อนุญาต หรือสิทธิ์หมดเวลาแล้ว ขอสิทธิ์ใหม่ได้ในกล่องซัพพอร์ต", { 0: st.shop.name })}
        </p>
        <Link href={`/admin/support?shop=${shopId}`} className="btn primary" style={{ alignSelf: "flex-start" }}>
          {t("กลับไปกล่องซัพพอร์ต")}
        </Link>
      </div>
    );

  return (
    <>
      <div className="adm-helpbar" role="status">
        <div className="who">
          <Icon name="shield" size={22} />
          <span>
            <strong>{t("กำลังแก้ร้าน {0} ในนามทีมงาน", { 0: st.shop.name })}</strong>
            <span title={t("ถึง {0}", { 0: timeTH(st.grant!.expires_at!) })}>{t("เหลือ {0} นาที · ทุกการแก้ถูกบันทึกและร้านเห็น", { 0: left })}</span>
          </span>
        </div>
        <button className="btn" onClick={exit}>
          {t("ออกจากโหมดช่วยแก้")}
        </button>
      </div>
      <PageHead title={tab === "menu" ? t("เมนูของ {0}", { 0: st.shop.name }) : t("เวลาเปิด-ปิดและค่าส่งของ {0}", { 0: st.shop.name })} />
      <ErrorBox message={error} />
      <div className="adm-pills" role="tablist" aria-label={t("ส่วนที่แก้ได้")}>
        {TABS.map(([k, label]) => (
          <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? "on" : ""} onClick={() => setTab(k)}>
            {t(label)}
          </button>
        ))}
        {LOCKED.map((x) => (
          <button key={x} className="locked" aria-disabled="true" disabled title={t("ล็อก ทีมงานไม่เห็นและแก้ไม่ได้")}>
            <Icon name="lock" size={14} />
            {t(x)}
          </button>
        ))}
      </div>
      {/* รอให้แนบรหัสร้านก่อน (โหลดร้านเสร็จ) แล้วค่อยแสดงหน้าที่เรียก API ของร้าน */}
      {!shop ? <Loading /> : tab === "menu" ? <MenuPage /> : <SettingsPage shop={shop} onSaved={setShop} help />}
      <Note tone="grey" icon="lock">
        {t("พร้อมเพย์ สลิป และยอดเงินของร้านถูกล็อก ทีมงานไม่เห็นและแก้ไม่ได้ แม้อยู่ในโหมดช่วยแก้")}
      </Note>
    </>
  );
}
