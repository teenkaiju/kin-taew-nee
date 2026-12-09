import type { ReactNode } from "react";
import { Link } from "@/app/router.tsx";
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

export function PinIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--brand)" strokeWidth="2" aria-hidden="true">
      <path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z" />
      <circle cx="12" cy="10" r="2.5" />
    </svg>
  );
}
