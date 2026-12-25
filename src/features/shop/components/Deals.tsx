/** ชิ้นส่วนร่วมของหน้าโปรโมชันและโค้ดส่วนลด */
import { useState, type ReactNode } from "react";
import { Link } from "@/app/router.tsx";
import { t } from "@/lib/i18n.ts";
import { Sheet } from "@/features/shop/components/Sheet.tsx";
import { InfoIcon } from "@/features/shop/icons.tsx";

export function DealTabs({ at }: { at: "promos" | "codes" }) {
  return (
    <nav className="sa-segs" aria-label={t("โปรและโค้ดส่วนลด")}>
      <Link href="/shop/promos" aria-current={at === "promos" ? "page" : undefined}>
        {t("โปรโมชัน")}
      </Link>
      <Link href="/shop/discounts" aria-current={at === "codes" ? "page" : undefined}>
        {t("โค้ดส่วนลด")}
      </Link>
    </nav>
  );
}

/** ปุ่ม ⓘ เปิดคำอธิบาย ช่องตัวเลขจึงสูงเท่ากัน */
export function Info({ title, children }: { title: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="sa-info" onClick={() => setOpen(true)} aria-label={t("{0} คืออะไร", { 0: title })}>
        <InfoIcon />
      </button>
      {open && (
        <Sheet title={title} onClose={() => setOpen(false)}>
          <div className="stack">{children}</div>
        </Sheet>
      )}
    </>
  );
}

export function DealStats({ rows }: { rows: { label: string; value: string; info?: ReactNode }[] }) {
  return (
    <div className="sa-stats">
      {rows.map((r) => (
        <div key={r.label}>
          <span className="lbl">
            {r.label}
            {r.info && <Info title={r.label}>{r.info}</Info>}
          </span>
          <strong>{r.value}</strong>
        </div>
      ))}
    </div>
  );
}

/** "ขั้น 2 จาก 3" กับแถบ */
export function Steps({ at, of }: { at: number; of: number }) {
  return (
    <div className="sa-steps" role="img" aria-label={t("ขั้น {0} จาก {1}", { 0: at, 1: of })}>
      {Array.from({ length: of }, (_, i) => (
        <i key={i} className={i < at ? "on" : ""} />
      ))}
    </div>
  );
}
