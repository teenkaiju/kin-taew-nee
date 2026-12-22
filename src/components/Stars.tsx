import { useRef } from "react";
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

/** เลือกดาว 1–5 · เพิ่มคะแนน = ดาวใหม่เติมทีละดวง ลดคะแนน = ดับทันที */
export function StarPicker({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  const now = useRef(value);
  const before = useRef(value);
  if (now.current !== value) {
    before.current = now.current;
    now.current = value;
  }
  return (
    <div className="star-pick" role="radiogroup" aria-label={t("ให้คะแนน")}>
      {[1, 2, 3, 4, 5].map((i) => (
        <button
          key={i}
          type="button"
          role="radio"
          aria-checked={value === i}
          aria-label={t("{n} ดาว", { n: i })}
          className={i <= value ? (i > before.current ? "on pop" : "on") : ""}
          style={{ "--n": Math.max(0, i - before.current - 1) } as React.CSSProperties}
          onClick={() => onChange(i)}
        >
          <span>★</span>
        </button>
      ))}
    </div>
  );
}
