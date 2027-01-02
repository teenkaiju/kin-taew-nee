/**
 * ช่องทางโอนให้ร้าน (เจ้าของสั่ง 2 ม.ค. 2570 · #313) · ใช้กับ QR ออเดอร์ เก็บเงินเพิ่ม และโอนส่วนที่ขาด (ไม่ใช่ QR ถุงเงิน)
 * กรอบ QR ตามมาตรฐานพร้อมเพย์: แถบน้ำเงิน Thai QR Payment โลโก้พร้อมเพย์ ชื่อบัญชี ยอด · ไอคอนกลาง QR 16% ขอบขาว (QR ระดับกู้คืน M)
 * ร้านเปิดหลายแบบ = เลือกจากแถบด้านบน · คู่กับ iOS Views/PayTo.swift
 */
import { useEffect, useState } from "react";
import type { PayWay } from "@shared/banks.ts";
import { BankLogo } from "@/components/BankLogo.tsx";
import { useBanks } from "@/lib/banks.ts";
import { api, baht } from "@/lib/api.ts";
import { t } from "@/lib/i18n.ts";
import { toast } from "@/lib/motion.tsx";
import { framePng, isIos, saveImageFile } from "@/lib/save-image.ts";
import { CopyIcon, useCopied } from "@/lib/transitions.tsx";

export type PayToInfo = {
  ways: PayWay[];
  /** ชื่อบัญชีที่ QR โอนเข้า */
  qr_name?: string;
  promptpay: { no: string; show: string; name: string } | null;
  bank: { code: string; bank: string; logo_url: string | null; no: string; show: string; name: string } | null;
};
const ONLY_QR: PayToInfo = { ways: ["qr"], promptpay: null, bank: null };
const WAY: Record<PayWay, string> = { qr: "QR", number: "พร้อมเพย์", bank: "เลขบัญชี" };
const two = (satang: number) => (satang / 100).toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + "฿";

export function QrFrame({
  src,
  amount,
  name,
  hint,
  small = false,
}: {
  src: string;
  amount: number;
  name?: string | null;
  hint?: string | null;
  small?: boolean;
}) {
  const { marks } = useBanks();
  const [n, setN] = useState(0);
  const [bad, setBad] = useState(false);
  return (
    <div className={`qr-frame${small ? " small" : ""}`}>
      <div className="top">{marks.thaiqr ? <img src={marks.thaiqr} alt="Thai QR Payment" /> : <strong>THAI QR PAYMENT</strong>}</div>
      {marks.promptpay ? <img className="pp" src={marks.promptpay} alt={t("พร้อมเพย์")} /> : <strong className="pp">{t("พร้อมเพย์")} PromptPay</strong>}
      {bad ? (
        <div className="fail" role="alert">
          {t("โหลด QR ไม่ได้")}
          <button type="button" className="btn" onClick={() => (setBad(false), setN(n + 1))}>
            {t("ลองใหม่")}
          </button>
        </div>
      ) : (
        <div className="code">
          <img src={n ? `${src}${src.includes("?") ? "&" : "?"}r=${n}` : src} alt={t("QR พร้อมเพย์ ยอด {0}", { 0: baht(amount) })} onError={() => setBad(true)} />
          {marks.qricon && <img className="mid" src={marks.qricon} alt="" />}
        </div>
      )}
      {name && (
        <>
          <span className="lab">{t("ชื่อบัญชี")}</span>
          <strong className="who">{name}</strong>
        </>
      )}
      {hint && <span className="lab">{t("พร้อมเพย์ลงท้าย {0}", { 0: hint.slice(-4) })}</span>}
      <strong className="sum" aria-label={t("ยอดชำระ {0}", { 0: baht(amount) })}>
        {two(amount)}
      </strong>
    </div>
  );
}

/** คัดลอก: เลขหรือยอด */
function Copy({ text, label, id }: { text: string; label: string; id: string }) {
  const { copied, mark } = useCopied();
  return (
    <button
      type="button"
      onClick={() =>
        navigator.clipboard?.writeText(text).then(
          () => mark(id),
          () => {}
        )
      }
    >
      <CopyIcon copied={copied(id)} size={20} />
      {label}
      <span className="sr-only" role="status">
        {copied(id) ? t("คัดลอกแล้ว") : ""}
      </span>
    </button>
  );
}

function SaveQr(p: { src: string; name?: string | null; amount: number; shopName?: string; code?: string; file: string }) {
  const { marks } = useBanks();
  const [png, setPng] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const make = () =>
    framePng({
      qr: p.src,
      account: p.name ?? "",
      amount: two(p.amount),
      foot: [p.shopName, p.code && `#${p.code}`].filter(Boolean).join(" · "),
      marks,
      file: p.file,
    });
  // เตรียมรูปไว้ก่อนกด: iPhone เปิดแผ่นแชร์ได้ทันทีหลังกดเท่านั้น
  useEffect(() => {
    let live = true;
    setPng(null);
    make().then(
      (f) => live && setPng(f),
      () => {}
    );
    return () => {
      live = false;
    };
  }, [p.src, p.name, p.amount, marks]);
  async function save() {
    setBusy(true);
    try {
      if ((await saveImageFile(png ?? (await make()))) === "downloaded") toast(t("บันทึกรูป QR แล้ว เปิดแอปธนาคารแล้วสแกนจากรูปได้เลย"));
    } catch {
      toast(t("บันทึกรูป QR ไม่สำเร็จ แคปหน้าจอแทนได้"));
    } finally {
      setBusy(false);
    }
  }
  return (
    <button type="button" disabled={busy} onClick={save}>
      <svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M12 4v11M7.5 11 12 15.5 16.5 11M5 20h14" />
      </svg>
      {t("บันทึก QR")}
    </button>
  );
}

/** qr = ที่อยู่รูป QR · null = QR หมดอายุ (แสดง children แทน) */
export function PayTo({
  to = ONLY_QR,
  qr,
  amount,
  name,
  hint,
  shopName,
  code,
  file,
  small,
  onWay,
  children,
}: {
  to?: PayToInfo | null;
  qr: string | null;
  amount: number;
  name?: string | null;
  hint?: string | null;
  shopName?: string;
  code?: string;
  file: string;
  small?: boolean;
  onWay?: (w: PayWay) => void;
  children?: React.ReactNode;
}) {
  const { ways, promptpay, bank } = to ?? ONLY_QR;
  const [pick, setPick] = useState<PayWay>(ways[0]);
  const way = ways.includes(pick) ? pick : ways[0];
  useEffect(() => onWay?.(way), [way]);
  const raw = String(amount / 100);
  const account = way === "number" ? promptpay : way === "bank" ? bank : null;
  return (
    <div className="pay-to">
      {ways.length > 1 && (
        <div className="pick" role="tablist" aria-label={t("เลือกวิธีโอน")}>
          {ways.map((w) => (
            <button key={w} type="button" role="tab" aria-selected={w === way} onClick={() => setPick(w)}>
              {t(WAY[w])}
            </button>
          ))}
        </div>
      )}
      <div className="card-in">
        {way === "qr" ? (
          qr ? (
            <QrFrame src={qr} amount={amount} name={name} hint={hint} small={small} />
          ) : (
            children
          )
        ) : (
          account && (
            <div className="acct">
              <span className="lab">{t("ยอดที่ต้องโอน")}</span>
              <strong className="sum">{baht(amount)}</strong>
              <div className="box">
                {way === "bank" && bank && (
                  <span className="bank">
                    <BankLogo src={bank.logo_url} />
                    <strong>{bank.bank}</strong>
                  </span>
                )}
                <span className="lab">{way === "bank" ? t("เลขบัญชี") : t("เลขพร้อมเพย์")}</span>
                <strong className="no">{account.show}</strong>
                <span className="lab">{t("ชื่อบัญชี")}</span>
                <strong>{account.name}</strong>
              </div>
            </div>
          )
        )}
        {(way !== "qr" || qr) && (
          <div className="tools">
            {way === "qr" && qr ? (
              <SaveQr src={qr} name={name} amount={amount} shopName={shopName} code={code} file={file} />
            ) : (
              account && <Copy id="no" text={account.no} label={t("คัดลอกเลข")} />
            )}
            <Copy id="sum" text={raw} label={t("คัดลอกยอด")} />
          </div>
        )}
        {way === "qr" && qr && isIos() && <small className="lab">{t("กดแล้วเลือก “บันทึกรูปภาพ” รูปจะอยู่ในอัลบั้ม")}</small>}
      </div>
    </div>
  );
}

/** ช่องทางโอนของออเดอร์ที่ยังมียอดต้องจ่าย (ห้องแชทไม่มีข้อมูลนี้ติดมา) · โหลดไม่ได้ = QR อย่างเดียว */
export function useOrderPayTo(orderId: string): PayToInfo | null {
  const [to, setTo] = useState<PayToInfo | null>(null);
  useEffect(() => {
    let alive = true;
    api<{ pay_to: PayToInfo | null }>(`/orders/${orderId}/pay-to`).then(
      (r) => alive && setTo(r.pay_to),
      () => {}
    );
    return () => {
      alive = false;
    };
  }, [orderId]);
  return to;
}
