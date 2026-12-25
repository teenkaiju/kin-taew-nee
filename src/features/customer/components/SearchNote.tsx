/** บรรทัดบนผลค้นหา: เจอกี่ร้าน แก้คำให้หรือไม่ · ไม่เจอ = บอกตรง ๆ แล้วเสนอร้านที่เปิดอยู่ */
import { t } from "@/lib/i18n.ts";
import type { FoodFound } from "@/lib/food-search.ts";

export function SearchNote({ found, count }: { found: FoodFound; count: number }) {
  const q = found.query.text;
  if (!found.by.size)
    return (
      <div className="found-none" role="status">
        <strong>{t("ยังไม่มีร้านขาย “{q}”", { q: found.term })}</strong>
        <span className="muted">{count ? t("ร้านที่สั่งได้ตอนนี้") : t("ลองคำสั้นลง หรือค้นชื่ออื่น")}</span>
      </div>
    );
  return (
    <div className="found-note" role="status">
      <strong>{t("เจอ {n} ร้าน", { n: count })}</strong>
      {found.query.fixed && <span className="muted">{t("แสดงผลของ “{q}”", { q })}</span>}
    </div>
  );
}
