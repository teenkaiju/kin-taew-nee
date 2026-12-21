/**
 * เปิดอยู่ในแอปร้านค้า Android จาก Google Play (TWA) หรือไม่
 * แอปเปิดเว็บพร้อม referrer android-app://com.kintaewnee.shop · จำไว้ใน sessionStorage
 * (เฉพาะแท็บของแอป ไม่ปนกับ Chrome ปกติที่ใช้ที่เก็บข้อมูลชุดเดียวกัน) เผื่อโหลดหน้าใหม่ภายหลัง
 *
 * ในแอปต้องไม่มีปุ่ม ลิงก์ หรือข้อความชวนไปจ่ายเงินนอก Google Play
 * เลยซ่อนการเติม Token ทั้งหมด ให้ร้านเติมผ่านเว็บร้านค้าเอง (ดู PRODUCT-RULES "รายได้แพลตฟอร์ม")
 */
import { isShopAppReferrer } from "@shared/android.ts";

const KEY = "kt:shop-app";
let cached: boolean | null = null;

export function inShopApp(): boolean {
  if (cached !== null) return cached;
  let yes = false;
  try {
    yes = sessionStorage.getItem(KEY) === "1";
    if (!yes && isShopAppReferrer(document.referrer)) {
      yes = true;
      sessionStorage.setItem(KEY, "1");
    }
  } catch {
    yes = isShopAppReferrer(typeof document !== "undefined" ? document.referrer : "");
  }
  cached = yes;
  return yes;
}
