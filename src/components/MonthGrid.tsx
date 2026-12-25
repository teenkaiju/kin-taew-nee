/** ปฏิทินเดือน แตะวันเริ่มแล้วแตะวันจบ · วันที่เป็น "YYYY-MM-DD" */
import { useState } from "react";
import { addDays } from "@shared/closures.ts";
import { getLang, locale, t } from "@/lib/i18n.ts";

const WEEK_TH = ["อา", "จ", "อ", "พ", "พฤ", "ศ", "ส"];
const WEEK_EN = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];
const utc = (ymd: string) => new Date(`${ymd}T00:00:00Z`);

export function MonthGrid({
  from,
  to,
  min,
  max,
  mark,
  onPick,
}: {
  from: string | null;
  to: string | null;
  min: string;
  max: string;
  /** จุดใต้วัน: full = หยุดทั้งวัน · part = บางช่วงหรือบางบริการ */
  mark: (ymd: string) => "full" | "part" | null;
  onPick: (ymd: string) => void;
}) {
  const [month, setMonth] = useState((from ?? min).slice(0, 7));
  const first = `${month}-01`;
  const lead = utc(first).getUTCDay();
  const next = (n: number) => {
    const d = utc(first);
    d.setUTCMonth(d.getUTCMonth() + n);
    return d.toISOString().slice(0, 7);
  };
  const days: string[] = [];
  for (let d = first; d.startsWith(month); d = addDays(d, 1)) days.push(d);
  const title = utc(first).toLocaleDateString(locale(), { month: "long", year: "numeric", timeZone: "UTC" });
  return (
    <div className="month">
      <div className="month-head">
        <button type="button" disabled={month <= min.slice(0, 7)} onClick={() => setMonth(next(-1))} aria-label={t("เดือนก่อน")}>
          ‹
        </button>
        <strong aria-live="polite">{title}</strong>
        <button type="button" disabled={month >= max.slice(0, 7)} onClick={() => setMonth(next(1))} aria-label={t("เดือนถัดไป")}>
          ›
        </button>
      </div>
      <div className="month-grid">
        {(getLang() === "en" ? WEEK_EN : WEEK_TH).map((w) => (
          <span key={w} className="wd" aria-hidden="true">
            {w}
          </span>
        ))}
        {days.map((d, i) => {
          const m = mark(d);
          const on = !!from && d >= from && d <= (to ?? from);
          const edge = d === from || d === (to ?? from);
          return (
            <button
              key={d}
              type="button"
              style={i === 0 ? { gridColumnStart: lead + 1 } : undefined}
              className={`${on ? (edge ? "on edge" : "on") : ""}${m ? ` m-${m}` : ""}`}
              disabled={d < min || d > max}
              aria-pressed={on}
              aria-label={
                utc(d).toLocaleDateString(locale(), { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }) +
                (m === "full" ? ` ${t("หยุด")}` : m ? ` ${t("หยุดบางส่วน")}` : "")
              }
              onClick={() => onPick(d)}
            >
              {Number(d.slice(8))}
            </button>
          );
        })}
      </div>
    </div>
  );
}
