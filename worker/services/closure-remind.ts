/** 18:00 เวลาไทย: เตือนร้านว่าพรุ่งนี้หยุด (เผื่อลืมว่าตั้งไว้ หรืออยากเปลี่ยนใจ) · เรียกจาก cron 5 นาที */
import type { Env } from "../types.ts";
import { addDays, bkkYmd, closureText, isFullDay, parseClosures } from "../../shared/closures.ts";
import { notify } from "./notify.ts";

const AT = 18 * 3600;

export async function remindClosures(env: Env, t: number): Promise<{ shops: number } | null> {
  const since = (((t + 7 * 3600) % 86400) + 86400) % 86400;
  if (since < AT || since >= AT + 300) return null;
  const tomorrow = addDays(bkkYmd(t), 1);
  const { results } = await env.DB.prepare("SELECT id, owner_id, closures FROM shops WHERE status = 'approved' AND closures LIKE ?")
    .bind(`%"from":"${tomorrow}"%`)
    .all<{ id: string; owner_id: string; closures: string }>();
  let shops = 0;
  for (const s of results) {
    const c = parseClosures(s.closures).find((x) => x.from === tomorrow && isFullDay(x));
    if (!c) continue;
    shops++;
    await notify(env, s.owner_id, {
      kind: "shop_closure",
      title: [`พรุ่งนี้ร้านหยุด (${closureText(c)})`, `Your shop is closed tomorrow (${closureText(c, "en")})`],
      body: ["ร้านจะปิดรับออเดอร์เอง เปลี่ยนใจแก้ได้ที่วันหยุดร้าน", "Ordering will close by itself. Change it under Holidays"],
      url: "/shop/holidays",
    });
  }
  return { shops };
}
