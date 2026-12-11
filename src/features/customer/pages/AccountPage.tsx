import { api } from "@/lib/api.ts";
import { Link, navigate } from "@/app/router.tsx";
import { useSession } from "@/app/session.tsx";
import { Loading } from "@/components/ui.tsx";
import { TabBar } from "@/features/customer/components/TabBar.tsx";
import { LangSwitch } from "@/components/LangSwitch.tsx";
import { PushCard } from "@/components/PushCard.tsx";
import { t } from "@/lib/i18n.ts";

export default function AccountPage() {
  const { me, reload } = useSession();
  if (!me) return <Loading />;
  if (!me.user) {
    navigate("/login?next=/account", true);
    return null;
  }
  async function logout() {
    await api("/auth/logout", { method: "POST" });
    await reload();
    navigate("/");
  }
  return (
    <div className="phone">
      <div className="phone-body">
        <h1>{t("บัญชี")}</h1>
        <div className="card stack" style={{ gap: 2 }}>
          <strong>{me.user.name || t("ผู้ใช้")}</strong>
          <span className="small muted">{me.user.email}</span>
        </div>
        <div className="card" style={{ padding: "0 14px" }}>
          <Link href="/orders" className="list-row" style={{ color: "var(--ink)" }}>
            {t("ออเดอร์ของฉัน")}
          </Link>
          {me.staff ? (
            <Link href="/shop" className="list-row" style={{ color: "var(--ink)" }}>
              {t("ร้านที่ทำงาน · {0}", { 0: me.staff.name })}
            </Link>
          ) : (
            <>
              <Link href="/shop" className="list-row" style={{ color: "var(--ink)" }}>
                {me.shop ? t("ร้านของฉัน · {0}", { 0: me.shop.name }) : t("สมัครเปิดร้าน")}
              </Link>
              {!me.shop && (
                <Link href="/shop/join" className="list-row" style={{ color: "var(--ink)" }}>
                  {t("เข้าร่วมร้าน (พนักงาน)")}
                </Link>
              )}
            </>
          )}
          {me.user.role === "admin" && (
            <Link href="/admin" className="list-row" style={{ color: "var(--ink)" }}>
              {t("แอปเจ้าของเว็บ")}
            </Link>
          )}
        </div>
        <div className="card row between wrap">
          <strong>{t("ภาษา · Language")}</strong>
          <LangSwitch />
        </div>
        <PushCard purpose={t("แจ้งเมื่ออาหารเสร็จ ร้านตอบแชท หรือมีออเดอร์ใหม่ (ร้านค้า)")} />
        <div className="card" style={{ padding: "0 14px" }}>
          <Link href="/privacy" className="list-row" style={{ color: "var(--ink)" }}>
            {t("นโยบายความเป็นส่วนตัว")}
          </Link>
          <Link href="/terms" className="list-row" style={{ color: "var(--ink)" }}>
            {t("ข้อตกลงการใช้งาน")}
          </Link>
        </div>
        <button className="btn" onClick={logout}>
          {t("ออกจากระบบ")}
        </button>
        <details className="small muted">
          <summary style={{ cursor: "pointer" }}>{t("เครดิตรูปภาพร้านตัวอย่าง")}</summary>
          <p style={{ margin: "8px 0 0" }}>
            {t("รูปถ่ายอาหารของร้านตัวอย่างมาจาก Wikimedia Commons (ครอปและย่อขนาด): Takeaway (CC BY-SA 3.0) และ Vyacheslav Argenberg (CC BY 4.0) ·")}{" "}
            <a href="https://github.com/teenkaiju/kin-taew-nee/blob/main/public/demo-photos/CREDITS.md" target="_blank" rel="noopener noreferrer">
              {t("รายละเอียด")}
            </a>
          </p>
        </details>
      </div>
      <TabBar active="account" />
    </div>
  );
}
