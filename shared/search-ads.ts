/**
 * ร้านโฆษณาในหน้าค้นหา (เจ้าของสั่ง 2 ม.ค. 2570) · ฟังก์ชันล้วน รันบนเซิร์ฟเวอร์ ทุกแอปได้ผลเดียวกัน
 * ร้านที่ตรงคำค้นขึ้นก่อน ไม่เกิน 2 ร้าน · ไม่มีร้านที่ตรง = ขึ้นร้านที่ไม่เกี่ยวเป็นบางครั้ง 1 ร้าน
 * มีร้านซื้อหลายร้าน = สลับกันขึ้น งบเหลือมากได้ขึ้นบ่อยกว่า · ไม่เปลี่ยนลำดับผลค้นหาจริง
 */
export const SEARCH_ADS = 2;
/** โอกาสขึ้นร้านที่ไม่เกี่ยวเมื่อไม่มีร้านโฆษณาที่ตรง */
export const UNRELATED_CHANCE = 1 / 3;

/** ค้นเรื่องอาหารที่กินไม่ได้หรือข้อจำกัด: ห้ามขึ้นร้านที่ไม่เกี่ยว */
const LIMITS = /ฮาลาล|halal|มุสลิม|อิสลาม|อาหารเจ|(^|\s)เจ($|\s)|มังสวิรัติ|vegan|vegetarian|วีแกน|แพ้|ไม่ใส่|ไม่ทาน|ไม่กิน|ไม่มี|ปลอด|gluten|กลูเตน|(^|\s)(no|free)($|\s)/i;
export const isLimitQuery = (q: string) => LIMITS.test(q);

export type SearchAd = { shop_id: string; related: boolean };

/** budgets = งบวันนี้ที่เหลือของร้านที่โฆษณาทำงานอยู่ · matched = ร้านที่ตรงคำค้น · ready = เปิดรับออเดอร์อยู่ */
export function pickSearchAds(
  q: string,
  matched: string[],
  budgets: Map<string, number>,
  ready: (id: string) => boolean,
  dice: () => number = Math.random
): SearchAd[] {
  const draw = (ids: string[], n: number) => {
    const left = ids.filter((id) => budgets.has(id) && ready(id));
    const out: string[] = [];
    while (left.length && out.length < n) {
      const weight = (id: string) => Math.max(1, budgets.get(id)!);
      let at = dice() * left.reduce((s, id) => s + weight(id), 0);
      let i = left.findIndex((id) => (at -= weight(id)) < 0);
      if (i < 0) i = left.length - 1;
      out.push(...left.splice(i, 1));
    }
    return out;
  };
  const related = draw(matched, SEARCH_ADS);
  if (related.length) return related.map((shop_id) => ({ shop_id, related: true }));
  if (isLimitQuery(q) || dice() >= UNRELATED_CHANCE) return [];
  return draw([...budgets.keys()], 1).map((shop_id) => ({ shop_id, related: false }));
}
