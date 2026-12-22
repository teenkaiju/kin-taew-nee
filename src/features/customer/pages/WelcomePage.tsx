/** หน้าต้อนรับครั้งแรก (ยังไม่ล็อกอิน และยังไม่เคยเห็นหน้านี้) */
import { lazy, Suspense } from "react";
import { navigate } from "@/app/router.tsx";
import { useWide } from "@/lib/use-wide.ts";
import { getLang, setLang, t } from "@/lib/i18n.ts";

const LoginPage = lazy(() => import("./LoginPage.tsx"));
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
  const wide = useWide();
  const lang = getLang();
  // มือถือ: หน้าเดียวกับหน้าเข้าสู่ระบบ (M-Login)
  if (!wide)
    return (
      <Suspense fallback={<div className="phone cust-login" />}>
        <LoginPage
          onBrowse={() => {
            markSeen();
            onDone();
          }}
        />
      </Suspense>
    );
  return (
    <div className="phone welcome-page">
      <div className="welcome-lang">
        <div className="lang-seg" role="group" aria-label={t("ภาษา")}>
          <button aria-pressed={lang === "th"} onClick={() => setLang("th")}>
            ไทย
          </button>
          <button aria-pressed={lang === "en"} onClick={() => setLang("en")}>
            EN
          </button>
        </div>
      </div>
      <div className="phone-body" style={{ gap: 16, paddingTop: 4 }}>
        <div className="stack" style={{ gap: 6, marginTop: 8 }}>
          <h1 className="welcome-brand">{t("กินแถวนี้")}</h1>
          <p className="welcome-sub">
            {t("สั่งอาหารจากร้านหลัง มจพ")}
            <br />
            {t("ไม่ต้องไปต่อคิว")}
          </p>
        </div>
        <div className="welcome-photo" aria-hidden="true">
          <img src="/demo-photos/chicken-rice-wide.jpg" alt="" />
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
          className="btn primary block lg"
          onClick={() => {
            markSeen();
            navigate("/login?next=/");
          }}
        >
          {t("เริ่มสั่งอาหาร")}
        </button>
        <button
          className="btn block lg text-brand"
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
