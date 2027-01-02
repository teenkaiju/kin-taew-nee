/** แจ้งปัญหา (/report): เลือกก่อนว่าเรื่องออเดอร์หรือเรื่องแอป · /report/app = ฟอร์มแอปมีปัญหา */
import { useEffect, useState } from "react";
import { navigate } from "@/app/router.tsx";
import { AppReport } from "@/components/AppReport.tsx";
import { Loading } from "@/components/ui.tsx";
import { fetchRecent } from "@/lib/recent.ts";
import { t } from "@/lib/i18n.ts";
import { AcctRow, AcctSubpage, useSignedIn } from "./AccountSettingsPage.tsx";

export default function ReportPage({ app = false }: { app?: boolean }) {
  const user = useSignedIn(app ? "/report/app" : "/report");
  const [order, setOrder] = useState<string | null>(null);
  useEffect(() => {
    if (!user || app) return;
    // ออเดอร์ล่าสุดที่จ่ายแล้ว (หน้าแจ้งปัญหาเปลี่ยนออเดอร์ได้) · ไม่มี = ไปหน้าออเดอร์
    fetchRecent<{ orders: { id: string; status: string }[] }>("/orders").then(
      (r) => setOrder(r.orders.find((o) => o.status !== "pending_payment")?.id ?? null),
      () => {}
    );
  }, [user?.id, app]);
  if (!user) return <Loading />;
  if (app)
    return (
      <AcctSubpage back="/report" title={t("แอปมีปัญหา")}>
        <AppReport app="customer" sendPath="/team-chat/messages" photoPath="/team-chat/photo" onDone={() => navigate("/chat/team", true)} />
      </AcctSubpage>
    );
  return (
    <AcctSubpage back="/account" title={t("แจ้งปัญหา")}>
      <h2 className="ar-ask">{t("เป็นเรื่องอะไร")}</h2>
      <div className="acct-card">
        <AcctRow icon="receipt" label={t("ออเดอร์ของฉัน")} sub={t("ของไม่ครบ ของผิด หรือคุยกับร้าน")} href={order ? `/o/${order}/problem` : "/orders"} />
        <AcctRow icon="warn" label={t("แอปมีปัญหา")} sub={t("ค้าง เด้ง กดไม่ได้ โหลดไม่ขึ้น")} href="/report/app" />
        <AcctRow icon="help" label={t("เรื่องอื่น")} sub={t("แชทกับทีมงาน")} href="/chat/team" />
      </div>
    </AcctSubpage>
  );
}
