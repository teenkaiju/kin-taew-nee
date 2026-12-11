/** นับขั้นของลูกค้าแบบไม่ระบุตัวตน: เครื่องละ 1 ครั้งต่อขั้นต่อวัน (จำวันที่นับล่าสุดในเครื่อง) · ส่งพลาดไม่เป็นไร */
import { bkkDate, type FunnelStep } from "@shared/funnel.ts";

export function track(step: FunnelStep) {
  try {
    const k = `ktn_funnel_${step}`;
    const today = bkkDate(Date.now());
    if (localStorage.getItem(k) === today) return;
    localStorage.setItem(k, today);
    fetch("/api/funnel", {
      method: "POST",
      credentials: "omit",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ step }),
      keepalive: true,
    }).catch(() => {});
  } catch {}
}
