/** กล่องแจ้งเตือนของลูกค้า: เรื่องของลูกค้าเท่านั้น (เรื่องร้านอยู่เว็บร้าน · เรื่องแอดมินอยู่เว็บแอดมิน) */
import { useEffect } from "react";
import { navigate } from "@/app/router.tsx";
import { useSession } from "@/app/session.tsx";
import { PageHead } from "@/features/customer/components/kit.tsx";
import { PushCard } from "@/components/PushCard.tsx";
import { NotificationList } from "@/components/NotificationList.tsx";
import { TabBar } from "@/features/customer/components/TabBar.tsx";
import { t } from "@/lib/i18n.ts";
import { useWide } from "@/lib/use-wide.ts";
import { PhoneNotifications } from "@/features/customer/phone/PhoneLists.tsx";

export default function NotificationsPage() {
  const { me } = useSession();
  const wide = useWide();

  useEffect(() => {
    if (me && !me.user) navigate("/login?next=/notifications");
  }, [me]);

  if (!wide) return <PhoneNotifications />;
  return (
    <div className="phone notify-page">
      <PageHead title={t("การแจ้งเตือน")} />
      <div className="phone-body" style={{ paddingTop: 4 }}>
        <PushCard compact purpose="รับแจ้งเตือนเมื่ออาหารเสร็จ ร้านตอบแชท หรือร้านโอนเงินคืน" />
        <NotificationList manual />
      </div>
      <TabBar />
    </div>
  );
}
