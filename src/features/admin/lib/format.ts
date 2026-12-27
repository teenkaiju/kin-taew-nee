import { DAY_EN, DAY_TH, slotsText, type Hours } from "@shared/hours.ts";
import { timeTH } from "@/lib/api.ts";
import { getLang, locale, t } from "@/lib/i18n.ts";

/** 7 ธ.ค. */
export const dayMonth = (sec: number) => new Date(sec * 1000).toLocaleDateString(locale(), { day: "numeric", month: "short" });

/** วันนี้ 18:20 · เมื่อวาน 18:20 · 7 ธ.ค. 14:40 (ตามเวลาเครื่อง) */
export function whenTH(sec: number) {
  const d = new Date(sec * 1000);
  const today = new Date();
  const y = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
  const same = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
  if (same(d, today)) return t("วันนี้ {0}", { 0: timeTH(sec) });
  if (same(d, y)) return t("เมื่อวาน {0}", { 0: timeTH(sec) });
  return `${dayMonth(sec)} ${timeTH(sec)}`;
}

/** จันทร์ก่อน · วันติดกันที่เวลาเท่ากันรวมเป็นบรรทัดเดียว */
export function hoursLines(h: Hours): [days: string, time: string][] {
  const names = getLang() === "en" ? DAY_EN : DAY_TH;
  const out: { from: number; to: number; time: string }[] = [];
  for (const d of [1, 2, 3, 4, 5, 6, 0]) {
    const time = h.days[d].length ? slotsText(h.days[d]) : t("หยุด");
    const last = out[out.length - 1];
    if (last?.time === time) last.to = d;
    else out.push({ from: d, to: d, time });
  }
  return out.map((x) => [x.from === x.to ? names[x.from] : `${names[x.from]}–${names[x.to]}`, x.time]);
}
