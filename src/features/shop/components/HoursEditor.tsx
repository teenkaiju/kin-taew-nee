import { DAY_EN, DAY_TH, fmtMinute, type Hours, type Slot } from "@shared/hours.ts";
import { getLang, t } from "@/lib/i18n.ts";

const toMin = (v: string) => {
  const [h, m] = v.split(":").map(Number);
  return h * 60 + (m || 0);
};
// <input type="time"> ใช้ 24:00 ไม่ได้ → แสดง 23:59
const toInput = (m: number) => fmtMinute(Math.min(m, 1439));
const ORDER = [1, 2, 3, 4, 5, 6, 0];

/** ตั้งเวลาเปิด-ปิดรายวัน (สูงสุด 2 ช่วง/วัน) + สวิตช์โหมดอัตโนมัติ */
export function HoursEditor({ value, onChange }: { value: Hours; onChange: (h: Hours) => void }) {
  const names = getLang() === "en" ? DAY_EN : DAY_TH;
  const setDay = (d: number, slots: Slot[]) => onChange({ ...value, days: value.days.map((x, i) => (i === d ? slots : x)) });
  const copyToAll = (d: number) => onChange({ ...value, days: value.days.map(() => value.days[d].map((s) => [...s] as Slot)) });

  return (
    <section className="card stack" style={{ gap: 8 }}>
      <h2>{t("เวลาเปิด-ปิดร้าน")}</h2>
      <label className="check">
        <input type="checkbox" checked={value.auto} onChange={(e) => onChange({ ...value, auto: e.target.checked })} />
        <span className="stack" style={{ gap: 0 }}>
          <span>{t("เปิด-ปิดร้านอัตโนมัติตามเวลา")}</span>
          <span className="small muted">{t("ปิดอยู่ = ร้านกดเปิด/ปิดเองที่หน้าออเดอร์ตามเดิม")}</span>
        </span>
      </label>
      <div style={{ opacity: value.auto ? 1 : 0.55 }}>
        {ORDER.map((d) => {
          const slots = value.days[d];
          return (
            <div key={d} className="hours-row">
              <label className="check" style={{ minHeight: 40 }}>
                <input
                  type="checkbox"
                  checked={slots.length > 0}
                  onChange={(e) => setDay(d, e.target.checked ? [[600, 1200]] : [])}
                  aria-label={t("{day} เปิดร้าน", { day: names[d] })}
                />
                {names[d]}
              </label>
              <div className="stack" style={{ gap: 4 }}>
                {slots.length === 0 && <span className="small muted">{t("หยุด")}</span>}
                {slots.map((s, i) => (
                  <div key={i} className="row wrap" style={{ gap: 6 }}>
                    <input
                      className="input"
                      type="time"
                      value={toInput(s[0])}
                      aria-label={t("{day} เวลาเปิด", { day: names[d] })}
                      onChange={(e) => setDay(d, slots.map((x, j) => (j === i ? [toMin(e.target.value), x[1]] : x)) as Slot[])}
                    />
                    <span>–</span>
                    <input
                      className="input"
                      type="time"
                      value={toInput(s[1])}
                      aria-label={t("{day} เวลาปิด", { day: names[d] })}
                      onChange={(e) =>
                        setDay(d, slots.map((x, j) => (j === i ? [x[0], toMin(e.target.value) === 1439 ? 1440 : toMin(e.target.value)] : x)) as Slot[])
                      }
                    />
                    {slots.length > 1 && (
                      <button
                        type="button"
                        className="btn sm"
                        onClick={() =>
                          setDay(
                            d,
                            slots.filter((_, j) => j !== i)
                          )
                        }
                      >
                        {t("ลบช่วง")}
                      </button>
                    )}
                    {i === slots.length - 1 && slots.length < 2 && (
                      <button type="button" className="btn sm" onClick={() => setDay(d, [...slots, [1020, 1200]])}>
                        {t("+ ช่วงเย็น")}
                      </button>
                    )}
                    {i === 0 && (
                      <button type="button" className="btn sm" style={{ border: 0, color: "var(--brand-dark)" }} onClick={() => copyToAll(d)}>
                        {t("ใช้กับทุกวัน")}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
