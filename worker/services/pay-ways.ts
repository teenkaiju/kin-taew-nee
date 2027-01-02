import type { Env, Shop } from "../types.ts";
import { BANKS, readPayWays, showAccount, showPromptPay, type PayWay } from "../../shared/banks.ts";
import { unseal } from "../lib/vault.ts";
import { bankEdits } from "./banks.ts";
import { imageUrl } from "./shops.ts";

/** วิธีที่ร้านเปิดให้ลูกค้าจ่าย · เปิดไว้แต่ข้อมูลไม่ครบ = ไม่นับ · ไม่เหลือเลย = QR */
export function payWaysOf(s: Pick<Shop, "pay_ways" | "bank_code" | "bank_account">): PayWay[] {
  const on = readPayWays(s.pay_ways).filter((w) => w !== "bank" || (s.bank_code && s.bank_account));
  return on.length ? on : ["qr"];
}

/** ชื่อบัญชีทั้งหมดของร้าน: ใช้เทียบชื่อที่อ่านจากรูปสลิป */
export const payeeNames = (s: Pick<Shop, "promptpay_name" | "bank_holder">) => [...new Set([s.promptpay_name, s.bank_holder].filter(Boolean))].join(" ");

/**
 * ข้อมูลที่ลูกค้าใช้โอน (เฉพาะเจ้าของออเดอร์ที่ยังมียอดต้องจ่าย) · shop = แถวจากฐานข้อมูล (ยังเข้ารหัสอยู่)
 * แอปรุ่นเก่าไม่รู้จักช่องนี้ ยังเห็น QR ตามเดิม
 */
export async function payTo(env: Env, shop: Shop) {
  const ways = payWaysOf(shop);
  const [pp, account, edits] = await Promise.all([
    ways.includes("number") ? unseal(env, shop.promptpay_id) : null,
    ways.includes("bank") ? unseal(env, shop.bank_account ?? null) : null,
    ways.includes("bank") ? bankEdits(env) : null,
  ]);
  const edit = edits?.get(shop.bank_code ?? "");
  return {
    /** ชื่อบัญชีที่ QR โอนเข้า */
    qr_name: shop.promptpay_name,
    ways: ways.filter((w) => (w === "number" ? pp : w === "bank" ? account : true)),
    promptpay: pp ? { no: pp.replace(/\D/g, ""), show: showPromptPay(pp), name: shop.promptpay_name } : null,
    bank: account
      ? {
          code: shop.bank_code!,
          bank: edit?.name || BANKS.find((b) => b.code === shop.bank_code)?.name || "",
          logo_url: imageUrl(edit?.logo_key),
          no: account,
          show: showAccount(account),
          name: shop.bank_holder ?? "",
        }
      : null,
  };
}
