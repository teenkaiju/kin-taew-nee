/** กล่องแจ้งเตือนของร้าน: ออเดอร์ใหม่ รีวิว Token ซัพพอร์ต พนักงาน (เฉพาะเรื่องของร้าน) */
import { NotificationList } from "@/components/NotificationList.tsx";
import { t } from "@/lib/i18n.ts";

export default function ShopNotificationsPage() {
  return (
    <div className="stack notify-page" style={{ gap: 12, maxWidth: 720 }}>
      <h1>{t("แจ้งเตือนของร้าน")}</h1>
      <NotificationList />
    </div>
  );
}
