import { useCallback, useEffect, useState } from "react";
import { usePolling } from "@/lib/polling.ts";
import { api } from "@/lib/api.ts";
import { t } from "@/lib/i18n.ts";
import { dayTime } from "@/components/SupportThread.tsx";
import type { Maintenance } from "@shared/maintenance.ts";

/** ถามซ้ำทุก 5 นาที และตอนกลับมาดูแท็บ · ช่วงระหว่างนั้นเซิร์ฟเวอร์ไม่รับออเดอร์ใหม่อยู่แล้ว */
const POLL_MS = 300_000;

/** แถบแจ้งโหมดปิดปรับปรุง บนเว็บลูกค้าและเว็บร้าน (แอดมินดูที่หน้าสถานะระบบ) */
export function SystemBanner() {
  const [m, setM] = useState<Maintenance | null>(null);
  const check = useCallback(() => {
    api<{ maintenance: Maintenance }>("/status")
      .then((r) => setM(r.maintenance))
      .catch(() => {});
  }, []);
  useEffect(check, [check]);
  usePolling(check, POLL_MS, true, POLL_MS);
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
