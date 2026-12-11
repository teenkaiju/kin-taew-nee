import { useEffect, useState } from "react";
import { api } from "@/lib/api.ts";
import { t } from "@/lib/i18n.ts";
import { dayTime } from "@/components/SupportThread.tsx";
import type { Maintenance } from "@shared/maintenance.ts";

/** ถามสถานะระบบซ้ำทุก 1 นาที (เปิดแอปค้างไว้ก็เห็นแถบขึ้น/หาย) */
const POLL_MS = 60_000;

/** แถบแจ้งโหมดปิดปรับปรุง บนเว็บลูกค้าและเว็บร้าน (แอดมินดูที่หน้าสถานะระบบ) */
export function SystemBanner() {
  const [m, setM] = useState<Maintenance | null>(null);
  useEffect(() => {
    let alive = true;
    const check = () =>
      api<{ maintenance: Maintenance }>("/status")
        .then((r) => alive && setM(r.maintenance))
        .catch(() => {});
    check();
    const id = setInterval(check, POLL_MS);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, []);
  if (!m?.on) return null;
  return (
    <div className="sys-banner" role="status">
      <strong>{t("ปิดปรับปรุงชั่วคราว")}</strong>
      <span>
        {m.until ? t("ยังสั่งออเดอร์ใหม่ไม่ได้จนถึง {0}", { 0: dayTime(m.until) }) : t("ยังสั่งออเดอร์ใหม่ไม่ได้")}
        {" · "}
        {t("ออเดอร์ที่สั่งไว้แล้วยังทำต่อได้ตามปกติ")}
        {m.note ? ` · ${m.note}` : ""}
      </span>
    </div>
  );
}
