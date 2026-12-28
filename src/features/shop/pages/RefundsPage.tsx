import { useCallback, useEffect, useRef, useState } from "react";
import { api, baht } from "@/lib/api.ts";
import { useOnShopLive } from "@/features/shop/live.ts";
import { fetchRecent, last } from "@/lib/recent.ts";
import { compressSlip, readSlipQr } from "@/lib/image.ts";
import { ErrorBox, Loading } from "@/components/ui.tsx";
import { DisputeConsent } from "@/components/DisputeConsent.tsx";
import { t, translated } from "@/lib/i18n.ts";

type ShopRefund = {
  id: string;
  code: string;
  amount: number;
  reason: string;
  order_id: string;
  status: "awaiting_info" | "awaiting_transfer" | "sent" | "done" | "disputed";
  channel: "promptpay" | "bank" | null;
  account_no: string | null;
  account_name: string | null;
  bank: string | null;
  deadline_at: number | null;
  bank_check?: "ok" | "account" | null;
};

const STATUS: Record<ShopRefund["status"], [string, string]> = translated({
  awaiting_info: ["รอลูกค้าส่งข้อมูลบัญชี", ""],
  awaiting_transfer: ["ต้องโอนคืน", "brand"],
  sent: ["โอนแล้ว · รอลูกค้ายืนยัน", "warn"],
  done: ["คืนเงินแล้ว", "ok"],
  disputed: ["ลูกค้าแจ้งยังไม่ได้รับ · แอดมินตรวจ", "bad"],
});

function left(deadline: number | null) {
  if (!deadline) return "";
  const s = deadline - Date.now() / 1000;
  if (s <= 0) return t("เลยกำหนดแล้ว");
  return t("เหลือ {0} ชม. {1} นาที", { 0: Math.floor(s / 3600), 1: Math.floor((s % 3600) / 60) });
}

export default function RefundsPage() {
  const [list, setList] = useState<ShopRefund[] | null>(() => last<{ refunds: ShopRefund[] }>("/shop/refunds")?.refunds ?? null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const target = useRef<string | null>(null);

  const load = useCallback(async () => {
    try {
      setList((await fetchRecent<{ refunds: ShopRefund[] }>("/shop/refunds")).refunds);
    } catch (e: any) {
      setError(e.message);
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);
  useOnShopLive(load);

  async function upload(file: File) {
    const id = target.current;
    if (!id) return;
    setBusy(id);
    setError(null);
    try {
      const form = new FormData();
      const qr = await readSlipQr(file);
      form.append("file", await compressSlip(file));
      if (qr) form.append("qr", qr);
      const res = await fetch(`/api/shop/refunds/${id}/slip`, { method: "POST", body: form, credentials: "same-origin" });
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(body.error ?? t("แนบสลิปไม่สำเร็จ"));
      await load();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(null);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  const active = (list ?? []).filter((r) => r.status === "awaiting_transfer");
  const rest = (list ?? []).filter((r) => r.status !== "awaiting_transfer");

  return (
    <div className="stack shop-refund" style={{ gap: 16 }}>
      <h1 style={{ fontSize: 26 }}>{t("คืนเงินลูกค้า")}</h1>
      <ErrorBox message={error} />
      <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
      {!list && <Loading />}
      {active.map((r) => (
        <section key={r.id} className="card stack shop-refund-now">
          <div className="row between wrap">
            <strong style={{ fontSize: 17 }}>
              #{r.code} {t("· ต้องโอนคืน")} {baht(r.amount)}
            </strong>
            <span className="shop-deadline">{left(r.deadline_at)}</span>
          </div>
          <span className="small">
            {t("เหตุผล:")} {r.reason}
          </span>
          <div className="grid shop-refund-acct">
            <div>
              <div className="small muted">{t("ช่องทาง")}</div>
              <div className="v">{r.channel === "bank" ? t("บัญชี {0}", { 0: r.bank }) : t("พร้อมเพย์")}</div>
            </div>
            <div>
              <div className="small muted">{r.channel === "bank" ? t("เลขบัญชี") : t("เบอร์/เลขพร้อมเพย์")}</div>
              <div className="v">{r.account_no}</div>
            </div>
            <div>
              <div className="small muted">{t("ชื่อบัญชี")}</div>
              <div className="v">{r.account_name}</div>
            </div>
          </div>
          <span className="small muted">{t("ข้อมูลนี้จะถูกลบเมื่อลูกค้ายืนยันว่าได้รับเงินแล้ว")}</span>
          <div className="row wrap">
            <button
              className="btn primary"
              disabled={busy === r.id}
              onClick={() => {
                target.current = r.id;
                fileRef.current?.click();
              }}
            >
              {busy === r.id ? t("กำลังส่ง…") : t("แนบสลิปโอนคืน")}
            </button>
            <button className="btn" onClick={() => navigator.clipboard?.writeText(r.account_no ?? "")}>
              {r.channel === "bank" ? t("คัดลอกเลขบัญชี") : t("คัดลอกเบอร์พร้อมเพย์")}
            </button>
          </div>
        </section>
      ))}
      {list && active.length === 0 && <div className="card soft">{t("ไม่มีรายการที่ต้องโอนคืนตอนนี้")}</div>}
      {rest.length > 0 && (
        <section className="stack">
          {rest
            .filter((r) => r.status === "disputed")
            .map((r) => (
              <div key={r.id} className="stack" style={{ gap: 4 }}>
                <strong className="small">#{r.code}</strong>
                <DisputeConsent orderId={r.order_id} />
              </div>
            ))}
          <h2 className="shop-h2">{t("รายการอื่น")}</h2>
          <div className="shop-table">
            <table className="tbl" style={{ minWidth: 520 }}>
              <thead>
                <tr>
                  <th>{t("ออเดอร์")}</th>
                  <th>{t("ยอด")}</th>
                  <th>{t("เหตุผล")}</th>
                  <th>{t("สถานะ")}</th>
                </tr>
              </thead>
              <tbody>
                {rest.map((r) => (
                  <tr key={r.id}>
                    <td>#{r.code}</td>
                    <td>{baht(r.amount)}</td>
                    <td className="muted">{r.reason}</td>
                    <td>
                      <span className={`shop-st ${STATUS[r.status][1] || "gray"}`}>{STATUS[r.status][0]}</span>
                      {r.bank_check && r.status !== "done" && (
                        <div className="small" style={{ color: r.bank_check === "ok" ? "var(--ok)" : "var(--bad)" }}>
                          {r.bank_check === "ok" ? t("ธนาคารยืนยันแล้ว") : t("ปลายทางไม่ตรงกับบัญชีลูกค้า")}
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
