/** เคสในกล่องซัพพอร์ตของแอดมิน: เลือกกล่องเปิด/ปิด ป้ายเลขเคส แถบปิดเคสและคะแนน */
import type { ReactNode } from "react";
import type { CaseInfo } from "@/components/CaseHelp.tsx";
import { t } from "@/lib/i18n.ts";

export type Box = "open" | "closed";
export type CaseCols = {
  case_no?: number | null;
  case_title?: string | null;
  case_topic?: string | null;
  case_closed_at?: number | null;
  case_stars?: number | null;
};
/** ปิดแล้วแต่ยังมีข้อความที่ไม่ได้อ่าน = อยู่กล่องเปิด กันตกหล่น */
export const inBox = (c: CaseCols & { unread?: number }, box: Box) => (c.case_closed_at != null && !c.unread) === (box === "closed");

export function BoxPills({ box, onChange, rows, children }: { box: Box; onChange: (b: Box) => void; rows: CaseCols[]; children?: ReactNode }) {
  const pills: [Box, string][] = [
    ["open", t("เคสเปิดอยู่")],
    ["closed", t("ปิดแล้ว")],
  ];
  return (
    <div className="adm-pills sm" role="group" aria-label={t("สถานะเคส")}>
      {pills.map(([k, label]) => (
        <button key={k} className={box === k ? "on" : ""} aria-pressed={box === k} onClick={() => onChange(k)}>
          {label} {rows.filter((r) => inBox(r, k)).length}
        </button>
      ))}
      {children}
    </div>
  );
}

export function CaseTag({ c }: { c: CaseCols }) {
  if (!c.case_no) return null;
  return (
    <small className="adm-case">
      #{c.case_no}
      {c.case_stars ? ` · ${c.case_stars}★` : ""}
    </small>
  );
}

export function CaseBar({ k, busy, onClose, note }: { k?: CaseInfo; busy: boolean; onClose: () => void; note?: string }) {
  if (!k) return null;
  return (
    <div className="adm-casebar">
      <span>
        {t("เคส #{0} · {1}", { 0: k.no, 1: t(k.title) })}
        {!k.open && ` · ${t("ปิดแล้ว")}`}
        {k.stars ? ` · ${k.stars}★` : ""}
        {k.note && <q>{k.note}</q>}
        {k.open && note && <small>{note}</small>}
      </span>
      {k.open && (
        <button className="btn" disabled={busy} title={note} onClick={onClose}>
          {t("ปิดเคส")}
        </button>
      )}
    </div>
  );
}
