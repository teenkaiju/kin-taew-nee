import { t } from "@/lib/i18n.ts";

/** ปุ่มหัวใจ เก็บ/เอาออกจากร้านโปรด */
export function FavButton({ on, name, onToggle, className = "fav-btn" }: { on: boolean; name: string; onToggle: () => void; className?: string }) {
  return (
    <button
      type="button"
      className={`${className}${on ? " on" : ""}`}
      aria-pressed={on}
      aria-label={on ? t("เอา {0} ออกจากร้านโปรด", { 0: name }) : t("เก็บ {0} เป็นร้านโปรด", { 0: name })}
      onClick={onToggle}
    >
      <svg width="22" height="22" viewBox="0 0 24 24" fill={on ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" aria-hidden="true">
        <path d="M12 21s-7-4.5-9.5-9A5.5 5.5 0 0 1 12 6a5.5 5.5 0 0 1 9.5 6c-2.5 4.5-9.5 9-9.5 9z" />
      </svg>
    </button>
  );
}
