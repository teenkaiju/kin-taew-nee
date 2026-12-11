import { api } from "@/lib/api.ts";
import { ask as askDialog } from "./Ask.tsx";
import { t, translated } from "@/lib/i18n.ts";
import { slipCheckLine, type StoredSlipCheck } from "@/lib/slip-check.ts";

export type Dispute = {
  id: string;
  kind: "payment_not_received" | "refund_not_received";
  order_id: string;
  shop_id: string;
  customer_id: string;
  code: string;
  status: "open" | "resolved_ok" | "resolved_fake" | "closed_unclear";
  note: string | null;
  admin_note: string | null;
  created_at: number;
  resolved_at: number | null;
  slip_uploaded_at?: number | null;
  shared_at?: number | null;
  shop_name: string;
  customer_name: string;
  customer_email: string;
  verify_mode?: number;
  customer_completed: number;
  shop_reports: number;
  false_reports: number;
  has_slip: number;
  has_refund_slip: number | null;
  slip_shared: number;
  slip_check: StoredSlipCheck;
};

export type Overdue = { id: string; deadline_at: number; code: string; shop_name: string; shop_phone: string };

export const KIND: Record<Dispute["kind"], string> = translated({
  payment_not_received: "ร้านแจ้งไม่ได้รับเงิน",
  refund_not_received: "ลูกค้าแจ้งยังไม่ได้เงินคืน",
});

export const OUTCOME: Record<Dispute["status"], [string, string]> = translated({
  open: ["รอตัดสิน", "bad"],
  resolved_ok: ["ปิดแล้ว · ข้อมูลถูกต้อง", "ok"],
  resolved_fake: ["ปิดแล้ว · ผิดจริง", "bad"],
  closed_unclear: ["ปิดแล้ว · สรุปไม่ได้", ""],
});

export async function loadDisputes(status: "open" | "closed") {
  return (await api<{ disputes: Dispute[] }>(`/admin/disputes?status=${status}`)).disputes;
}

/** ตัดสินเรื่อง (ถามยืนยันก่อน) · คืน true เมื่อสำเร็จ */
export async function resolveDispute(id: string, outcome: "ok" | "fake" | "unclear", note: string, ask: string) {
  const r = await askDialog({ title: ask, body: note ? t("บันทึก: {0}", { 0: note }) : undefined, ok: t("ยืนยันการตัดสิน"), danger: outcome === "fake" });
  if (!r) return false;
  await api(`/admin/disputes/${id}/resolve`, { method: "POST", json: { outcome, note } });
  return true;
}

/** ขอให้ลูกค้าส่งหลักฐาน (ใช้คำสั่งเดียวกับหน้าผู้ใช้และธง) */
export async function askEvidence(d: Dispute) {
  await api(`/admin/users/${d.customer_id}/action`, { method: "POST", json: { action: "ask_evidence", note: "" } });
}

/** รูปสลิป: เห็นได้เมื่อเจ้าของสลิปยินยอมและเรื่องยังเปิด · ไม่งั้นบอกเหตุผล */
export function SlipBox({ d, big = false }: { d: Dispute; big?: boolean }) {
  const hasSlip = d.kind === "payment_not_received" ? d.has_slip : d.has_refund_slip;
  const visible = hasSlip && d.slip_shared && d.status === "open";
  return (
    <div className={`adm-slip${big ? " big" : ""}${visible ? " has-img" : ""}`}>
      {!hasSlip ? (
        t("ไม่มีรูป")
      ) : visible ? (
        <img src={`/api/admin/disputes/${d.id}/slip`} alt={t("สลิป")} />
      ) : (
        <span>
          {t("🔒 สลิปถูกเข้ารหัส ·")} {d.kind === "payment_not_received" ? t("รอลูกค้า") : t("รอร้าน")}
          {t("กดยินยอมให้ดู (ดูได้เฉพาะเรื่องที่เปิดอยู่)")}
        </span>
      )}
    </div>
  );
}

/** ผลตรวจสลิปอัตโนมัติ (ไม่มีข้อมูลเงิน) */
export function AutoChecks({ d }: { d: Dispute }) {
  const c = d.slip_check;
  if (!c) return <span className="adm-text adm-muted">{d.has_slip ? t("ยังไม่มีผลตรวจ") : t("ลูกค้ายังไม่ได้แนบสลิป")}</span>;
  return (
    <div className="adm-checks">
      {c.verdict ? (
        (() => {
          const [line, tone] = slipCheckLine(c);
          return <span className={tone}>{line}</span>;
        })()
      ) : (
        <>
          {c.qr_read ? <span className="ok">{t("✓ อ่าน QR บนสลิปได้ ไม่ซ้ำ")}</span> : <span className="warn">{t("! อ่าน QR บนสลิปไม่ได้")}</span>}
          {c.uploaded_after_qr_expiry ? <span className="warn">{t("! แนบหลัง QR หมดอายุ")}</span> : <span className="ok">{t("✓ แนบภายในอายุ QR")}</span>}
        </>
      )}
    </div>
  );
}
