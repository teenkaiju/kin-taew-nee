import { useEffect, useState } from "react";
import { Link } from "@/app/router.tsx";
import { api } from "@/lib/api.ts";
import { locale, t } from "@/lib/i18n.ts";
import { PintoMark } from "@/features/auth/kit/AuthKit.tsx";
import { PendingCode } from "@/features/shop/components/SignupCode.tsx";
import type { MyShop } from "@/features/shop/ShopApp.tsx";
import { ChatIcon, CheckIcon, ChevronIcon, ClockIcon, DocIcon, PhotoIcon } from "@/features/shop/icons.tsx";

/** ร้านที่ยังไม่อนุมัติ (Shop-Pending): สถานะใบสมัคร 3 ขั้น + สิ่งที่เตรียมได้ระหว่างรอ */
export default function PendingPage({ shop }: { shop: MyShop }) {
  const [items, setItems] = useState<number | null>(null);
  useEffect(() => {
    api<{ items: unknown[] }>("/shop/menu")
      .then((r) => setItems(r.items.length))
      .catch(() => setItems(null));
  }, []);
  const hoursSet = shop.hours?.days?.some((d) => d.length > 0);
  const sent = shop.created_at
    ? new Date(shop.created_at * 1000).toLocaleString(locale(), { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })
    : "";
  const box =
    shop.status === "pending"
      ? { tone: "warn", title: t("กำลังตรวจร้าน"), body: t("เราจะแจ้งผ่านแอปเมื่ออนุมัติ ปกติไม่เกิน 1 วันทำการ") }
      : shop.status === "changes_requested"
        ? { tone: "warn", title: t("แอดมินขอให้แก้ไขข้อมูล"), body: t("แก้ตามหมายเหตุแล้วทีมงานจะตรวจอีกครั้ง") }
        : { tone: "bad", title: t("ร้านไม่ผ่านการอนุมัติ"), body: t("สอบถามเหตุผลหรือส่งข้อมูลเพิ่มได้ที่ทีมงาน") };
  const steps = [
    { label: t("ส่งใบสมัคร"), sub: sent, done: true },
    {
      label: t("ทีมงานตรวจข้อมูล"),
      sub: shop.status === "changes_requested" ? t("รอคุณแก้ข้อมูล") : t("เช็กชื่อบัญชีพร้อมเพย์ ตำแหน่งร้าน และเมนู"),
      done: false,
    },
    { label: t("เปิดร้าน"), sub: t("ร้านขึ้นในหน้าแรกของลูกค้าแถว มจพ"), done: false },
  ];
  const prep: [string, React.ReactNode, string, string][] = [
    ["/shop/menu", <DocIcon />, t("ลงเมนูและราคา"), items == null ? "" : items ? t("ลงแล้ว {n} รายการ", { n: items }) : t("ยังไม่ได้ลง")],
    ["/shop/settings?s=hours", <ClockIcon />, t("ตั้งเวลาเปิด-ปิด"), hoursSet ? t("ตั้งแล้ว") : t("ยังไม่ได้ตั้ง")],
    ["/shop/settings", <PhotoIcon />, t("ใส่รูปหน้าร้าน"), shop.image_url ? t("ใส่แล้ว") : t("ภาพแนวนอน 16:9")],
  ];
  return (
    <div className="shop-pending">
      <div className="ak-kit shop">
        <div className="ak-wait" role="status">
          <div>
            <p>{shop.name}</p>
            <h1>{box.title}</h1>
            <p>{box.body}</p>
          </div>
          <PintoMark brand="shop" height={104} mood={shop.status === "pending" ? "wait" : shop.status === "changes_requested" ? "still" : "error"} />
        </div>
      </div>
      {shop.admin_note && (
        <div className={`shop-status-box ${box.tone}`}>
          <span>
            <b>{t("หมายเหตุจากแอดมิน:")}</b> {shop.admin_note}
          </span>
        </div>
      )}
      <ol className="shop-steps">
        {steps.map((s, i) => (
          <li key={i} className={s.done ? "done" : ""}>
            <span className="dot">{s.done && <CheckIcon />}</span>
            <span className="txt">
              <span className="lbl">{s.label}</span>
              {s.sub && <span className="small muted">{s.sub}</span>}
            </span>
          </li>
        ))}
      </ol>
      {shop.status !== "rejected" && <PendingCode />}
      <h2 className="shop-h2">{t("ระหว่างรอ เตรียมร้านได้เลย")}</h2>
      <nav className="shop-links" aria-label={t("ระหว่างรอ เตรียมร้านได้เลย")}>
        {prep.map(([href, icon, label, sub], i) => (
          <Link key={i} href={href} className="shop-link-row">
            <span className="ic">{icon}</span>
            <span className="txt">
              <span>{label}</span>
              {sub && <span className="small muted">{sub}</span>}
            </span>
            <ChevronIcon />
          </Link>
        ))}
      </nav>
      <Link href="/shop/support" className="btn shop-pending-ask">
        <ChatIcon />
        {t("ถามทีมงาน")}
      </Link>
      <Link href="/shop/delete" className="sa-flag">
        {t("ลบบัญชี")}
      </Link>
    </div>
  );
}
