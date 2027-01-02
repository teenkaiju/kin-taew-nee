import { useState } from "react";

/** โลโก้ธนาคาร · ไม่มีหรือโหลดไม่ได้ = ไอคอนธนาคารกลาง ๆ (มีชื่อกำกับข้าง ๆ เสมอ) */
export function BankLogo({ src, size = 40 }: { src: string | null | undefined; size?: number }) {
  const [bad, setBad] = useState<string | null>(null);
  if (src && bad !== src) return <img className="bank-logo" src={src} alt="" width={size} height={size} onError={() => setBad(src)} />;
  return (
    <span className="bank-logo none" style={{ width: size, height: size }} aria-hidden="true">
      <svg
        width={size * 0.56}
        height={size * 0.56}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M4 9.5 12 5l8 4.5M5.5 9.5h13M7 12.5V17M12 12.5V17M17 12.5V17M4.5 19.5h15" />
      </svg>
    </span>
  );
}
