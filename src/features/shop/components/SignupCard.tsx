/** การ์ดบอกของที่ร้านใหม่ได้: เปลี่ยนตามที่แอดมินตั้งในโค้ด (ฟรีกี่เดือน / กี่ Token / ข้อความ) · ใช้ทั้งหน้าสมัครและตัวอย่างในแอดมิน */
import { locale, t } from "@/lib/i18n.ts";

export type Gift = { kind: "free" | "invite"; code?: string; months?: number; tokens?: number; title?: string };

const n = (v: number) => v.toLocaleString(locale());
/** สรุปบรรทัดเดียว: "ฟรี 6 เดือน + 200 Token" */
export function giftText(g: Gift): string {
  if (g.kind === "invite") return t("ร้านเพื่อนชวนมา");
  return [g.months ? t("ฟรี {0} เดือน", { 0: g.months }) : "", g.tokens ? t("{0} Token", { 0: n(g.tokens) }) : ""].filter(Boolean).join(" + ");
}

/** base = เดือนฟรีที่ร้านใหม่ทุกร้านได้ (null = ยังไม่รู้) */
export function SignupCard({ base, gift }: { base: number | null; gift: Gift | null }) {
  const free = gift?.kind === "free" ? gift : null;
  const months = free?.months ?? 0;
  const tokens = free?.tokens ?? 0;
  const showMonths = free ? months > 0 : !!base;
  const over = free ? free.title || t("โค้ด {0} ให้คุณ", { 0: free.code ?? "" }) : base ? t("ร้านใหม่ทุกร้านใช้ฟรี") : t("ค่าสมัครเปิดร้าน");
  const under = [
    free && months > 0 && base && months > base ? t("แทนช่วงฟรีปกติ {0} เดือน", { 0: base }) : "",
    free && months > 0 && base && months <= base ? t("ร้านใหม่ทุกร้านได้ฟรี {0} เดือนอยู่แล้ว", { 0: base }) : "",
    free && !months && base ? t("และใช้ฟรี {0} เดือนเหมือนทุกร้าน", { 0: base }) : "",
    tokens > 0 ? t("Token ใช้ลงโฆษณาในแอป") : "",
    gift?.kind === "invite" ? t("ร้านเพื่อนที่ชวนจะได้ Token เมื่อร้านคุณขายได้ตามเงื่อนไข") : t("เริ่มเมื่อทีมงานอนุมัติร้าน"),
  ].filter(Boolean);
  return (
    <div className={`gift ${gift ? "on" : ""}`} role="status">
      <div className="gift-top">
        <span>{over}</span>
        <div className="gift-big">
          {showMonths && (
            <span>
              <strong>{free ? months : base}</strong>
              {free && tokens > 0 ? t("เดือนฟรี") : t("เดือน")}
            </span>
          )}
          {tokens > 0 && (
            <span>
              <strong>{n(tokens)}</strong>Token
            </span>
          )}
          {!showMonths && !tokens && (
            <span>
              <strong>{t("ฟรี")}</strong>
            </span>
          )}
        </div>
      </div>
      <p>{under.join(" · ")}</p>
    </div>
  );
}
