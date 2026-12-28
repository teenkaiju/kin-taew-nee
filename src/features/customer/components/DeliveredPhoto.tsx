import { useState } from "react";
import { PhotoButton } from "@/components/PhotoViewer.tsx";
import { t } from "@/lib/i18n.ts";

/** รูปที่คนส่งถ่ายตอนส่งถึง · อยู่ในแชทออเดอร์ (ลบพร้อมแชท) เปิดไม่ได้ = ไม่แสดง */
export function DeliveredPhoto({ order }: { order: { id: string; delivered_photo?: string | null } }) {
  const [bad, setBad] = useState<string | null>(null);
  const id = order.delivered_photo;
  if (!id || bad === id) return null;
  const src = `/api/orders/${order.id}/messages/${id}/photo`;
  return (
    <PhotoButton
      className="delivered-photo"
      src={src}
      alt={t("รูปตอนส่งถึง")}
      title={t("รูปตอนส่งถึง")}
      note={t("รูปนี้ลบเอง 24 ชม. หลังออเดอร์จบ")}
      label={t("ดูรูปตอนส่งถึงแบบเต็ม")}
    >
      <img src={src} alt="" onError={() => setBad(id)} />
      <span>{t("รูปตอนส่งถึง")}</span>
    </PhotoButton>
  );
}
