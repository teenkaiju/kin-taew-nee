import { useEffect, useState } from "react";
import { api, timeTH } from "@/lib/api.ts";
import { locale, t } from "@/lib/i18n.ts";

const dateText = (sec: number) => new Date(sec * 1000).toLocaleDateString(locale(), { day: "numeric", month: "short", year: "2-digit" });

type Change = {
  id: string;
  kind: "promptpay" | "payshop_qr";
  old_name: string | null;
  new_name: string | null;
  old_tail: string | null;
  new_tail: string | null;
  device: string | null;
  created_at: number;
};

const line = (name: string | null, tail: string | null) => [name, tail && t("ลงท้าย {0}", { 0: tail })].filter(Boolean).join(" ") || "—";

/** ประวัติการเปลี่ยนบัญชีรับเงิน · ไม่เคยเปลี่ยน = ไม่แสดง */
export function PayoutHistory() {
  const [rows, setRows] = useState<Change[]>([]);
  useEffect(() => {
    api<{ changes: Change[] }>("/shop/payout-history")
      .then((r) => setRows(r.changes))
      .catch(() => {});
  }, []);
  if (!rows.length) return null;
  return (
    <details className="stack">
      <summary>{t("ประวัติการเปลี่ยน ({0})", { 0: rows.length })}</summary>
      <ul className="stack" style={{ gap: 10, listStyle: "none", padding: 0, margin: "10px 0 0" }}>
        {rows.map((r) => (
          <li key={r.id} className="stack" style={{ gap: 0 }}>
            <span>{r.kind === "payshop_qr" ? t("เปลี่ยนรูป QR ถุงเงิน") : `${line(r.old_name, r.old_tail)} → ${line(r.new_name, r.new_tail)}`}</span>
            <span className="small muted">
              {dateText(r.created_at)} {timeTH(r.created_at)}
              {r.device ? ` · ${r.device}` : ""}
            </span>
          </li>
        ))}
      </ul>
      <span className="small muted">{t("ถ้ามีรายการที่คุณไม่ได้ทำ เปลี่ยนกลับแล้วทักทีมงานทันที")}</span>
    </details>
  );
}
