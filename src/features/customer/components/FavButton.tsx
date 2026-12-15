import { useEffect, useRef } from "react";
import { t } from "@/lib/i18n.ts";
import { replay, toast, usePrevious } from "@/lib/motion.tsx";

/** ปุ่มหัวใจ เก็บ/เอาออกจากร้านโปรด (หรือเมนูโปรดเมื่อ kind="menu") · กดแล้วหัวใจเด้ง 260ms และมีแถบแจ้งผลด้านล่าง */
export function FavButton({
  on,
  name,
  onToggle,
  onShowList,
  className = "fav-btn",
  kind = "shop",
}: {
  on: boolean;
  name: string;
  onToggle: () => void;
  /** ปุ่ม "ดูรายการ" ในแถบแจ้งผล (ถ้ามี) */
  onShowList?: () => void;
  className?: string;
  kind?: "shop" | "menu";
}) {
  const iconRef = useRef<HTMLSpanElement>(null);
  const clicked = useRef(false);
  const prev = usePrevious(on);
  useEffect(() => {
    if (!clicked.current || prev === undefined || prev === on) return;
    clicked.current = false;
    if (on) replay(iconRef.current, "an-bump");
    toast(
      kind === "menu"
        ? on
          ? t("เก็บ {0} เป็นเมนูโปรดแล้ว", { 0: name })
          : t("เอา {0} ออกจากเมนูโปรดแล้ว", { 0: name })
        : on
          ? t("เก็บ {0} เป็นร้านโปรดแล้ว", { 0: name })
          : t("เอา {0} ออกจากร้านโปรดแล้ว", { 0: name }),
      on && onShowList ? { action: { label: t("ดูรายการ"), run: onShowList } } : {}
    );
  }, [on, prev, name, onShowList, kind]);
  return (
    <button
      type="button"
      className={`${className}${on ? " on" : ""}`}
      aria-pressed={on}
      aria-label={
        kind === "menu"
          ? on
            ? t("เอา {0} ออกจากเมนูโปรด", { 0: name })
            : t("เก็บ {0} เป็นเมนูโปรด", { 0: name })
          : on
            ? t("เอา {0} ออกจากร้านโปรด", { 0: name })
            : t("เก็บ {0} เป็นร้านโปรด", { 0: name })
      }
      onClick={() => {
        clicked.current = true;
        onToggle();
      }}
    >
      <span ref={iconRef} style={{ display: "inline-flex" }}>
        <svg width="22" height="22" viewBox="0 0 24 24" fill={on ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <path d="M12 21s-7-4.5-9.5-9A5.5 5.5 0 0 1 12 6a5.5 5.5 0 0 1 9.5 6c-2.5 4.5-9.5 9-9.5 9z" />
        </svg>
      </span>
    </button>
  );
}
