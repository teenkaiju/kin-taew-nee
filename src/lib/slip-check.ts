import { t } from "@/lib/i18n.ts";
import { bkkDate, bkkTime, type SlipReason } from "@shared/slip.ts";
import type { BankCheck, SlipRest } from "@shared/slip-bank.ts";
import type { SlipCross, SlipTransfer } from "@shared/slip-cross.ts";

/** ผลตรวจสลิปที่เก็บไว้กับออเดอร์ / รายการเติม Token (ของเก่าก่อนมี verdict มีแค่ qr_read) */
export type StoredSlipCheck = {
  qr_read?: boolean;
  bank_code?: string | null;
  bank_name?: string | null;
  ref_tail?: string;
  slip_date?: string | null;
  verdict?: "pass" | "warn";
  reasons?: SlipReason[];
  uploaded_after_qr_expiry?: boolean;
  within_qr_time?: boolean;
  duplicate?: boolean;
  /** สลิปผ่านครบ ระบบรับเงินให้อัตโนมัติ (ร้าน/แอดมินย้อนได้ถ้าเงินไม่เข้า) */
  auto_passed?: boolean;
  /** ยอดที่อ่านได้จากรูปสลิป (สตางค์) · null = อ่านไม่ได้ · ไม่มีคีย์ = สลิปก่อนมีการอ่านยอด */
  amount_read?: number | null;
  amount_expected?: number;
  amount_match?: boolean | null;
  /** ตัวหนังสือบนรูปเทียบกับ QR ชื่อบัญชีร้าน และเวลาที่สั่ง (ร้านเห็นอย่างเดียว) */
  cross?: SlipCross;
  /** วันเวลาโอนบนรูปเทียบกับเวลาที่สั่ง (ร้านเห็นอย่างเดียว) */
  transfer?: SlipTransfer;
  /** ผลจากธนาคาร (เติม Token และค่าบริการ · แอดมินเห็นอย่างเดียว) */
  bank?: BankCheck;
  /** โอนขาด ลูกค้าจ่ายส่วนที่เหลือในแอปได้ */
  rest?: SlipRest;
} | null;

const thb = (satang: number) => `${(satang / 100).toLocaleString("th-TH", { maximumFractionDigits: 2 })}฿`;

/** บรรทัดยอดเงินบนสลิปสำหรับร้าน: [ข้อความ, โทน] · null = สลิปเก่าที่ไม่ได้อ่านยอด */
export function slipAmountLine(c: StoredSlipCheck): [string, "ok" | "warn" | "bad"] | null {
  if (!c || c.amount_expected == null) return null;
  if (c.amount_match === true) return [t("ยอดในสลิป {0} ตรงกับออเดอร์", { 0: thb(c.amount_read!) }), "ok"];
  if (c.amount_match === false && c.amount_read != null) {
    const diff = c.amount_expected - c.amount_read;
    return [
      diff > 0
        ? t("ยอดไม่ตรง: สลิป {0} · ออเดอร์ {1} (ขาด {2}) เช็กแอปธนาคารก่อนรับ", { 0: thb(c.amount_read), 1: thb(c.amount_expected), 2: thb(diff) })
        : t("ยอดไม่ตรง: สลิป {0} · ออเดอร์ {1} (เกิน {2})", { 0: thb(c.amount_read), 1: thb(c.amount_expected), 2: thb(-diff) }),
      "bad",
    ];
  }
  return [t("อ่านยอดในสลิปไม่ได้ เช็กยอดในแอปธนาคาร"), "warn"];
}

/** บรรทัดเวลาโอนสำหรับร้าน: [ข้อความ, โทน] · null = สลิปก่อนมีการอ่านเวลา */
export function slipTimeLine(c: StoredSlipCheck): [string, "ok" | "warn" | "bad"] | null {
  const x = c?.transfer;
  if (!x) return null;
  if (x.state === "unread") return [t("อ่านเวลาโอนในรูปไม่ได้ ดูวันเวลาบนสลิป"), "warn"];
  if (x.at == null) return [t("วันที่โอนในรูปไม่ตรงกับตอนสั่ง"), "bad"];
  // คนละวันกับที่สั่ง (โอนข้ามเที่ยงคืน หรือสลิปเก่า) ให้เห็นวันที่ด้วย
  const at = bkkDate(x.at) === bkkDate(x.ordered) ? bkkTime(x.at) : `${slipDateText(bkkDate(x.at))} ${bkkTime(x.at)}`;
  if (x.state === "ok") return [t("โอน {0}", { 0: at }), "ok"];
  return [t("โอน {0} · สั่ง {1}", { 0: at, 1: bkkTime(x.ordered) }), "bad"];
}

/** ข้อมูลบนรูปที่ไม่ตรง ร้านต้องตรวจเพิ่ม · ว่าง = ไม่มีข้อที่ขัดกัน */
export function slipCrossLines(c: StoredSlipCheck, withTime = true): string[] {
  const x = c?.cross;
  if (!x) return [];
  return [
    x.payee === "mismatch" && t("ชื่อผู้รับในรูปไม่ตรงกับบัญชีร้าน"),
    x.ref === "mismatch" && t("เลขอ้างอิงในรูปไม่ตรงกับ QR"),
    withTime && x.time === "mismatch" && (slipTimeLine(c)?.[0] ?? t("เวลาโอนในรูปไม่ตรงกับตอนสั่ง")),
  ].filter((s): s is string => !!s);
}

/** สลิปที่ยังไม่ผ่านครบ แต่ QR ถูกต้องและไม่ซ้ำ: บอกเฉพาะเรื่องที่ร้านต้องดูเอง (ไม่ขึ้นว่า "ถูกต้อง" ในบรรทัดเตือน) */
export function slipReasonLine(c: StoredSlipCheck): string | null {
  if (!c || c.duplicate || c.verdict !== "warn") return null;
  return [...slipCrossLines(c), ...unreadTime(c), ...(c.reasons ?? []).map(reasonText)].join(" · ") || null;
}

const unreadTime = (c: StoredSlipCheck) => (c?.transfer?.state === "unread" ? [slipTimeLine(c)![0]] : []);

const reasonText = (r: SlipReason) =>
  r === "bank_unknown" ? t("ธนาคารที่ระบบไม่รู้จัก") : r === "date_unknown" ? t("QR ธนาคารนี้ไม่มีวันที่ ดูวันที่โอนในแอปธนาคาร") : t("แนบหลัง QR หมดอายุ ดูเวลาโอนในแอปธนาคาร");

/** บรรทัดสรุปผลตรวจ QR บนสลิปสำหรับร้าน/แอดมิน: [ข้อความ, โทน ok|warn|bad] · withTime = false เมื่อแสดงเวลาโอนแยกบรรทัดแล้ว */
export function slipCheckLine(c: StoredSlipCheck, withTime = true): [string, "ok" | "warn" | "bad" | ""] {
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
  const date = c.slip_date ? t("โอนวันที่ {0} ตรงกับรายการ", { 0: slipDateText(c.slip_date) }) : "";
  const time = withTime && c.transfer?.state === "ok" ? slipTimeLine(c)![0] : "";
  const base = [t("QR สลิปถูกต้อง ไม่ซ้ำ"), t("โอนจาก {0}", { 0: bank }), date, time, ref].filter(Boolean).join(" · ");
  if (c.verdict === "pass") return [`✓ ${base}`, "ok"];
  const why = [...slipCrossLines(c, withTime), ...(withTime ? unreadTime(c) : []), ...(c.reasons ?? []).map(reasonText)];
  return [`! ${[base, ...why].join(" · ")}`, "warn"];
}

/** ผลจากธนาคาร · null = ไม่ได้ถาม หรือถามไม่ได้ ให้ดูผลของระบบเรา · shop = สลิปที่ลูกค้าโอนให้ร้าน */
export function bankLine(c: StoredSlipCheck, shop = false): [string, "ok" | "warn" | "bad"] | null {
  const b = c?.bank;
  if (!b || b.state === "off") return null;
  const r = c.rest;
  if (r && r.state !== "ok") {
    if (!r.sent) return [t("โอนมา {0} ขาด {1} ลูกค้าจ่ายส่วนที่เหลือในแอปได้", { 0: thb(r.paid), 1: thb(r.due) }), "warn"];
    if (r.state === "bad") return [t("ก้อนแรก {0} เข้าแล้ว สลิปใบที่สองไม่ตรง เช็กเงินเข้าอีก {1}", { 0: thb(r.paid), 1: thb(r.due) }), "bad"];
    return [t("ก้อนแรก {0} เข้าแล้ว รอเช็กอีก {1}", { 0: thb(r.paid), 1: thb(r.due) }), "warn"];
  }
  if (b.state === "not_found") return [shop ? t("ธนาคารไม่พบรายการโอนนี้ เช็กเงินเข้าก่อนรับ") : t("ธนาคารไม่พบรายการโอนนี้ เช็กเงินเข้าก่อนอนุมัติ"), "bad"];
  if (b.state === "unsupported") return [t("สลิปทรูมันนี่ ตรวจกับธนาคารไม่ได้ เช็กเงินเข้าเอง"), "warn"];
  if (b.amount == null) return [t("ธนาคารตอบข้อมูลไม่ครบ เช็กเงินเข้าเอง"), "warn"];
  const real = thb(b.amount);
  if (b.state === "ok") return [t("✓ ธนาคารยืนยัน {0} เข้าบัญชีถูกต้อง", { 0: real }), "ok"];
  const why = [
    b.amount_ok === false && t("ยอดจริง {0} ไม่ตรงกับ {1}", { 0: real, 1: thb(c!.amount_expected ?? 0) }),
    b.payee === "mismatch" && (shop ? t("เงินไม่ได้เข้าบัญชีของร้าน") : t("เงินไม่ได้เข้าบัญชีรับเงินของเรา")),
    b.name === "mismatch" && (shop ? t("เลขพร้อมเพย์ตรง แต่ชื่อบัญชีไม่ตรงกับที่ร้านตั้งไว้") : t("เลขพร้อมเพย์ตรง แต่ชื่อบัญชีไม่ตรงกับที่ตั้งไว้")),
    b.time === "mismatch" && t("เวลาโอนจริงไม่ตรงกับรายการ"),
    b.payee == null && t("เทียบบัญชีผู้รับไม่ได้"),
    b.time == null && t("ไม่รู้เวลาโอนจริง"),
    b.ref_ok === false && t("เลขอ้างอิงไม่ตรงกับธนาคาร"),
  ].filter(Boolean);
  if (b.amount_ok) why.unshift(t("ธนาคารพบรายการโอน {0}", { 0: real }));
  return [`! ${why.join(" · ")}`, b.state === "bad" ? "bad" : "warn"];
}

/** ร้านกดตรวจกับธนาคารอีกครั้งได้ไหม */
export const canRecheck = (c: StoredSlipCheck) => {
  const s = c?.rest?.sent && c.rest.state !== "ok" ? c.rest.state : c?.bank?.state;
  return s === "not_found" || s === "off";
};

/** ผลตรวจสลิปที่จ่ายให้แพลตฟอร์ม (เติม Token และค่าบริการ) สำหรับแอดมิน: มียอดเงินนำหน้า */
export function platformSlipLine(c: StoredSlipCheck): [string, "ok" | "warn" | "bad" | ""] {
  const bank = c && bankLine(c);
  if (bank) {
    // ธนาคารตอบแล้ว ไม่ต้องบอกผลอ่านจากรูป ยกเว้น QR ในรูปไม่ใช่ใบที่ส่งมา
    const swapped = c!.cross?.ref === "mismatch" ? ` · ${t("เลขอ้างอิงในรูปไม่ตรงกับ QR")}` : "";
    return [bank[0] + swapped, swapped && bank[1] === "ok" ? "warn" : bank[1]];
  }
  const own = ownSlipLine(c);
  return c?.bank ? [`${own[0]} · ${t("ตรวจกับธนาคารไม่ได้ ใช้ระบบของเราแทน")}`, own[1]] : own;
}

function ownSlipLine(c: StoredSlipCheck): [string, "ok" | "warn" | "bad" | ""] {
  const [raw, tone] = slipCheckLine(c);
  const line = raw.replace(t("ชื่อผู้รับในรูปไม่ตรงกับบัญชีร้าน"), t("ชื่อผู้รับในรูปไม่ตรงกับบัญชีรับเงิน"));
  if (!c || c.duplicate || c.amount_expected == null) return [line, tone];
  if (c.amount_match) return [`${line} · ${t("ยอดในสลิป {0} ตรง", { 0: thb(c.amount_read!) })}`, tone];
  const amount =
    c.amount_read == null ? t("อ่านยอดในสลิปไม่ได้ เช็กยอดในแอปธนาคาร") : t("ยอดในสลิป {0} ไม่ตรงกับ {1}", { 0: thb(c.amount_read), 1: thb(c.amount_expected) });
  return [`! ${amount} · ${line.replace(/^[✓!] /, "")}`, c.amount_read == null ? "warn" : "bad"];
}

const MONTHS = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];

/** "2026-12-10" → "10 ธ.ค." (แปลชื่อเดือนตามภาษาที่เลือก) */
export const slipDateText = (d: string) => `${Number(d.slice(8, 10))} ${t(MONTHS[Number(d.slice(5, 7)) - 1] ?? "")}`;

export const toneColor = (tone: string) => (tone === "ok" ? "var(--ok)" : tone === "bad" ? "var(--bad)" : tone === "warn" ? "var(--warn)" : undefined);
