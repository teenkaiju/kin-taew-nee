import { shopAsk } from "@/features/shop/components/ShopAsk.tsx";
import { useEffect, useState } from "react";
import { api, upload } from "@/lib/api.ts";
import { compressImage } from "@/lib/image.ts";
import { ErrorBox } from "@/components/ui.tsx";
import type { MyShop } from "@/features/shop/ShopApp.tsx";
import { t } from "@/lib/i18n.ts";

/**
 * จ่ายตรงกับร้าน (เป๋าตัง/สิทธิรัฐ): ร้านใส่รูป QR ถุงเงิน แล้วเลือกวิธีรับที่ใช้ได้
 * บันทึกทันทีที่กด (แยกจากปุ่ม "บันทึก" ของหน้าตั้งค่า) · ร้านส่งปิดไว้ก่อนเสมอ
 */
export function PayShopSettings({ shop, onSaved }: { shop: MyShop; onSaved: (s: MyShop) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [qrVer, setQrVer] = useState(0);
  const [qrUrl, setQrUrl] = useState<string | null>(null);

  // รูป QR อยู่หลังล็อกอิน (ไม่เปิดสาธารณะ) โหลดเป็น blob แล้วแสดง
  useEffect(() => {
    if (!shop.payshop_has_qr) return setQrUrl(null);
    let url: string | null = null;
    fetch(`/api/shop/payshop-qr?v=${qrVer}`, { credentials: "same-origin" })
      .then((r) => (r.ok ? r.blob() : null))
      .then((b) => {
        if (b) setQrUrl((url = URL.createObjectURL(b)));
      })
      .catch(() => {});
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [shop.payshop_has_qr, qrVer]);

  async function patch(json: Record<string, boolean>) {
    setBusy(true);
    setError(null);
    try {
      const r = await api<{ shop: MyShop }>("/shop", { method: "PATCH", json });
      onSaved(r.shop);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function pickQr(file: File) {
    if (shop.payshop_has_qr) {
      const r = await shopAsk({
        title: t("เปลี่ยนบัญชีรับเงินของร้าน?"),
        body: t("ลูกค้าที่จ่ายผ่านเป๋าตังจะเห็นรูป QR ใหม่ทันที ระบบเก็บประวัติและแจ้งเตือนทุกเครื่องของคุณ"),
        ok: t("ยืนยันเปลี่ยนรูป QR"),
        cancel: t("กลับไปตรวจ"),
      });
      if (!r) return;
    }
    setBusy(true);
    setError(null);
    try {
      await upload("/shop/payshop-qr", await compressImage(file, 1000, { quality: 0.92, name: "qr" }));
      onSaved({ ...shop, payshop_has_qr: true });
      setQrVer((v) => v + 1);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  const on = !!shop.payshop_enabled;
  return (
    <section className="card stack">
      <h2>{t("จ่ายตรงกับร้าน (เป๋าตัง/สิทธิรัฐ)")}</h2>
      <label className="check">
        <input type="checkbox" checked={on} disabled={busy} onChange={(e) => patch({ payshop_enabled: e.target.checked })} />
        <span className="stack" style={{ gap: 0 }}>
          <span>{t("เปิดให้ลูกค้าจ่ายผ่านเป๋าตัง")}</span>
          <span className="small muted">{t("ลูกค้าใช้สิทธิรัฐ เช่น 60/40 จ่ายเข้าถุงเงินของร้าน")}</span>
        </span>
      </label>
      <div className="stack" style={{ gap: 6 }}>
        <span className="small muted">{t("QR ถุงเงินของร้าน · รูป QR จากแอปถุงเงิน ลูกค้าจะเห็นตอนจ่าย")}</span>
        {qrUrl && (
          <div className="qr-box" style={{ alignSelf: "flex-start" }}>
            <img src={qrUrl} alt={t("QR ถุงเงินของร้าน")} style={{ maxWidth: 180 }} />
          </div>
        )}
        <label className="btn sm" style={{ alignSelf: "flex-start" }}>
          {shop.payshop_has_qr ? t("เปลี่ยนรูป QR") : t("ใส่รูป QR")}
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            hidden
            disabled={busy}
            onChange={(e) => e.target.files?.[0] && pickQr(e.target.files[0])}
          />
        </label>
      </div>
      <span className="small muted">{t("ใช้ได้กับ")}</span>
      <label className="check">
        <input type="checkbox" checked={!!shop.payshop_pickup} disabled={busy} onChange={(e) => patch({ payshop_pickup: e.target.checked })} />
        {t("รับที่ร้าน")}
      </label>
      <label className="check">
        <input type="checkbox" checked={!!shop.payshop_dinein} disabled={busy} onChange={(e) => patch({ payshop_dinein: e.target.checked })} />
        {t("กินที่ร้าน")}
      </label>
      <label className="check">
        <input type="checkbox" checked={false} disabled />
        <span className="stack" style={{ gap: 0 }}>
          <span>{t("ร้านส่ง")}</span>
          <span className="small muted">{t("ปิดไว้ก่อน ขึ้นกับกติกาแต่ละรอบของโครงการว่าให้สแกนจ่ายตอนรับของจากคนส่งได้ไหม")}</span>
        </span>
      </label>
      <ErrorBox message={error} />
      <div className="notice">{t('เงินเข้าแอปถุงเงินของร้านตรง ไม่ผ่านกินแถวนี้ ออเดอร์จะเริ่มทำหลังร้านกด "เงินเข้าแล้ว" ในหน้าออเดอร์')}</div>
    </section>
  );
}
