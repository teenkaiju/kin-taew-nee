/** ชิ้นส่วนหน้าตาเฉพาะแอปลูกค้า (ตามดีไซน์): หัวหน้าแบบชื่อใหญ่, กล่องข้อความมีไอคอน, ไอคอนที่ใช้ซ้ำ */
import type { ReactNode } from "react";
import { Link } from "@/app/router.tsx";
import { t } from "@/lib/i18n.ts";

/** หัวหน้าแบบชื่อใหญ่ 20px (ไม่มีเส้นใต้) · sub = บรรทัดเล็กเหนือชื่อ เช่น ชื่อร้าน · href ว่าง = ไม่มีปุ่มกลับ */
export function PageHead({ href, title, sub, right }: { href?: string; title: ReactNode; sub?: ReactNode; right?: ReactNode }) {
  return (
    <div className="page-head">
      {href && (
        <Link href={href} className="page-head-back" aria-label={t("ย้อนกลับ")}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="M15 5l-7 7 7 7" />
          </svg>
        </Link>
      )}
      <div className="page-head-text">
        {sub && <span className="page-head-sub">{sub}</span>}
        <h1>{title}</h1>
      </div>
      {right}
    </div>
  );
}

const ICON_PATHS = {
  info: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v6M12 7.5h.01",
  alert: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 8v5M12 16h.01",
  x: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM15 9l-6 6M9 9l6 6",
  clock: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2",
  lock: "M7 11h10a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-6a2 2 0 0 1 2-2zM8 11V8a4 4 0 0 1 8 0v3",
  check: "M5 12l5 5L20 7",
  warn: "M12 3l10 18H2zM12 10v4M12 17h.01",
  flag: "M5 21V4M5 4h12l-2 4 2 4H5",
  nav: "M3 11l18-8-8 18-2-8z",
  chat: "M4 5h16v11H9l-5 4z",
  plus: "M12 5v14M5 12h14",
  qr: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 14h2M14 18h2v2M18 18h2v2",
  copy: "M10 8h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-8a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2zM16 8V4H4v12h4",
  tag: "M3 12V4h8l10 10-8 8zM7.5 10a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z",
  chevron: "M9 6l6 6-6 6",
  download: "M12 4v11M7 10l5 5 5-5M5 20h14",
} as const;
export type IconName = keyof typeof ICON_PATHS;

export function Icon({ name, size = 18, width = 2 }: { name: IconName; size?: number; width?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={width} aria-hidden="true">
      <path d={ICON_PATHS[name]} />
    </svg>
  );
}

/** กล่องข้อความมีไอคอนซ้าย · grey = ข้อมูลทั่วไป (พื้นเทา) · ok/warn/bad = สถานะ */
export function Note({
  tone = "grey",
  icon,
  title,
  children,
  role,
}: {
  tone?: "grey" | "ok" | "warn" | "bad" | "brand" | "plain";
  icon?: IconName;
  title?: ReactNode;
  children?: ReactNode;
  role?: "status" | "alert";
}) {
  const ic = icon ?? (tone === "ok" ? "check" : tone === "bad" ? "x" : tone === "warn" ? "warn" : "info");
  return (
    <div className={`kit-note ${tone}`} role={role}>
      <Icon name={ic} size={title ? 18 : 16} />
      <span className="kit-note-text">
        {title && <strong>{title}</strong>}
        {children && <span>{children}</span>}
      </span>
    </div>
  );
}

/** แถบความคืบหน้าแบบขั้น (เช่น ข้อกำหนด → กรอกข้อมูล) */
export function StepBar({ step, of }: { step: number; of: number }) {
  return (
    <div className="step-bar" aria-hidden="true">
      {Array.from({ length: of }, (_, i) => (
        <span key={i} className={i < step ? "on" : ""} />
      ))}
    </div>
  );
}
