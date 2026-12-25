/** ใบเสร็จออเดอร์: ดูในแอป · บันทึกเป็นรูป (วาดลง canvas ในเครื่อง) · แชร์ */
import { useEffect, useRef, useState } from "react";
import { api, baht, METHOD_TH, STATUS_TH } from "@/lib/api.ts";
import { ErrorBox, Loading } from "@/components/ui.tsx";
import { PageHead } from "@/features/customer/components/kit.tsx";
import { toast } from "@/lib/motion.tsx";
import { locale, t } from "@/lib/i18n.ts";
import { useNeedLogin } from "@/lib/need-login.ts";

type Data = {
  order: {
    id: string;
    code: string;
    method: string;
    status: string;
    subtotal: number;
    delivery_fee: number;
    discount: number;
    promo_discount?: number;
    total: number;
    pay_method: "promptpay" | "payshop";
    created_at: number;
    paid_at: number | null;
    queue_no?: number | null;
  };
  items: { id: string; name: string; price: number; qty: number; options_text?: string | null }[];
  shop: { name: string; phone: string | null };
  refund: { status: string; amount: number } | null;
};

const when = (s: number) =>
  new Date(s * 1000).toLocaleString(locale(), { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

/** ใบเสร็จออกได้เมื่อจ่ายแล้ว (ร้านยืนยันเงินเข้า) */
export const hasReceipt = (o: { paid_at: number | null; status: string }) => o.paid_at != null && !["pending_payment", "awaiting_slip"].includes(o.status);

export default function ReceiptPage({ orderId }: { orderId: string }) {
  useNeedLogin(`/o/${orderId}/receipt`);
  const [d, setD] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    api<Data>(`/orders/${orderId}`)
      .then(setD)
      .catch((e) => setError(e.message));
  }, [orderId]);

  if (error) return <ErrorBox message={error} />;
  if (!d) return <Loading />;
  const o = d.order;
  const shop = d.shop;
  if (!hasReceipt(o))
    return (
      <div className="phone">
        <PageHead href={`/o/${o.id}`} title={t("ใบเสร็จ")} sub={`#${o.code}`} />
        <div className="phone-body">
          <div className="empty">{t("ใบเสร็จออกได้หลังร้านยืนยันเงินเข้า")}</div>
        </div>
      </div>
    );

  const lines: [string, string][] = [
    ...d.items.map((i) => [`${i.name}${i.options_text ? ` (${i.options_text})` : ""} ×${i.qty}`, baht(i.price * i.qty)] as [string, string]),
    ...(o.delivery_fee ? [[t("ค่าส่ง"), baht(o.delivery_fee)] as [string, string]] : []),
    ...(o.discount ? [[t("ส่วนลดโค้ด"), `−${baht(o.discount)}`] as [string, string]] : []),
    ...(o.promo_discount ? [[t("ส่วนลดโปรโมชัน"), `−${baht(o.promo_discount)}`] as [string, string]] : []),
  ];
  const meta = [
    `${o.pay_method === "payshop" ? t("จ่ายผ่านเป๋าตัง") : t("จ่ายด้วยพร้อมเพย์")} · ${t("ร้านยืนยันเงินเข้า {0}", { 0: when(o.paid_at!) })}`,
    `${METHOD_TH[o.method] ?? o.method}${o.queue_no != null ? ` · ${t("คิว {0}", { 0: String(o.queue_no).padStart(2, "0") })}` : ""} · ${STATUS_TH[o.status] ?? o.status}`,
    ...(d.refund ? [t("คืนเงิน {0} · {1}", { 0: baht(d.refund.amount), 1: d.refund.status === "done" ? t("คืนแล้ว") : t("กำลังดำเนินการ") })] : []),
  ];

  /** วาดใบเสร็จลง canvas (ไม่ส่งข้อมูลออกนอกเครื่อง) แล้วคืนเป็นไฟล์ PNG */
  async function draw(): Promise<File | null> {
    const c = canvas.current;
    if (!c) return null;
    const W = 360;
    const pad = 20;
    const scale = 2;
    const font = (px: number, bold = false) => `${bold ? 600 : 400} ${px}px "Noto Sans Thai", "Sukhumvit Set", system-ui, sans-serif`;
    const rows = 7 + lines.length + meta.length;
    const H = pad * 2 + rows * 26 + 40;
    c.width = W * scale;
    c.height = H * scale;
    const g = c.getContext("2d");
    if (!g) return null;
    g.scale(scale, scale);
    g.fillStyle = "#ffffff";
    g.fillRect(0, 0, W, H);
    g.fillStyle = "#111827";
    let y = pad + 20;
    const center = (s: string, px: number, bold = false) => {
      g.font = font(px, bold);
      g.textAlign = "center";
      g.fillText(s, W / 2, y);
      y += px + 10;
    };
    const both = (a: string, b: string, px = 14, bold = false) => {
      g.font = font(px, bold);
      g.textAlign = "left";
      const max = W - pad * 2 - g.measureText(b).width - 12;
      let s = a;
      while (s.length > 1 && g.measureText(s).width > max) s = s.slice(0, -2) + "…";
      g.fillText(s, pad, y);
      g.textAlign = "right";
      g.fillText(b, W - pad, y);
      y += px + 12;
    };
    const rule = () => {
      g.strokeStyle = "#d1d5db";
      g.setLineDash([5, 4]);
      g.beginPath();
      g.moveTo(pad, y - 8);
      g.lineTo(W - pad, y - 8);
      g.stroke();
      y += 6;
    };
    center(shop.name, 18, true);
    center(`${t("ใบเสร็จ")} #${o.code}${shop.phone ? ` · ${shop.phone}` : ""}`, 12);
    rule();
    for (const [a, b] of lines) both(a, b);
    rule();
    both(t("รวม"), baht(o.total), 16, true);
    g.fillStyle = "#6b7280";
    for (const m of meta) {
      g.font = font(11);
      g.textAlign = "left";
      g.fillText(m, pad, y);
      y += 20;
    }
    g.fillText(t("ไม่ใช่ใบกำกับภาษี · ออกโดยแอปกินแถวนี้จากข้อมูลออเดอร์"), pad, y + 4);
    const blob = await new Promise<Blob | null>((r) => c.toBlob(r, "image/png"));
    return blob ? new File([blob], `receipt-${o.code}.png`, { type: "image/png" }) : null;
  }

  async function save() {
    const f = await draw();
    if (!f) return toast(t("สร้างรูปไม่สำเร็จ"));
    const a = document.createElement("a");
    a.href = URL.createObjectURL(f);
    a.download = f.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
  async function share() {
    const f = await draw();
    if (!f) return toast(t("สร้างรูปไม่สำเร็จ"));
    if (navigator.canShare?.({ files: [f] })) {
      try {
        await navigator.share({ files: [f], title: t("ใบเสร็จ #{0}", { 0: o.code }) });
      } catch {
        // ผู้ใช้ปิดหน้าแชร์
      }
    } else save();
  }

  return (
    <div className="phone receipt-page">
      <PageHead href={`/o/${o.id}`} title={t("ใบเสร็จ")} sub={`#${o.code}`} />
      <div className="phone-body" style={{ gap: 12 }}>
        <section className="receipt">
          <div className="receipt-head">
            <strong>{d.shop.name}</strong>
            {d.shop.phone && <span className="small muted">{d.shop.phone}</span>}
          </div>
          <hr />
          {lines.map(([a, b], i) => (
            <div key={i} className="row between">
              <span>{a}</span>
              <span>{b}</span>
            </div>
          ))}
          <hr />
          <div className="row between" style={{ fontWeight: 600, fontSize: 17 }}>
            <span>{t("รวม")}</span>
            <span>{baht(o.total)}</span>
          </div>
          {meta.map((m) => (
            <span key={m} className="small muted">
              {m}
            </span>
          ))}
          <span className="small muted">{t("สั่ง {0}", { 0: when(o.created_at) })}</span>
        </section>
        <div className="grid" style={{ gridTemplateColumns: "1fr 1fr", gap: 8 }}>
          <button className="btn primary" onClick={save}>
            {t("บันทึกเป็นรูป")}
          </button>
          <button className="btn" onClick={share}>
            {t("แชร์")}
          </button>
        </div>
        <p className="small muted" style={{ margin: 0 }}>
          {t("ใบเสร็จนี้ไม่ใช่ใบกำกับภาษี · ออกโดยแอปจากข้อมูลออเดอร์")}
        </p>
        <canvas ref={canvas} hidden aria-hidden="true" />
      </div>
    </div>
  );
}
