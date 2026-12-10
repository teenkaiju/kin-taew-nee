import { t } from "@/lib/i18n.ts";

/** ดาวแสดงคะแนน */
export function Stars({ value, size = 14 }: { value: number; size?: number }) {
  return (
    <span className="stars" style={{ fontSize: size }} aria-label={t("{n} จาก 5 ดาว", { n: value })}>
      {[1, 2, 3, 4, 5].map((i) => (
        <span key={i} aria-hidden="true" className={i <= Math.round(value) ? "on" : ""}>
          ★
        </span>
      ))}
    </span>
  );
}

/** เลือกดาว 1–5 */
export function StarPicker({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  return (
    <div className="star-pick" role="radiogroup" aria-label={t("ให้คะแนน")}>
      {[1, 2, 3, 4, 5].map((i) => (
        <button
          key={i}
          type="button"
          role="radio"
          aria-checked={value === i}
          aria-label={t("{n} ดาว", { n: i })}
          className={i <= value ? "on" : ""}
          onClick={() => onChange(i)}
        >
          ★
        </button>
      ))}
    </div>
  );
}
