import { t } from "@/lib/i18n.ts";
import type { SlipReason } from "@shared/slip.ts";

/** ผลตรวจสลิปที่เก็บไว้กับออเดอร์ / รายการเติม Token (ของเก่าก่อนมี verdict มีแค่ qr_read) */
export type StoredSlipCheck = {
  qr_read?: boolean;
  bank_code?: string | null;
  bank_name?: string | null;
  ref_tail?: string;
  verdict?: "pass" | "warn";
  reasons?: SlipReason[];
  uploaded_after_qr_expiry?: boolean;
  within_qr_time?: boolean;
  duplicate?: boolean;
} | null;

/** บรรทัดสรุปผลตรวจ QR บนสลิปสำหรับร้าน/แอดมิน: [ข้อความ, โทน ok|warn|bad] */
export function slipCheckLine(c: StoredSlipCheck): [string, "ok" | "warn" | "bad" | ""] {
  if (!c) return [t("ยังไม่ได้ตรวจ"), ""];
  if (c.duplicate) return [t("สลิปซ้ำ"), "bad"];
  if (!c.verdict) {
    // สลิปที่แนบก่อนมีการตรวจแบบใหม่
    if (!c.qr_read) return [t("! อ่าน QR บนสลิปไม่ได้ ตรวจรูปให้ละเอียด"), "warn"];
    if (c.uploaded_after_qr_expiry || c.within_qr_time === false) return [t("! แนบหลัง QR หมดอายุ ดูเวลาโอนในแอปธนาคาร"), "warn"];
    return [t("✓ อ่าน QR บนสลิปได้ ไม่ซ้ำ"), "ok"];
  }
  const bank = c.bank_name ?? t("รหัสธนาคาร {0}", { 0: c.bank_code ?? "-" });
  const ref = c.ref_tail ? t("เลขอ้างอิงลงท้าย {0}", { 0: c.ref_tail }) : "";
  const base = [t("QR สลิปถูกต้อง ไม่ซ้ำ"), t("โอนจาก {0}", { 0: bank }), ref].filter(Boolean).join(" · ");
  if (c.verdict === "pass") return [`✓ ${base}`, "ok"];
  const why = (c.reasons ?? []).map((r) => (r === "bank_unknown" ? t("ธนาคารที่ระบบไม่รู้จัก") : t("แนบหลัง QR หมดอายุ ดูเวลาโอนในแอปธนาคาร")));
  return [`! ${base} · ${why.join(" · ")}`, "warn"];
}

export const toneColor = (tone: string) => (tone === "ok" ? "var(--ok)" : tone === "bad" ? "var(--bad)" : tone === "warn" ? "var(--warn)" : undefined);
