/**
 * จำว่าลูกค้าเข้าร้านจากการ์ดโฆษณาในรายการร้าน — ส่งไปตอนสั่ง ให้เซิร์ฟเวอร์คิดค่าโฆษณาเมื่อออเดอร์สำเร็จ
 * นับเฉพาะร้านที่กดการ์ดโฆษณาล่าสุด และสั่งภายใน AD_ORDER_WINDOW_S
 */
const KEY = "ktn_ad_from";
export const AD_ORDER_WINDOW_S = 2 * 3600;

const nowS = () => Math.floor(Date.now() / 1000);

export function markFromAd(shopId: string) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ shopId, at: nowS() }));
  } catch {
    /* โหมดส่วนตัว: ไม่จำก็ไม่เป็นไร */
  }
}

export function cameFromAd(shopId: string): boolean {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "null") as { shopId?: string; at?: number } | null;
    return !!v && v.shopId === shopId && typeof v.at === "number" && v.at > nowS() - AD_ORDER_WINDOW_S;
  } catch {
    return false;
  }
}

export function clearFromAd() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* ไม่เป็นไร */
  }
}
