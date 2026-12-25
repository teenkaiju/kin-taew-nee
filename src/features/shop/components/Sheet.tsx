import { useEffect, useRef, type ReactNode } from "react";
import { t } from "@/lib/i18n.ts";
import { Glyph } from "@/features/shop/icons.tsx";

/** แผ่นของแอปร้าน: มือถือเลื่อนขึ้นจากล่าง จอกว้างอยู่กลางจอ · ใช้ <dialog> จึงล็อกโฟกัสและปิดด้วย Esc ได้เอง */
export function Sheet({ title, sub, onClose, wide, children }: { title: string; sub?: ReactNode; onClose: () => void; wide?: boolean; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const head = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
    // โฟกัสที่หัวข้อ ไม่ใช่ปุ่มปิด (ไม่งั้นปุ่มปิดมีวงส้มทุกครั้งที่เปิดแผ่น)
    head.current?.focus({ preventScroll: true });
    return () => d?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className={`sa-sheet${wide ? " wide" : ""}`}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => e.target === ref.current && onClose()}
    >
      <div className="sa-sheet-in">
        <header className="sa-sheet-head">
          <span className="txt">
            <h2 ref={head} tabIndex={-1}>
              {title}
            </h2>
            {sub && <span className="sub">{sub}</span>}
          </span>
          <button className="sa-round" onClick={onClose} aria-label={t("ปิด")}>
            <Glyph name="x" />
          </button>
        </header>
        <div className="sa-sheet-body">{children}</div>
      </div>
    </dialog>
  );
}

/** แถวคำสั่งในแผ่น */
export function SheetRow({
  icon,
  label,
  sub,
  danger,
  disabled,
  onClick,
}: {
  icon: string;
  label: string;
  sub?: string;
  danger?: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button className={`sa-row${danger ? " danger" : ""}`} disabled={disabled} onClick={onClick}>
      <Glyph name={icon} />
      <span className="txt">
        <span className="lbl">{label}</span>
        {sub && <span className="sub">{sub}</span>}
      </span>
    </button>
  );
}

/** สวิตช์แบบแอป (พื้นที่แตะ 44) */
export function Switch({ on, label, disabled, onChange }: { on: boolean; label: string; disabled?: boolean; onChange: () => void }) {
  return (
    <button type="button" className="sa-switch" role="switch" aria-checked={on} aria-label={label} disabled={disabled} onClick={onChange}>
      <span />
    </button>
  );
}

/** ปิ่นโตเปล่า + คำสั้น ๆ */
export function PintoEmpty({ title, sub }: { title: string; sub?: string }) {
  return (
    <div className="sa-empty">
      <svg viewBox="138 119 236 302" height="72" fill="none" stroke="currentColor" aria-hidden="true">
        <path d="M220 200v-34a36 36 0 0 1 72 0v34M149 399V215q0-17 17-17h180q17 0 17 17v184" strokeWidth="22" strokeLinecap="round" strokeLinejoin="round" />
        {[356, 291, 226].map((y) => (
          <rect key={y} x="175" y={y + 3} width="162" height="48" rx="10" strokeWidth="6" />
        ))}
      </svg>
      <strong>{title}</strong>
      {sub && <span>{sub}</span>}
    </div>
  );
}
