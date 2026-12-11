/** หน้าต้อนรับครั้งแรก (ยังไม่ล็อกอิน และยังไม่เคยเห็นหน้านี้) */
import { navigate } from "@/app/router.tsx";
import { getLang, setLang, t } from "@/lib/i18n.ts";

const SEEN = "ktn.welcome";

/** เคยเห็นหน้าต้อนรับแล้วหรือยัง */
export function welcomeSeen(): boolean {
  try {
    return localStorage.getItem(SEEN) === "1";
  } catch {
    return true;
  }
}

function markSeen() {
  try {
    localStorage.setItem(SEEN, "1");
  } catch {}
}

const POINTS: [icon: string, title: string, body: string][] = [
  ["M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z", "ร้านใกล้คุณ เรียงตามระยะ", "รับที่ร้าน · ร้านส่ง · กินที่ร้าน แล้วแต่ร้านเปิด"],
  ["M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2M18 14h2v2M14 18h2v2M18 18h2v2", "จ่ายพร้อมเพย์ตรงถึงร้าน", "สแกน QR แล้วแนบสลิปในแอป"],
  ["M6 8a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8M10 20a2 2 0 0 0 4 0", "แจ้งเตือนเมื่ออาหารเสร็จ", "แชทกับร้านได้ถ้ามีคำถาม"],
];

export default function WelcomePage({ onDone }: { onDone: () => void }) {
  const lang = getLang();
  return (
    <div className="phone">
      <div className="phone-body" style={{ gap: 16 }}>
        <div className="row between">
          <span className="brand-title">{t("กินแถวนี้")}</span>
          <div className="seg-tabs" role="group" aria-label={t("ภาษา")}>
            <button className={lang === "th" ? "on" : ""} aria-pressed={lang === "th"} onClick={() => setLang("th")}>
              ไทย
            </button>
            <button className={lang === "en" ? "on" : ""} aria-pressed={lang === "en"} onClick={() => setLang("en")}>
              EN
            </button>
          </div>
        </div>
        <div className="welcome-hero" aria-hidden="true">
          <img src="/icons/logo-256.png" alt="" width={96} height={96} />
        </div>
        <div className="stack" style={{ gap: 4 }}>
          <h1 style={{ margin: 0 }}>{t("สั่งอาหารจากร้านหลัง มจพ")}</h1>
          <p className="muted" style={{ margin: 0 }}>
            {t("ไม่ต้องไปต่อคิว")}
          </p>
        </div>
        <div className="stack" style={{ gap: 14 }}>
          {POINTS.map(([d, title, body]) => (
            <div key={title} className="welcome-point">
              <span className="note-icon" aria-hidden="true">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round">
                  <path d={d} />
                </svg>
              </span>
              <span className="stack" style={{ gap: 0 }}>
                <strong>{t(title)}</strong>
                <span className="small muted">{t(body)}</span>
              </span>
            </div>
          ))}
        </div>
      </div>
      <div className="bottom-bar">
        <button
          className="btn primary block"
          onClick={() => {
            markSeen();
            navigate("/login?next=/");
          }}
        >
          {t("เริ่มสั่งอาหาร")}
        </button>
        <button
          className="btn block"
          onClick={() => {
            markSeen();
            onDone();
          }}
        >
          {t("ดูร้านก่อน")}
        </button>
      </div>
    </div>
  );
}
