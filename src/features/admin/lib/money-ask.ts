/** คำถามยืนยันเรื่องเงินที่ใช้ทั้งหน้าเงินและหน้าวันนี้ (ข้อความเดียวกันทุกที่) */
import { locale, t } from "@/lib/i18n.ts";
import { ask } from "../components/Ask.tsx";

const n = (v: number) => v.toLocaleString(locale());

export const askTopupReject = (shop: string) =>
  ask({
    title: t("สลิปของ {0} ไม่ผ่าน?", { 0: shop }),
    body: t("ร้านจะได้รับแจ้งพร้อมเหตุผล และไม่ได้ Token จากสลิปนี้"),
    reason: { label: t("เหตุผลที่ไม่ผ่าน (ร้านจะเห็น)"), value: t("ยอดหรือชื่อผู้รับไม่ตรง") },
    ok: t("แจ้งว่าไม่ผ่าน"),
    danger: true,
  });

export const askFeePaid = (shop: string, fee: number) =>
  ask({
    title: t("เงินค่าบริการของ {0} เข้าแล้ว?", { 0: shop }),
    body: t("เช็กในแอปธนาคารว่าได้รับ {0}฿ แล้ว บิลนี้จะเป็นจ่ายแล้ว", { 0: n(fee) }),
    ok: t("เงินเข้าแล้ว"),
  });

export const askFeeReject = (shop: string) =>
  ask({
    title: t("เงินค่าบริการของ {0} ไม่เข้า?", { 0: shop }),
    body: t("บิลจะกลับไปรอจ่าย ร้านได้รับแจ้งพร้อมเหตุผล และมีเวลาจ่ายใหม่อย่างน้อย 2 วัน"),
    reason: { label: t("เหตุผล (ร้านจะเห็น)"), value: t("ตรวจแล้วไม่พบเงินเข้า") },
    ok: t("เงินไม่เข้า"),
    danger: true,
  });
