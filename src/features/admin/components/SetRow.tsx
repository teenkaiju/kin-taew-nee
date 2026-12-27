/**
 * หน้าตั้งค่าแบบแถว: เห็นค่าปัจจุบันก่อน กดแก้แล้วช่องกรอกเปิดใต้แถวนั้น
 * (เจ้าของสั่ง 27 ธ.ค. 2569: หน้าเดิมเป็นกล่องฟอร์มกระจาย มีที่ว่างเยอะ)
 */
import { useId, useState, type ReactNode } from "react";
import { t } from "@/lib/i18n.ts";

export function SetGroup({ title, help, children }: { title: string; help?: string; children: ReactNode }) {
  const id = useId();
  return (
    <section className="adm-set" aria-labelledby={id}>
      <h2 id={id}>{title}</h2>
      {help && <span className="adm-help">{help}</span>}
      <div className="adm-set-rows">{children}</div>
    </section>
  );
}

export function SetRow({
  title,
  value,
  warn,
  button,
  action,
  children,
}: {
  title: string;
  /** ค่าตอนนี้ หรือผลของการยังไม่ตั้ง */
  value: ReactNode;
  warn?: boolean;
  /** ข้อความบนปุ่มเปิดฟอร์ม */
  button?: string;
  /** ปุ่มของแถวเองแทนฟอร์ม เช่น เปิดระบบคิดเงิน */
  action?: ReactNode;
  /** ฟอร์มที่เปิดใต้แถว · เรียก close เมื่อบันทึกสำเร็จ */
  children?: (close: () => void) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <div className="adm-set-row">
      <div className="top">
        <div className="txt">
          <strong>{title}</strong>
          <span className={warn ? "warn" : undefined}>{value}</span>
        </div>
        {action ?? (
          <button
            className="btn"
            aria-expanded={open}
            aria-controls={id}
            aria-label={`${open ? t("ยกเลิก") : (button ?? t("แก้ไข"))} ${title}`}
            onClick={() => setOpen(!open)}
          >
            {open ? t("ยกเลิก") : (button ?? t("แก้ไข"))}
          </button>
        )}
      </div>
      {open && children && (
        <div id={id} className="form">
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  );
}
