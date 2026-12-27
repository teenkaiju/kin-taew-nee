import type { CSSProperties } from "react";
/** กราฟแท่งและแถบของเว็บแอดมิน: มีเลขบนแท่ง สีเข้มที่ค่าสูงสุด และตารางให้โปรแกรมอ่านจอ */
import { locale, t } from "@/lib/i18n.ts";

const n = (v: number) => v.toLocaleString(locale());
export type Bar = { label: string; value: number; title?: string };

export function Bars({ data, name, unit }: { data: Bar[]; name: string; unit: string }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  const top = data.findIndex((d) => d.value === max);
  // แท่งเยอะ: โชว์ชื่อห่าง ๆ และเลขเฉพาะแท่งสูงสุด
  const step = Math.ceil(data.length / 8);
  return (
    <>
      <div className={`adm-bars${data.length > 10 ? " many" : ""}`} aria-hidden="true">
        {data.map((d, i) => (
          <div key={`${d.label}-${i}`} title={`${d.title ?? d.label}: ${n(d.value)} ${unit}`} className={i === top && d.value ? "top" : ""}>
            <b>{data.length <= 10 || i === top ? n(d.value) : ""}</b>
            <i style={{ "--v": d.value ? Math.max(0.03, d.value / max) : 0 } as CSSProperties} />
            <span>{i % step === 0 ? d.label : ""}</span>
          </div>
        ))}
      </div>
      <div className="sr-only">
        <table>
          <caption>{name}</caption>
          <tbody>
            {data.map((d, i) => (
              <tr key={i}>
                <th scope="row">{d.title ?? d.label}</th>
                <td>
                  {n(d.value)} {unit}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

/** แถบสัดส่วน · max ไม่ใส่ = เทียบกับผลรวม (โชว์ %) */
export function Meters({ rows, unit }: { rows: [label: string, value: number][]; unit?: string }) {
  const sum = rows.reduce((s, [, v]) => s + v, 0);
  const max = unit ? Math.max(1, ...rows.map(([, v]) => v)) : Math.max(1, sum);
  return (
    <ul className="adm-meters">
      {rows.map(([label, v]) => (
        <li key={label}>
          <span>{label}</span>
          <strong>{unit ? `${n(v)} ${unit}` : `${sum ? Math.round((v / sum) * 100) : 0}%`}</strong>
          <i aria-hidden="true">
            <b style={{ width: `${(v / max) * 100}%` }} />
          </i>
        </li>
      ))}
    </ul>
  );
}
export const VIA: [string, string][] = [
  ["web", "เว็บ"],
  ["ios", "แอป iPhone"],
  ["android", "แอป Android"],
];

export function Seg<T extends string | number>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: readonly (readonly [T, string])[];
  onChange: (v: T) => void;
}) {
  return (
    <span className="adm-seg" role="group" aria-label={label}>
      {options.map(([k, text]) => (
        <button key={k} type="button" className={value === k ? "on" : ""} aria-pressed={value === k} onClick={() => onChange(k)}>
          {t(text)}
        </button>
      ))}
    </span>
  );
}

export function Num({ v, unit, label, sub, good }: { v: number | string | null | undefined; unit?: string; label: string; sub?: string; good?: boolean }) {
  return (
    <div className="adm-stat">
      <span className="v">
        {v == null ? "–" : typeof v === "number" ? n(v) : v}
        {unit && v != null ? ` ${unit}` : ""}
      </span>
      <span className="k">{label}</span>
      {sub && <span className={`s${good ? " good" : ""}`}>{sub}</span>}
    </div>
  );
}
