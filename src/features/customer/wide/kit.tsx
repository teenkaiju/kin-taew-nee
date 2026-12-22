/** ชิ้นส่วนของแอปลูกค้าบนจอกว้าง (แท็บเล็ต คอม) หน้าตาเดียวกับแอป iPad และแท็บเล็ต Android */
import { useEffect, useRef, type ReactNode } from "react";
import { Link } from "@/app/router.tsx";
import { t } from "@/lib/i18n.ts";

const PATHS = {
  back: "M15 5l-7 7 7 7",
  close: "M6 6l12 12M18 6L6 18",
  search: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4",
  share: "M12 15V4M8 7.5L12 3.5l4 4M7 11H5v9.5h14V11h-2",
  clock: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2",
  pin: "M12 21s-7-6.5-7-11.5a7 7 0 0 1 14 0C19 14.5 12 21 12 21zM12 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z",
  ticket: "M3 7h18v3.500a1.5 1.5 0 0 0 0 3V17H3v-3.500a1.5 1.5 0 0 0 0-3zM14 7v2M14 11v2M14 15v2",
  bag: "M6 8h12l1 12H5L6 8zM9 8V6a3 3 0 0 1 6 0v2",
  fork: "M7 3v7M4.5 3v4.500a2.5 2.5 0 0 0 5 0V3M7 10v11M16 13V3c2.5 1 3.5 4 3.5 7 0 2-1.5 3-3.5 3zM16 13v8",
  phone: "M6 3h3l1.5 5-2 1.500a12 12 0 0 0 6 6l1.5-2 5 1.500v3a2 2 0 0 1-2 2A16 16 0 0 1 4 5a2 2 0 0 1 2-2z",
  chat: "M4 5h16v11H9l-5 4z",
  nav: "M3 11l18-8-8 18-2-8z",
  clip: "M20 11.500l-8.2 8.200a5 5 0 0 1-7.1-7.100l8.5-8.500a3.4 3.4 0 0 1 4.8 4.800l-8.4 8.400a1.7 1.7 0 0 1-2.4-2.400l7.7-7.7",
  filter: "M4 7h10M18 7h2M4 17h4M12 17h8M16 5v4M10 15v4",
  next: "M9 6l6 6-6 6",
  more: "M12 5.500v.01M12 12v.01M12 18.500v.01",
} as const;
export type WideIconName = keyof typeof PATHS;

export const WideIcon = ({ name, size = 20 }: { name: WideIconName; size?: number }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d={PATHS[name]} />
  </svg>
);

/** ป้ายเล็ก */
export const Mark = ({
  tone = "",
  big = false,
  icon,
  children,
}: {
  tone?: "" | "ok" | "warn" | "brand" | "bad";
  big?: boolean;
  icon?: WideIconName;
  children: ReactNode;
}) => (
  <span className={`w-mark ${tone}${big ? " big" : ""}`}>
    {icon && <WideIcon name={icon} size={14} />}
    {children}
  </span>
);

/** หัวหน้าย่อย (หน้าร้าน จ่ายเงิน): ปุ่มกลับ ชื่อ ป้าย และปุ่มทางขวา */
export function WideHead({ back, title, marks, children }: { back: string; title: string; marks?: ReactNode; children?: ReactNode }) {
  return (
    <header className="w-bar">
      <Link href={back} className="w-round" aria-label={t("กลับ")}>
        <WideIcon name="back" size={22} />
      </Link>
      <div className="w-title">
        <h1>{title}</h1>
        {marks}
      </div>
      {children}
    </header>
  );
}

/** แผ่นกลางจอ (ปิดด้วย Esc แตะข้างนอก หรือปุ่มเสร็จแล้ว) */
export function WideDialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (el && !el.open) el.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      className="w-dialog"
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="w-dialog-box">
        <div className="w-dialog-head">
          <h2>{title}</h2>
          <button type="button" className="w-link" onClick={onClose}>
            {t("เสร็จแล้ว")}
          </button>
        </div>
        <div className="w-dialog-body">{children}</div>
      </div>
    </dialog>
  );
}

/** ปิ่นโต 3 ชั้นแบบเส้น (ทรงเดียวกับโลโก้) · level = ชั้นที่เติมแล้ว ชั้นบนสุดที่เติมใช้สี mark */
export function Pinto({ level = 3, color = "#111", mark = "var(--brand)", className }: { level?: number; color?: string; mark?: string; className?: string }) {
  return (
    <svg className={className} viewBox="0 0 110 136" aria-hidden="true">
      <g fill="none" stroke={color} strokeWidth="10" strokeLinecap="round" strokeLinejoin="round">
        <path d="M37 34V24a18 18 0 0 1 36 0v10" />
        <path d="M5 131V42q0-8 8-8h84q8 0 8 8v89" />
      </g>
      {[0, 1, 2].map((i) => (
        <rect key={i} x="16" y={108 - i * 30} width="78" height="25" rx="6" fill={i + 1 === level ? mark : color} opacity={i < level ? 1 : 0.18} />
      ))}
    </svg>
  );
}

/** ชื่อร้านที่ใช้โชว์ (ตัดป้ายร้านทดลอง) */
export const shopLabel = (name: string) => name.replace(/\s*\[ตัวอย่าง\]$/, "");
