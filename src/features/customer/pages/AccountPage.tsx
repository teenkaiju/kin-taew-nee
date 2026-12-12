import { useEffect, useState } from "react";
import { api } from "@/lib/api.ts";
import { Link, navigate } from "@/app/router.tsx";
import { logoutTo } from "@/features/auth/LoginOptions.tsx";
import { useSession } from "@/app/session.tsx";
import { ErrorBox, Loading } from "@/components/ui.tsx";
import { TabBar } from "@/features/customer/components/TabBar.tsx";
import { LangSwitch } from "@/components/LangSwitch.tsx";
import { PushCard } from "@/components/PushCard.tsx";
import { t } from "@/lib/i18n.ts";
import { Icon } from "@/features/customer/components/kit.tsx";
import type { SavedRefundAccount } from "@/features/customer/components/RefundBlock.tsx";

export default function AccountPage() {
  const { me, reload } = useSession();
  // ออกจากระบบ: ถามก่อน · มีออเดอร์ที่ยังทำอยู่ เตือนว่าเครื่องนี้จะไม่ได้รับแจ้งเตือน
  const [confirm, setConfirm] = useState<{ active: string | null } | null>(null);
  const [busy, setBusy] = useState(false);
  // บัญชีรับเงินคืนที่บันทึกไว้ (แสดงแบบปิดบางส่วน · กดลบได้)
  const [refundAcct, setRefundAcct] = useState<SavedRefundAccount | null>(null);
  const [acctBusy, setAcctBusy] = useState(false);
  const [acctError, setAcctError] = useState<string | null>(null);
  const realUser = Boolean(me?.user && !me.user.is_demo);
  useEffect(() => {
    if (!realUser) return;
    api<{ saved: SavedRefundAccount | null }>("/account/refund-account")
      .then((r) => setRefundAcct(r.saved))
      .catch(() => {});
  }, [realUser]);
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
  async function removeRefundAcct() {
    if (!window.confirm(t("ลบบัญชีรับเงินคืนที่บันทึกไว้?"))) return;
    setAcctBusy(true);
    setAcctError(null);
    try {
      await api("/account/refund-account", { method: "DELETE" });
      setRefundAcct(null);
    } catch (e: any) {
      setAcctError(e.message);
    } finally {
      setAcctBusy(false);
    }
  }
  async function logout() {
    setBusy(true);
    await logoutTo(reload, "/");
  }
  return (
    <div className="phone account-page">
      <div className="phone-body" style={{ gap: 14 }}>
        <h1 className="account-title">{t("บัญชี")}</h1>
        {me.user.is_demo ? (
          <div className="card stack" style={{ gap: 6 }}>
            <span className="badge warn" style={{ alignSelf: "flex-start" }}>
              {t("บัญชีทดลอง")}
            </span>
            <strong>{me.user.nickname || me.user.name}</strong>
            <span className="small muted">{t("บัญชีนี้ใช้ร่วมกันทุกคน สั่งได้เฉพาะร้านทดลอง ออเดอร์ไม่ใช่ของจริง")}</span>
          </div>
        ) : (
          <Link href="/account/profile" className="line-card row between" style={{ color: "var(--ink)", flexDirection: "row" }}>
            <span className="stack" style={{ gap: 2 }}>
              <strong>{me.user.nickname ? `${me.user.nickname} · ${me.user.name}` : me.user.name || t("ผู้ใช้")}</strong>
              <span className="small muted">{me.user.email}</span>
              {me.user.home_note && <span className="small muted">{t("ที่ส่งประจำ: {0}", { 0: me.user.home_note })}</span>}
            </span>
            <span className="small row" style={{ color: "var(--brand-dark)", gap: 2 }}>
              {t("แก้ไข")}
              <Icon name="chevron" size={16} />
            </span>
          </Link>
        )}
        <div className="line-card list-card">
          <Link href="/orders" className="list-row" style={{ color: "var(--ink)" }}>
            <span>{t("ออเดอร์ของฉัน")}</span>
            <Icon name="chevron" size={18} />
          </Link>
          {!me.user.is_demo && (
            <Link href="/account/payments" className="list-row" style={{ color: "var(--ink)" }}>
              <span>{t("ประวัติการจ่าย")}</span>
              <Icon name="chevron" size={18} />
            </Link>
          )}
          {me.staff ? (
            <Link href="/shop" className="list-row" style={{ color: "var(--ink)" }}>
              <span>{t("ร้านที่ทำงาน · {0}", { 0: me.staff.name })}</span>
              <Icon name="chevron" size={18} />
            </Link>
          ) : (
            <>
              <Link href="/shop" className="list-row" style={{ color: "var(--ink)" }}>
                <span>{me.shop ? t("ร้านของฉัน · {0}", { 0: me.shop.name }) : t("สมัครเปิดร้าน")}</span>
                <Icon name="chevron" size={18} />
              </Link>
              {!me.shop && (
                <Link href="/shop/join" className="list-row" style={{ color: "var(--ink)" }}>
                  <span>{t("เข้าร่วมร้าน (พนักงาน)")}</span>
                  <Icon name="chevron" size={18} />
                </Link>
              )}
            </>
          )}
          {me.user.role === "admin" && (
            <Link href="/admin" className="list-row" style={{ color: "var(--ink)" }}>
              <span>{t("แอปเจ้าของเว็บ")}</span>
              <Icon name="chevron" size={18} />
            </Link>
          )}
        </div>
        {refundAcct && (
          <div className="line-card row between" style={{ flexDirection: "row", gap: 10 }}>
            <span className="stack" style={{ gap: 2 }}>
              <strong>{t("บัญชีรับเงินคืนที่บันทึกไว้")}</strong>
              <span className="small muted">
                {refundAcct.channel === "bank" ? `${t("บัญชีธนาคาร")} · ${t(refundAcct.bank ?? "")}` : t("พร้อมเพย์")} {refundAcct.account_hint}
              </span>
              <span className="small muted">{t("เข้ารหัสไว้ ใช้เติมตอนขอเงินคืน")}</span>
            </span>
            <button className="btn sm" disabled={acctBusy} onClick={removeRefundAcct}>
              {t("ลบ")}
            </button>
          </div>
        )}
        <ErrorBox message={acctError} />
        <div className="line-card row between wrap" style={{ flexDirection: "row" }}>
          <strong>{t("ภาษา · Language")}</strong>
          <LangSwitch />
        </div>
        <PushCard purpose={t("แจ้งเมื่ออาหารเสร็จ ร้านตอบแชท หรือมีออเดอร์ใหม่ (ร้านค้า)")} />
        <div className="line-card list-card">
          <Link href="/privacy" className="list-row" style={{ color: "var(--ink)" }}>
            <span>{t("นโยบายความเป็นส่วนตัว")}</span>
            <Icon name="chevron" size={18} />
          </Link>
          <Link href="/terms" className="list-row" style={{ color: "var(--ink)" }}>
            <span>{t("ข้อตกลงการใช้งาน")}</span>
            <Icon name="chevron" size={18} />
          </Link>
        </div>
        {!me.user.is_demo && (
          <div className="line-card list-card">
            <Link href="/account/delete" className="list-row" style={{ color: "var(--bad)" }}>
              <span>{t("ลบบัญชี")}</span>
              <Icon name="chevron" size={18} />
            </Link>
          </div>
        )}
        <button className="btn logout-btn" onClick={askLogout}>
          {me.user.is_demo ? t("ออกจากโหมดทดลอง") : t("ออกจากระบบ")}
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
      {confirm && (
        <>
          <div className="sheet-backdrop" onClick={() => !busy && setConfirm(null)} aria-hidden="true" />
          <div className="sheet bottom-sheet" role="dialog" aria-modal="true" aria-labelledby="logout-q">
            <span className="sheet-handle" aria-hidden="true" />
            <h2 id="logout-q">{t("ออกจากระบบเครื่องนี้?")}</h2>
            <span style={{ fontSize: 14, color: "var(--ink-2)", lineHeight: 1.6 }}>{t("ออเดอร์ ประวัติ และร้านโปรดยังอยู่ในบัญชี เข้าใหม่เมื่อไหร่ก็เห็นเหมือนเดิม")}</span>
            {confirm.active && (
              <div className="kit-note warn" role="status">
                <Icon name="warn" />
                <span>{t("มีออเดอร์ #{0} กำลังทำอยู่ ออกแล้วจะไม่ได้รับแจ้งเตือนในเครื่องนี้", { 0: confirm.active })}</span>
              </div>
            )}
            <button className="btn block xl danger-solid" disabled={busy} onClick={logout}>
              {t("ออกจากระบบ")}
            </button>
            <button className="btn block xl text-muted" disabled={busy} onClick={() => setConfirm(null)} autoFocus>
              {t("ยกเลิก")}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
