import { useState } from "react";
import { api } from "@/lib/api.ts";
import { Link, navigate } from "@/app/router.tsx";
import { logoutTo } from "@/features/auth/LoginOptions.tsx";
import { useSession } from "@/app/session.tsx";
import { Loading } from "@/components/ui.tsx";
import { TabBar } from "@/features/customer/components/TabBar.tsx";
import { LangSwitch } from "@/components/LangSwitch.tsx";
import { PushCard } from "@/components/PushCard.tsx";
import { t } from "@/lib/i18n.ts";

export default function AccountPage() {
  const { me, reload } = useSession();
  // ออกจากระบบ: ถามก่อน · มีออเดอร์ที่ยังทำอยู่ เตือนว่าเครื่องนี้จะไม่ได้รับแจ้งเตือน
  const [confirm, setConfirm] = useState<{ active: string | null } | null>(null);
  const [busy, setBusy] = useState(false);
  if (!me) return <Loading />;
  if (!me.user) {
    navigate("/login?next=/account", true);
    return null;
  }
  async function askLogout() {
    if (me?.user?.is_demo) return logoutTo(reload, "/login");
    const r = await api<{ orders: { code: string; status: string }[] }>("/orders").catch(() => ({ orders: [] }));
    const live = r.orders.find((o) => !["completed", "cancelled", "rejected", "delivered", "served"].includes(o.status));
    setConfirm({ active: live?.code ?? null });
  }
  async function logout() {
    setBusy(true);
    await logoutTo(reload, "/");
  }
  return (
    <div className="phone">
      <div className="phone-body">
        <h1>{t("บัญชี")}</h1>
        {me.user.is_demo ? (
          <div className="card stack" style={{ gap: 6 }}>
            <span className="badge warn" style={{ alignSelf: "flex-start" }}>
              {t("บัญชีทดลอง")}
            </span>
            <strong>{me.user.nickname || me.user.name}</strong>
            <span className="small muted">{t("บัญชีนี้ใช้ร่วมกันทุกคน สั่งได้เฉพาะร้านทดลอง ออเดอร์ไม่ใช่ของจริง")}</span>
          </div>
        ) : (
          <Link href="/account/profile" className="card row between" style={{ color: "var(--ink)" }}>
            <span className="stack" style={{ gap: 2 }}>
              <strong>{me.user.nickname ? `${me.user.nickname} · ${me.user.name}` : me.user.name || t("ผู้ใช้")}</strong>
              <span className="small muted">{me.user.email}</span>
              {me.user.home_note && <span className="small muted">{t("ที่ส่งประจำ: {0}", { 0: me.user.home_note })}</span>}
            </span>
            <span className="small" style={{ color: "var(--brand-dark)" }}>
              {t("แก้ไข")}
            </span>
          </Link>
        )}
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
        {confirm ? (
          <div className="card stack" role="alertdialog" aria-labelledby="logout-q" style={{ gap: 10 }}>
            <strong id="logout-q">{t("ออกจากระบบเครื่องนี้?")}</strong>
            <span className="small">{t("ออเดอร์ ประวัติ และร้านโปรดยังอยู่ในบัญชี เข้าใหม่เมื่อไหร่ก็เห็นเหมือนเดิม")}</span>
            {confirm.active && <span className="notice">{t("มีออเดอร์ #{0} กำลังทำอยู่ ออกแล้วจะไม่ได้รับแจ้งเตือนในเครื่องนี้", { 0: confirm.active })}</span>}
            <button className="btn danger block" disabled={busy} onClick={logout}>
              {t("ออกจากระบบ")}
            </button>
            <button className="btn block" disabled={busy} onClick={() => setConfirm(null)}>
              {t("ยกเลิก")}
            </button>
          </div>
        ) : (
          <button className="btn" onClick={askLogout}>
            {me.user.is_demo ? t("ออกจากโหมดทดลอง") : t("ออกจากระบบ")}
          </button>
        )}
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
