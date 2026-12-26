/** พนักงานเปิด/ปิดรับงานเอง · ค้างตามที่กดแม้ปิดหน้าจอ */
import { useState } from "react";
import { api } from "@/lib/api.ts";
import { toast } from "@/lib/motion.tsx";
import { t } from "@/lib/i18n.ts";
import { Switch } from "./Sheet.tsx";

export type Duty = { on: boolean; set: (on: boolean) => void };

/** เปลี่ยนทุกครั้งที่กดสวิตช์และตอนบันทึกเสร็จ · คำตอบรีเฟรชที่ถามไว้ก่อนหน้านั้นเป็นของเก่า ห้ามเอามาทับ */
export const dutyStamp = { n: 0 };

export function DutySwitch({ role, duty }: { role: "front" | "delivery"; duty: Duty }) {
  const [busy, setBusy] = useState(false);
  const rider = role === "delivery";
  const title = duty.on ? (rider ? t("เปิดรับงานอยู่") : t("เข้างานอยู่")) : rider ? t("ปิดรับงานอยู่") : t("เลิกงานแล้ว");
  const sub = duty.on
    ? rider
      ? t("ร้านมอบงานใหม่ให้คุณได้")
      : t("ออเดอร์ใหม่จะเด้งเตือน")
    : rider
      ? t("ร้านมอบงานใหม่ไม่ได้ งานที่รับไว้ยังต้องส่งให้จบ")
      : t("ออเดอร์ใหม่จะไม่เด้งเตือน");
  async function flip() {
    setBusy(true);
    dutyStamp.n++;
    try {
      const r = await api<{ on_duty: boolean }>("/shop/duty", { method: "POST", json: { on: !duty.on } });
      duty.set(r.on_duty);
    } catch (e: any) {
      toast(e.message);
    } finally {
      dutyStamp.n++;
      setBusy(false);
    }
  }
  return (
    <section className={`sa-card sa-onduty${duty.on ? " on" : ""}`}>
      <span className="sa-live" aria-hidden="true" />
      <span className="txt" role="status">
        <strong>{title}</strong>
        <span>{sub}</span>
      </span>
      <Switch on={duty.on} label={rider ? t("รับงานส่ง") : t("เข้างาน")} disabled={busy} onChange={flip} />
    </section>
  );
}
