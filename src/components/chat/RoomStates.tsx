/** ส่วนบอกสถานะของห้องแชทออเดอร์: แถบออเดอร์ โครงโหลด ห้องว่าง และห้องที่ปิดแล้ว */
import { Link } from "@/app/router.tsx";
import { satangText } from "@/components/chat/money.ts";
import { statusTone } from "@/components/chat/status.ts";
import type { OrderRoom } from "@/components/chat/useOrderRoom.ts";
import { kcIcon } from "@/components/kc-icons.tsx";
import { METHOD_TH, STATUS_TH } from "@/lib/api.ts";
import { t } from "@/lib/i18n.ts";

export function OrderBar({ room: { me, order }, href }: { room: OrderRoom; href?: string }) {
  if (!order) return null;
  // ร้านเห็นว่า "ยังไม่จ่าย" ตรงกับรายการแชท · ลูกค้าเห็นขั้นตอนที่ต้องทำต่อ
  const unpaid = me === "shop" && ["pending_payment", "awaiting_slip"].includes(order.status);
  return (
    <div className="kc-obar">
      <span className="kc-obar-ic">{kcIcon("receipt", 20)}</span>
      <span className="kc-obar-txt">
        <strong>
          #{order.code} · {METHOD_TH[order.method] ?? order.method} · {satangText(order.new_total)}
        </strong>
        <span className={`kc-pill ${statusTone(order.status)}`}>{unpaid ? t("ยังไม่จ่าย") : (STATUS_TH[order.status] ?? order.status)}</span>
      </span>
      {href && (
        <Link href={href} className="kc-btn sm">
          {t("ดูออเดอร์")}
        </Link>
      )}
    </div>
  );
}

export const RoomSkeleton = () => (
  <>
    <div className="kc-sk" style={{ width: "55%" }} aria-hidden="true" />
    <div className="kc-sk" style={{ width: "40%", alignSelf: "flex-end" }} aria-hidden="true" />
    <div className="kc-sk" style={{ width: "62%" }} aria-hidden="true" />
    <span className="sr-only">{t("กำลังโหลดแชท")}</span>
  </>
);

export function EmptyRoom({ room: { me, open } }: { room: OrderRoom }) {
  const hint = me === "customer" ? t("ทักร้านได้เลย เช่น ขอไม่ใส่ผัก หรือบอกว่าใกล้ถึงแล้ว") : t("ยังไม่มีข้อความ");
  return (
    <div className="kc-empty">
      {open ? hint : t("ไม่มีข้อความในแชทนี้")}
      <br />
      {t("แชทนี้ลบเองหลังออเดอร์จบ 24 ชม.")}
    </div>
  );
}

export function ClosedRoom({ room: { me, order, closesNote, ctx } }: { room: OrderRoom }) {
  return (
    <div className="kc-closed">
      <span>{closesNote ? t(closesNote) : t("ส่งข้อความในแชทนี้ไม่ได้")}</span>
      {me === "customer" && order && (
        <div className="kc-closed-acts">
          {order.status === "completed" && (
            <Link href={`/o/${ctx.orderId}#review`} className="kc-btn primary">
              {t("รีวิวร้าน")}
            </Link>
          )}
          <Link href={`/chat/team?about=${encodeURIComponent(order.code)}`} className="kc-btn">
            {t("มีปัญหา? ติดต่อทีมงาน")}
          </Link>
        </div>
      )}
    </div>
  );
}
