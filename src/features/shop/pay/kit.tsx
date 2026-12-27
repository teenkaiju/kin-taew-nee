/**
 * เว็บจ่ายเงินของร้าน (แคนวาส "เว็บเติม Token" และ "ระบบเก็บบิล"): แถบสีบอกยอด + เนื้อหา
 * มือถือซ้อนกัน · จอกว้าง 900 ขึ้นไปแถบสีอยู่ซ้าย · สไตล์ src/styles/pay.css
 */
import { useRef, useState, type ReactNode } from "react";
import { Link } from "@/app/router.tsx";
import { toast } from "@/lib/motion.tsx";
import { isIos, saveImageFile, useSavableImage } from "@/lib/save-image.ts";
import { locale, t } from "@/lib/i18n.ts";

export const PAY = "/shop/pay";
export const PAY_BILLS = "/shop/pay/bills";

const TZ = "Asia/Bangkok";
export const n = (v: number) => v.toLocaleString(locale());
export const dayText = (sec: number) => new Date(sec * 1000).toLocaleDateString(locale(), { day: "numeric", month: "short", timeZone: TZ });
export const dateText = (sec: number) => new Date(sec * 1000).toLocaleDateString(locale(), { day: "numeric", month: "short", year: "numeric", timeZone: TZ });
export const timeText = (sec: number) => new Date(sec * 1000).toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit", timeZone: TZ });
/** วันสุดท้ายที่จ่ายได้ (due_at = เที่ยงคืนหลังวันนั้น) */
export const payBy = (dueAt: number) => dayText(dueAt - 1);
export const monthText = (m: string) => new Date(`${m}-15T00:00:00`).toLocaleDateString(locale(), { month: "short", year: "numeric" });

const PINTO =
  "M85 177h86a4 4 0 0 1 0 8v9a8 8 0 0 1-8 8H93a8 8 0 0 1-8-8v-9a4 4 0 0 1 0-8zM85 149h86a4 4 0 0 1 0 8v9a8 8 0 0 1-8 8H93a8 8 0 0 1-8-8v-9a4 4 0 0 1 0-8zM85 120h86a4 4 0 0 1 0 8v9a8 8 0 0 1-8 8H93a8 8 0 0 1-8-8v-9a4 4 0 0 1 0-8z";
export function PayMark({ size = 36 }: { size?: number }) {
  return (
    <svg width={(size * 132) / 158} height={size} viewBox="62 54 132 158" aria-hidden="true">
      <path
        d="M74 200V106a6 6 0 0 1 6-6h96a6 6 0 0 1 6 6v94M110 98V82a18 18 0 0 1 36 0v16"
        fill="none"
        stroke="currentColor"
        strokeWidth="9"
        strokeLinecap="round"
      />
      <path d={PINTO} fill="currentColor" />
    </svg>
  );
}

export type Tone = "brown" | "red" | "green";
export function PayFrame(p: {
  tone?: Tone;
  who: string;
  site: string;
  tab?: "token" | "bills";
  label: string;
  big: ReactNode;
  unit?: string;
  under?: ReactNode;
  /** รายละเอียดเพิ่ม เห็นเฉพาะจอกว้าง */
  facts?: [string, ReactNode][];
  factsTitle?: string;
  children: ReactNode;
}) {
  return (
    <div className={`pay ${p.tone ?? "brown"}`}>
      <header className="pay-side">
        <div className="pay-who">
          <PayMark />
          <span>
            <strong>{p.who}</strong>
            <span>{p.site}</span>
          </span>
          {p.tab && (
            <Link href="/shop" className="pay-exit">
              {t("กลับเว็บร้าน")}
            </Link>
          )}
        </div>
        {p.tab && (
          <nav className="pay-tabs" aria-label={t("เมนูเว็บจ่ายเงิน")}>
            <Link href={PAY} aria-current={p.tab === "token" ? "page" : undefined}>
              {t("เติม Token")}
            </Link>
            <Link href={PAY_BILLS} aria-current={p.tab === "bills" ? "page" : undefined}>
              {t("ค่าบริการ")}
            </Link>
          </nav>
        )}
        <div className="pay-sum">
          <span>{p.label}</span>
          <span className="pay-big">
            <strong>{p.big}</strong>
            {p.unit && <span>{p.unit}</span>}
          </span>
          {p.under && <span>{p.under}</span>}
        </div>
        {!!p.facts?.length && (
          <div className="pay-facts">
            {p.factsTitle && <strong>{p.factsTitle}</strong>}
            <dl>
              {p.facts.map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
          </div>
        )}
      </header>
      <main className="pay-main">{p.children}</main>
    </div>
  );
}

/** QR พร้อมเพย์ + ชื่อผู้รับ + แนบสลิป + บันทึก QR (ใช้ทั้งเติม Token และจ่ายบิล) */
export function QrPay(p: { src: string; amount: number; receiver: string; until?: string; file: string; onSlip: (f: File) => Promise<void> }) {
  const pick = useRef<HTMLInputElement>(null);
  const [sending, setSending] = useState(false);
  const [saving, setSaving] = useState(false);
  const { file, prepare } = useSavableImage(p.src, p.file);
  async function save() {
    setSaving(true);
    try {
      if ((await saveImageFile(file ?? (await prepare()))) === "downloaded") toast(t("บันทึกรูป QR แล้ว เปิดแอปธนาคารแล้วสแกนจากรูปได้เลย"));
    } catch {
      toast(t("บันทึกรูป QR ไม่สำเร็จ แคปหน้าจอแทนได้"));
    } finally {
      setSaving(false);
    }
  }
  async function send(f: File) {
    setSending(true);
    try {
      await p.onSlip(f);
    } finally {
      setSending(false);
      if (pick.current) pick.current.value = "";
    }
  }
  return (
    <>
      <img className="pay-qr" src={p.src} alt={t("QR พร้อมเพย์ {0} บาท", { 0: n(p.amount) })} width={230} height={230} />
      <p className="pay-mid">
        {t("ชื่อผู้รับต้องเป็น")} <strong>{p.receiver || t("บัญชีแพลตฟอร์ม")}</strong>
        {p.until && <span className="pay-soft">{p.until}</span>}
      </p>
      <input ref={pick} type="file" accept="image/*" hidden onChange={(e) => e.target.files?.[0] && send(e.target.files[0])} />
      <button type="button" className="pay-btn" disabled={sending} onClick={() => pick.current?.click()}>
        {sending ? t("กำลังตรวจสลิป…") : t("โอนแล้ว แนบสลิป")}
      </button>
      <button type="button" className="pay-btn line" disabled={saving} onClick={save}>
        {t("บันทึก QR ลงเครื่อง")}
      </button>
      {isIos() && <p className="pay-mid pay-soft">{t("กดแล้วเลือก “บันทึกรูปภาพ” รูปจะอยู่ในอัลบั้ม")}</p>}
    </>
  );
}

export function PayDone({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="pay-done" role="status">
      <svg width="56" height="56" viewBox="0 0 56 56" aria-hidden="true">
        <circle cx="28" cy="28" r="28" fill="#166534" />
        <path d="M16 29l8 8 16-17" fill="none" stroke="#fff" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <h1>{title}</h1>
      {children}
    </div>
  );
}
