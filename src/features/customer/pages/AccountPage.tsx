/** แท็บบัญชี (ดีไซน์ AccountNew): โปรไฟล์ · สรุปการกินเดือนนี้ · ออเดอร์ล่าสุด + สั่งอีก · ของฉัน (นับจำนวน) · ชวนเพื่อน
 * · การจ่ายเงิน · ร้านค้า · ตั้งค่า · ช่วยเหลือ · ออกจากระบบ/ลบบัญชี
 * ตัวเลขทุกอันโหลดพร้อมกัน · อันไหนโหลดไม่ได้ก็แค่ไม่แสดงตัวเลข */
import { useCallback, useEffect, useState } from "react";
import { api, baht } from "@/lib/api.ts";
import { fetchRecent, last } from "@/lib/recent.ts";
import { Link, navigate } from "@/app/router.tsx";
import { logoutTo } from "@/features/auth/LoginOptions.tsx";
import { useSession } from "@/app/session.tsx";
import { ErrorBox, Loading } from "@/components/ui.tsx";
import { TabBar } from "@/features/customer/components/TabBar.tsx";
import { locale, t } from "@/lib/i18n.ts";
import { Icon } from "@/features/customer/components/kit.tsx";
import { reorder } from "@/features/customer/pages/OrderPage.tsx";
import type { SavedRefundAccount } from "@/features/customer/components/RefundBlock.tsx";
import { useWide } from "@/lib/use-wide.ts";
import { PhoneAccount } from "@/features/customer/phone/PhoneAccount.tsx";
import { AcctIcon, AcctRow, AcctSection } from "./AccountSettingsPage.tsx";

type OrderRow = { id: string; code: string; status: string; total: number; shop_name: string; created_at: number; item_summary?: string | null };
type Summary = { month: string; orders: number; spent: number; top_shops: { id: string; name: string }[] };
type Diet = { allergies: string[]; spice: "none" | "mild" | "normal" | "hot" | null; diets: string[]; note: string };
type Invite = { enabled: false } | { enabled: true; code: string; invited_count: number };
type Counts = { favorites?: number; addresses?: number; addressName?: string; codes?: number; reviews?: number; written?: number; diet?: string };

const DONE = ["cancelled", "rejected"];
const SPICE_TEXT = { none: "ไม่เผ็ด", mild: "เผ็ดน้อย", normal: "เผ็ดปกติ", hot: "เผ็ดมาก" } as const;
/** ติดต่อทีมงาน (อีเมลเดียวกับในแชทและหน้าเข้าสู่ระบบ) */
const TEAM_CONTACT = "teenkaiju21@gmail.com";

const monthName = (m: string) => new Date(`${m}-01T00:00:00Z`).toLocaleDateString(locale(), { month: "long", timeZone: "UTC" });

/** วันนี้ / เมื่อวาน / 13 ธ.ค. */
function dayLabel(sec: number) {
  const d = new Date(sec * 1000);
  const today = new Date();
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
  if (d.getTime() >= start) return t("วันนี้");
  if (d.getTime() >= start - 86400000) return t("เมื่อวาน");
  return d.toLocaleDateString(locale(), { day: "numeric", month: "short" });
}

/** "ข้าว x2 · น้ำ x1" → "ข้าว ×2, น้ำ" */
const itemsText = (s: string | null | undefined) =>
  (s ?? "")
    .split(" · ")
    .filter(Boolean)
    .map((p) => p.replace(/ x(\d+)$/, (_, n) => (n === "1" ? "" : ` ×${n}`)))
    .join(", ");

/** ข้อมูลการกินแบบสั้น: "ไม่เผ็ด · แพ้ถั่วลิสง" */
function dietShort(d: Diet): string {
  const parts: string[] = [];
  if (d.spice) parts.push(t(SPICE_TEXT[d.spice]));
  if (d.allergies.length) parts.push(t("แพ้{0}", { 0: t(d.allergies[0]) }) + (d.allergies.length > 1 ? ` +${d.allergies.length - 1}` : ""));
  if (parts.length < 2 && d.diets.length) parts.push(t(d.diets[0]));
  return parts.length ? parts.join(" · ") : t("ยังไม่ได้ตั้ง");
}

/** ตัวเลขในเมนูของแต่ละบัญชีจากครั้งก่อน (เปิดแท็บซ้ำไม่กะพริบ) */
const lastCounts = new Map<string, Counts>();

export default function AccountPage() {
  const { me, reload } = useSession();
  const wide = useWide();
  const userId = me?.user?.id;
  // ออกจากระบบ: ถามก่อน · มีออเดอร์ที่ยังทำอยู่ เตือนว่าเครื่องนี้จะไม่ได้รับแจ้งเตือน
  const [confirm, setConfirm] = useState<{ active: string | null } | null>(null);
  const [busy, setBusy] = useState(false);
  // บัญชีรับเงินคืนที่บันทึกไว้ (แสดงแบบปิดบางส่วน · กดลบได้)
  const [refundAcct, setRefundAcct] = useState<SavedRefundAccount | null>(null);
  const [acctBusy, setAcctBusy] = useState(false);
  const [acctError, setAcctError] = useState<string | null>(null);
  const [summary, setSummary] = useState<Summary | null>(() => last<Summary>("/account/summary"));
  const [orders, setOrders] = useState<OrderRow[] | null>(() => last<{ orders: OrderRow[] }>("/orders")?.orders ?? null);
  const [counts, setCounts] = useState<Counts>(() => (userId ? (lastCounts.get(userId) ?? {}) : {}));
  const [invite, setInvite] = useState<Invite | null>(() => last<Invite>("/account/invite"));
  const [againBusy, setAgainBusy] = useState<string | null>(null);
  const [againError, setAgainError] = useState<string | null>(null);
  const realUser = Boolean(me?.user && !me.user.is_demo);

  const loadAll = useCallback(async () => {
    if (!userId) return;
    const add = (v: Counts) =>
      setCounts((c) => {
        const next = { ...c, ...v };
        lastCounts.set(userId, next);
        return next;
      });
    const skip = () => {};
    await Promise.all([
      fetchRecent<Summary>("/account/summary").then(setSummary, skip),
      fetchRecent<{ orders: OrderRow[] }>("/orders").then((r) => setOrders(r.orders), skip),
      api<{ shops: unknown[]; menus: unknown[] }>("/account/favorites").then((r) => add({ favorites: r.shops.length + r.menus.length }), skip),
      api<{ addresses: { label: string; is_default: boolean }[] }>("/account/addresses").then(
        (r) => add({ addresses: r.addresses.length, addressName: (r.addresses.find((a) => a.is_default) ?? r.addresses[0])?.label }),
        skip
      ),
      api<{ codes: { state: string }[] }>("/account/codes").then((r) => add({ codes: r.codes.filter((c) => c.state === "available").length }), skip),
      api<{ pending: unknown[]; written: unknown[] }>("/account/reviews").then((r) => add({ reviews: r.pending.length, written: r.written.length }), skip),
      api<{ diet: Diet }>("/account/diet").then((r) => add({ diet: dietShort(r.diet) }), skip),
      ...(realUser
        ? [
            api<{ saved: SavedRefundAccount | null }>("/account/refund-account").then((r) => setRefundAcct(r.saved), skip),
            fetchRecent<Invite>("/account/invite").then(setInvite, skip),
          ]
        : []),
    ]);
  }, [userId, realUser]);
  useEffect(() => {
    loadAll();
  }, [loadAll]);

  if (!me) return <Loading />;
  if (!me.user) {
    navigate("/login?next=/account", true);
    return null;
  }
  const user = me.user;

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
  async function again(id: string) {
    setAgainBusy(id);
    setAgainError(null);
    try {
      reorder(await api(`/orders/${id}`));
    } catch (e: any) {
      setAgainError(e.message);
      setAgainBusy(null);
    }
  }

  const recent = (orders ?? []).filter((o) => !DONE.includes(o.status)).slice(0, 3);
  const orderCount = orders ? (orders.length >= 50 ? "50+" : String(orders.length)) : null;
  // แจ้งปัญหา: ออเดอร์ล่าสุดที่จ่ายแล้ว (หน้าแจ้งปัญหาเปลี่ยนออเดอร์ได้) · ไม่มี = ไปหน้าออเดอร์
  const problemOrder = (orders ?? []).find((o) => o.status !== "pending_payment");
  if (!wide)
    return (
      <PhoneAccount
        user={user}
        me={me}
        summary={summary}
        invite={invite}
        counts={counts}
        problemHref={problemOrder ? `/o/${problemOrder.id}/problem` : "/orders"}
        contact={TEAM_CONTACT}
        reload={loadAll}
      />
    );
  const name = user.name || user.nickname || t("ผู้ใช้");

  return (
    <div className="phone acct-page account-page">
      <div className="phone-body acct-body">
        <h1 className="acct-title">{t("บัญชี")}</h1>

        {user.is_demo ? (
          <div className="acct-card acct-pad stack" style={{ gap: 6 }}>
            <span className="badge warn" style={{ alignSelf: "flex-start" }}>
              {t("บัญชีทดลอง")}
            </span>
            <strong>{user.nickname || user.name}</strong>
            <span className="small muted">{t("บัญชีนี้ใช้ร่วมกันทุกคน สั่งได้เฉพาะร้านทดลอง ออเดอร์ไม่ใช่ของจริง")}</span>
          </div>
        ) : (
          <section className="acct-card" aria-label={t("โปรไฟล์")}>
            <div className="acct-profile">
              <span className="acct-avatar" aria-hidden="true">
                {name.slice(0, 1)}
              </span>
              <span className="acct-profile-text">
                <strong>{name}</strong>
                {user.nickname && <span>{t("ชื่อเล่น: {0}", { 0: user.nickname })}</span>}
                <span className="muted">{user.email}</span>
              </span>
            </div>
            <AcctRow label={t("แก้ไขโปรไฟล์")} href="/account/profile" />
          </section>
        )}

        {summary && (
          <Link href="/account/summary" className="acct-card acct-pad acct-sum">
            <span className="acct-sum-head">
              <strong>{t("สรุปการกินเดือน{0}", { 0: monthName(summary.month) })}</strong>
              <span className="muted">{t("ดูสรุป")}</span>
              <AcctIcon name="chevron" size={16} className="acct-chev" />
            </span>
            <span className="acct-sum-grid">
              <span>
                <b>{summary.orders.toLocaleString(locale())}</b>
                <small>{t("ออเดอร์")}</small>
              </span>
              <span>
                <b>{baht(summary.spent)}</b>
                <small>{t("ใช้ไป")}</small>
              </span>
              <span>
                <b className="shop">{summary.top_shops[0]?.name ?? "–"}</b>
                <small>{t("ร้านที่สั่งบ่อย")}</small>
              </span>
            </span>
          </Link>
        )}

        {recent.length > 0 && (
          <section aria-labelledby="acct-recent">
            <AcctSection id="acct-recent">{t("ประวัติการสั่งล่าสุด")}</AcctSection>
            <div className="acct-card">
              <ul className="acct-recent">
                {recent.map((o) => (
                  <li key={o.id}>
                    <Link href={`/o/${o.id}`} className="acct-recent-main">
                      <span className="ord-avatar acct-thumb" aria-hidden="true">
                        {o.shop_name.slice(0, 1)}
                      </span>
                      <span className="acct-recent-text">
                        <strong className="acct-ellipsis">{o.shop_name}</strong>
                        {o.item_summary && <span className="acct-ellipsis muted">{itemsText(o.item_summary)}</span>}
                        <span className="small muted">
                          {dayLabel(o.created_at)} · <b>{baht(o.total)}</b>
                        </span>
                      </span>
                    </Link>
                    <button
                      type="button"
                      className="acct-pill"
                      disabled={againBusy === o.id}
                      aria-label={t("สั่งอีก {0}", { 0: o.shop_name })}
                      onClick={() => again(o.id)}
                    >
                      <AcctIcon name="refresh" size={15} />
                      {t("สั่งอีก")}
                    </button>
                  </li>
                ))}
              </ul>
              <Link href="/account/history" className="acct-more">
                {orderCount ? t("ดูประวัติทั้งหมด {0} ออเดอร์", { 0: orderCount }) : t("ดูประวัติทั้งหมด")}
                <AcctIcon name="chevron" size={16} />
              </Link>
            </div>
            <ErrorBox message={againError} />
          </section>
        )}

        <section aria-labelledby="acct-mine">
          <AcctSection id="acct-mine">{t("ของฉัน")}</AcctSection>
          <div className="acct-card">
            <AcctRow icon="heart" label={t("ร้านและเมนูโปรด")} value={counts.favorites != null ? String(counts.favorites) : null} href="/account/favorites" />
            <AcctRow icon="pin" label={t("ที่อยู่ที่บันทึกไว้")} value={counts.addresses != null ? String(counts.addresses) : null} href="/account/addresses" />
            <AcctRow
              icon="ticket"
              label={t("โค้ดส่วนลดของฉัน")}
              value={counts.codes != null ? t("{0} ใช้ได้", { 0: counts.codes }) : null}
              href="/account/codes"
            />
            <AcctRow
              icon="star"
              label={t("รีวิวของฉัน")}
              value={
                counts.reviews ? (
                  <span className="acct-badge">
                    <span aria-hidden="true">{counts.reviews}</span>
                    <span className="sr-only">{t("รอรีวิว {0}", { 0: counts.reviews })}</span>
                  </span>
                ) : null
              }
              href="/account/reviews"
            />
            <AcctRow icon="bowl" label={t("ข้อมูลการกิน")} value={counts.diet ?? null} href="/account/diet" />
          </div>
        </section>

        {invite?.enabled && (
          <Link href="/account/invite" className="acct-invite">
            <span className="acct-invite-ic" aria-hidden="true">
              <AcctIcon name="gift" />
            </span>
            <span className="acct-row-text">
              <strong>{t("ชวนเพื่อนมาสั่ง ได้ส่วนลดทั้งคู่")}</strong>
              <span className="acct-invite-sub">{t("โค้ดของคุณ {0} · ชวนแล้ว {1} คน", { 0: invite.code, 1: invite.invited_count })}</span>
            </span>
            <AcctIcon name="chevron" size={16} />
          </Link>
        )}

        {realUser && (
          <section aria-labelledby="acct-pay">
            <AcctSection id="acct-pay">{t("การจ่ายเงิน")}</AcctSection>
            <div className="acct-card">
              <AcctRow icon="receipt" label={t("ประวัติการจ่าย")} href="/account/payments" />
              {refundAcct && (
                <div className="acct-row static">
                  <AcctIcon name="wallet" />
                  <span className="acct-row-text">
                    <span>{t("บัญชีรับเงินคืนที่บันทึกไว้")}</span>
                    <span className="acct-row-sub">
                      {refundAcct.channel === "bank" ? `${t("บัญชีธนาคาร")} · ${t(refundAcct.bank ?? "")}` : t("พร้อมเพย์")} {refundAcct.account_hint}
                    </span>
                    <span className="acct-row-sub">{t("เข้ารหัสไว้ ใช้เติมตอนขอเงินคืน")}</span>
                  </span>
                  <button type="button" className="btn sm" disabled={acctBusy} onClick={removeRefundAcct}>
                    {t("ลบ")}
                  </button>
                </div>
              )}
            </div>
            <ErrorBox message={acctError} />
          </section>
        )}

        <section aria-labelledby="acct-shop">
          <AcctSection id="acct-shop">{t("ร้านค้า")}</AcctSection>
          <div className="acct-card">
            {me.staff ? (
              <AcctRow icon="store" label={t("ร้านที่ทำงาน · {0}", { 0: me.staff.name })} href="/shop" />
            ) : (
              <>
                <AcctRow icon="store" label={me.shop ? t("ร้านของฉัน · {0}", { 0: me.shop.name }) : t("สมัครเปิดร้าน")} href="/shop" />
                {!me.shop && <AcctRow icon="team" label={t("เข้าร่วมร้าน (พนักงาน)")} href="/shop/join" />}
              </>
            )}
            {user.role === "admin" && <AcctRow icon="key" label={t("แอปเจ้าของเว็บ")} href="/admin" />}
          </div>
        </section>

        <div className="acct-card">
          <AcctRow icon="gear" label={t("ตั้งค่า")} sub={t("แจ้งเตือน · ภาษา · บัญชีที่เชื่อม · ร้านที่บล็อก")} href="/account/settings" />
        </div>

        <section aria-labelledby="acct-help">
          <AcctSection id="acct-help">{t("ช่วยเหลือและความปลอดภัย")}</AcctSection>
          <div className="acct-card">
            <AcctRow icon="warn" label={t("แจ้งปัญหาออเดอร์")} href={problemOrder ? `/o/${problemOrder.id}/problem` : "/orders"} />
            <AcctRow
              icon="help"
              label={t("ติดต่อและช่วยเหลือ")}
              sub={TEAM_CONTACT}
              href={`mailto:${TEAM_CONTACT}?subject=${encodeURIComponent(t("ติดต่อทีมงาน กินแถวนี้"))}`}
            />
          </div>
        </section>

        <div className="acct-card">
          <AcctRow label={user.is_demo ? t("ออกจากโหมดทดลอง") : t("ออกจากระบบ")} onClick={askLogout} danger />
          {!user.is_demo && <AcctRow label={t("ลบบัญชี")} href="/account/delete" danger />}
        </div>

        <p className="acct-foot">
          {t("กินแถวนี้ · เวอร์ชันเว็บ")}
          {!user.is_demo && (
            <>
              <br />
              {t("ลบบัญชีแล้วกู้คืนไม่ได้ ประวัติที่ร้านต้องใช้จะเก็บแบบไม่ระบุชื่อ")}
            </>
          )}
        </p>
        <details className="small muted acct-credits">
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
            <span style={{ fontSize: 14, color: "var(--ink-2)", lineHeight: 1.6 }}>
              {t("ออเดอร์ ประวัติ และร้านโปรดยังอยู่ในบัญชี เข้าใหม่เมื่อไหร่ก็เห็นเหมือนเดิม")}
            </span>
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
