import { crossBad, type SlipCross, type SlipTransfer } from "../../shared/slip-cross.ts";
import type { BankState } from "../../shared/slip-bank.ts";
import { bkkTime } from "../../shared/slip.ts";

type Result = {
  /** ผ่านครบ ร้านกดรับได้เลย */
  auto: boolean;
  bank?: BankState;
  amount_read: number | null;
  amount_match: boolean | null;
  transfer: SlipTransfer;
  cross: SlipCross;
};

const both = (satang: number) => [(satang / 100).toLocaleString("th-TH"), (satang / 100).toLocaleString("en-US")];

/** บรรทัดเดียวที่ร้านต้องรู้ก่อนกดรับ เรียงตามความสำคัญ [ไทย, อังกฤษ] */
function slipLine(total: number, r: Result): [string, string] {
  const [th, en] = both(total);
  if (r.auto)
    return r.bank === "ok"
      ? [`ธนาคารยืนยันสลิป ${th}฿ กดรับออเดอร์ได้เลย`, `Bank confirmed ${en}฿ · accept the order`]
      : [`สลิปผ่านอัตโนมัติ ${th}฿ กดรับออเดอร์ได้เลย`, `Slip auto-passed · ${en}฿ · accept the order`];
  if (r.bank === "not_found") return [`⚠️ ธนาคารไม่พบรายการโอน ${th}฿ เช็กเงินเข้าก่อนรับ`, `⚠️ The bank has no such transfer · ${en}฿ · check your bank app`];
  if (r.amount_match === false && r.amount_read != null) {
    const [readTh, readEn] = both(r.amount_read);
    return [`⚠️ ยอดในสลิป ${readTh}฿ ไม่ตรงกับ ${th}฿ เช็กแอปธนาคารก่อน`, `⚠️ Slip shows ${readEn}฿, order is ${en}฿ · check your bank app`];
  }
  if (r.transfer.state === "far" && r.transfer.at) {
    const [paid, ordered] = [bkkTime(r.transfer.at), bkkTime(r.transfer.ordered)];
    return [`⚠️ โอน ${paid} · สั่ง ${ordered} · ${th}฿ ตรวจก่อนรับ`, `⚠️ Paid at ${paid}, ordered at ${ordered} · ${en}฿ · check before accepting`];
  }
  if (crossBad(r.cross)) return [`⚠️ ข้อมูลในรูปสลิปไม่ตรงกัน ${th}฿ ตรวจเพิ่มก่อนรับ`, `⚠️ Details on the slip don't match · ${en}฿ · check before accepting`];
  return [`รอตรวจสลิป ${th}฿`, `Slip to check · ${en}฿`];
}

/** แจ้งร้านว่ามีออเดอร์ใหม่ พร้อมผลตรวจสลิป */
export function orderSlipNote(order: { code: string; total: number }, r: Result) {
  return {
    kind: "order_new",
    title: [`ออเดอร์ใหม่ #${order.code} 🔔`, `New order #${order.code} 🔔`] as [string, string],
    body: slipLine(order.total, r),
    url: "/shop",
  };
}
