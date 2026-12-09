import { useEffect, useState } from "react";
import { disablePush, enablePush, pushState, type PushState } from "@/lib/push.ts";
import { t } from "@/lib/i18n.ts";

/** การ์ดเปิด/ปิดแจ้งเตือน (compact = แสดงเฉพาะตอนยังไม่เปิด) */
export function PushCard({ purpose, compact = false }: { purpose: string; compact?: boolean }) {
  const [state, setState] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    pushState().then(setState);
  }, []);
  if (!state || state === "unsupported" || (compact && (state === "on" || state === "unavailable"))) return null;

  async function toggle() {
    setBusy(true);
    try {
      setState(state === "on" ? await disablePush() : await enablePush());
    } catch {
      setState(await pushState());
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card row between wrap push-card" style={{ gap: 10 }}>
      <span className="stack" style={{ gap: 2, flex: 1, minWidth: 200 }}>
        <strong>{state === "on" ? t("เปิดแจ้งเตือนแล้ว") : t("เปิดแจ้งเตือนบนมือถือ")}</strong>
        <span className="small muted">
          {state === "needs-install"
            ? t("iPhone: กดปุ่มแชร์ แล้วเลือก \"เพิ่มไปยังหน้าจอโฮม\" ก่อน จากนั้นเปิดแอปจากไอคอน")
            : state === "blocked"
              ? t("เบราว์เซอร์บล็อกแจ้งเตือนไว้ เปิดได้ที่ตั้งค่าเว็บไซต์ของเบราว์เซอร์")
              : state === "unavailable"
                ? t("ระบบแจ้งเตือนยังไม่พร้อม")
                : t(purpose)}
        </span>
      </span>
      {(state === "off" || state === "on") && (
        <button className={`btn ${state === "on" ? "" : "primary"}`} onClick={toggle} disabled={busy}>
          {state === "on" ? t("ปิดแจ้งเตือน") : t("เปิดแจ้งเตือน")}
        </button>
      )}
    </div>
  );
}
