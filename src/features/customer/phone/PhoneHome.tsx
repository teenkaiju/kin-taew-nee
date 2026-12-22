/** ส่วนที่เพิ่มในหน้าแรกมือถือ: แถบ "กำลังทำ" ลอยเหนือแท็บล่าง · เหมือน iOS OrderStatusBar (Views/PhoneTabs.swift) */
import { baht } from "@/lib/api.ts";
import { Link } from "@/app/router.tsx";
import { useSession } from "@/app/session.tsx";
import { queueLabel } from "@/lib/queue-text.ts";
import { t } from "@/lib/i18n.ts";
import { heroOrder, UNPAID, useActiveOrders, type OrderBrief, type OrderRow } from "./orders.ts";
import { orderTitle, Pinto, pintoTiers } from "./kit.tsx";

function title(o: OrderRow): string {
  if (UNPAID.includes(o.status)) return `${o.shop_name} ${orderTitle(o.status, o.method)}`;
  if (o.status === "slip_review") return t("รอ{0}รับออเดอร์", { 0: o.shop_name });
  if (o.status === "ready") return t("อาหารพร้อมแล้ว");
  return t("{0} {1}", { 0: o.shop_name, 1: orderTitle(o.status, o.method) });
}
function sub(o: OrderRow, d: OrderBrief | undefined): string {
  if (UNPAID.includes(o.status)) return baht(o.total);
  if (o.status === "ready" && o.pickup_code) return t("รหัส {0} ที่{1}", { 0: o.pickup_code, 1: o.shop_name });
  const wait = d?.queue?.wait_min ?? 0;
  const no = d?.queue?.no ?? o.queue_no;
  return [
    no != null && t("คิว {0}", { 0: queueLabel(no) }),
    (o.status === "preparing" || o.status === "slip_review") && wait > 0 && t("อีกราว {0} นาที", { 0: wait }),
  ]
    .filter(Boolean)
    .join(" ");
}

export function OrderStatusBar() {
  const { me } = useSession();
  const { active, details } = useActiveOrders(!!me?.user);
  const o = heroOrder(active);
  if (!o) return null;
  const small = sub(o, details[o.id]);
  return (
    <div className="ph-status">
      <Link href={`/o/${o.id}`} role="status">
        <Pinto height={44} tiers={pintoTiers(o.status)} />
        <span className="txt">
          <strong>{title(o)}</strong>
          {small && <span>{small}</span>}
        </span>
        <b>{UNPAID.includes(o.status) ? t("จ่ายเงิน") : t("ดู")}</b>
      </Link>
    </div>
  );
}
