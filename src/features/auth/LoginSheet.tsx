/** แผ่นเข้าสู่ระบบก่อนสั่ง: ตะกร้ายังอยู่ เข้าแล้วกลับมาที่ตะกร้าทันที */
import { useEffect, useRef, useState } from "react";
import { reducedMotion } from "@/lib/motion.tsx";
import { DemoCard, DevLoginForm, ProviderButtons, useAuthConfig } from "@/features/auth/LoginOptions.tsx";
import { t } from "@/lib/i18n.ts";

export function LoginSheet({ count, next, onClose }: { count: number; next: string; onClose: () => void }) {
  const cfg = useAuthConfig();
  const laterRef = useRef<HTMLButtonElement>(null);
  const [leaving, setLeaving] = useState(false);
  const close = () => {
    if (leaving) return;
    setLeaving(true);
    setTimeout(onClose, reducedMotion() ? 120 : 200);
  };
  useEffect(() => {
    laterRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const providers = !!cfg && (cfg.google || !!cfg.line);
  return (
    <>
      <div className={`sheet-backdrop${leaving ? " leaving" : ""}`} onClick={close} aria-hidden="true" />
      <div className={`sheet login-sheet${leaving ? " leaving" : ""}`} role="dialog" aria-modal="true" aria-labelledby="login-sheet-title">
        <div className="sheet-body stack" style={{ padding: 20, gap: 12 }}>
          <div className="stack" style={{ gap: 4 }}>
            <h2 id="login-sheet-title" style={{ margin: 0 }}>
              {t("เข้าสู่ระบบเพื่อสั่ง")}
            </h2>
            <span className="muted">{t("ตะกร้า {0} รายการของคุณยังอยู่ เข้าสู่ระบบแล้วกลับมาที่ตะกร้าทันที", { 0: count })}</span>
          </div>
          {cfg && <ProviderButtons cfg={cfg} next={next} />}
          {cfg?.demo && !providers && <DemoCard primary next={next} />}
          {cfg && !providers && <DevLoginForm cfg={cfg} />}
          <button ref={laterRef} className="btn link block" onClick={close}>
            {t("ไว้ทีหลัง")}
          </button>
        </div>
      </div>
    </>
  );
}
