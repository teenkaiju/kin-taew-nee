import { useEffect, useRef, type ReactNode } from "react";
import { Link } from "@/app/router.tsx";
import { OFFLINE } from "@/lib/api.ts";
import { t } from "@/lib/i18n.ts";

export function BackBar({ href, title, right }: { href: string; title: ReactNode; right?: ReactNode }) {
  return (
    <div className="topbar">
      <Link href={href} className="icon-btn" aria-label={t("กลับ")}>
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <path d="M15 5l-7 7 7 7" />
        </svg>
      </Link>
      <h1>{title}</h1>
      <span className="spacer" />
      {right}
    </div>
  );
}

export function Loading() {
  return <div className="empty">{t("กำลังโหลด…")}</div>;
}

/** ข้อความ error (ข้อความจากเซิร์ฟเวอร์เป็นภาษาไทย แปลผ่านพจนานุกรมได้) */
export function ErrorBox({ message }: { message: string | null }) {
  return message ? (
    <div className="error" role="alert">
      {t(message)}
    </div>
  ) : null;
}

/** โหลดหน้าไม่สำเร็จ: บอกสาเหตุ แล้วมีทางไปต่อเสมอ · onRetry = ลองใหม่ (เน็ตกลับมาแล้วลองให้เอง) · home = ทางออก */
export function LoadError({ message, onRetry, home }: { message: string; onRetry?: () => void; home?: { href: string; label: string } }) {
  const retry = useRef(onRetry);
  retry.current = onRetry;
  useEffect(() => {
    const back = () => retry.current?.();
    window.addEventListener("online", back);
    return () => window.removeEventListener("online", back);
  }, []);
  const offline = message === OFFLINE;
  return (
    <div className="load-error" role="alert">
      <svg
        width="40"
        height="40"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path
          d={
            offline
              ? "M3 3l18 18M8.5 16.5a5 5 0 0 1 7 0M5 13a10 10 0 0 1 5.2-2.8M2 9.5a15 15 0 0 1 4.6-3M10.7 5.1A15 15 0 0 1 22 9.5M12 20h.01"
              : "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 8v5M12 16.5h.01"
          }
        />
      </svg>
      <strong>{offline ? t("ต่อเน็ตไม่ได้") : t(message)}</strong>
      {offline && <span>{onRetry ? t("เช็กเน็ตแล้วลองใหม่ พอเน็ตกลับมาจะโหลดให้เอง") : t("เช็กเน็ตแล้วลองใหม่")}</span>}
      {onRetry && (
        <button type="button" className="btn primary" onClick={onRetry}>
          {t("ลองใหม่")}
        </button>
      )}
      {home && (
        <Link href={home.href} className="btn">
          {home.label}
        </Link>
      )}
    </div>
  );
}

export function PinIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--brand)" strokeWidth="2" aria-hidden="true">
      <path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z" />
      <circle cx="12" cy="10" r="2.5" />
    </svg>
  );
}
