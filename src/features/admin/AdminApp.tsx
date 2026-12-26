import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api.ts";
import { Link, match } from "@/app/router.tsx";
import { useSession } from "@/app/session.tsx";
import { ErrorBox, Loading } from "@/components/ui.tsx";
import { AdminDenied, AdminLogin } from "@/features/auth/AdminEntry.tsx";
import DisputesPage from "./pages/DisputesPage.tsx";
import DisputeDetailPage from "./pages/DisputeDetailPage.tsx";
import BillingPage from "./pages/BillingPage.tsx";
import BannersPage from "./pages/BannersPage.tsx";
import CodesPage from "./pages/CodesPage.tsx";
import SupportPage from "./pages/SupportPage.tsx";
import HelpPage from "./pages/HelpPage.tsx";
import AuditPage from "./pages/AuditPage.tsx";
import UsersPage from "./pages/UsersPage.tsx";
import ShopsPage from "./pages/ShopsPage.tsx";
import OrderLookupPage from "./pages/OrderLookupPage.tsx";
import AllShopsPage from "./pages/AllShopsPage.tsx";
import AlertsPage from "./pages/AlertsPage.tsx";
import AdminsPage from "./pages/AdminsPage.tsx";
import SystemPage from "./pages/SystemPage.tsx";
import PlacesPage from "./pages/PlacesPage.tsx";
import BroadcastPage from "./pages/BroadcastPage.tsx";
import PostsPage from "./pages/PostsPage.tsx";
import PostEditorPage from "./pages/PostEditorPage.tsx";
import InvitePage from "./pages/InvitePage.tsx";
import PaybackPage from "./pages/PaybackPage.tsx";
import ProblemsPage from "./pages/ProblemsPage.tsx";
import { AdminLayout, PageHead, type AdminNavGroup, type AdminNavItem } from "./components/AdminLayout.tsx";
import { LaunchCard, TodoCard, type LaunchItem, type Todo } from "./components/Overview.tsx";
import { CustomerStats, type CustomerStatsData } from "./components/CustomerStats.tsx";
import { locale, t } from "@/lib/i18n.ts";
import { replay, useCountUp, usePrevious } from "@/lib/motion.tsx";

type Stats = Record<string, number>;
type Month = {
  month: string;
  orders_month: number;
  fee_estimate: number;
  ad_tokens_month: number;
  tiers: { tier: number; min: number; max: number | null; fee: number; shops: number }[];
  first_month: number;
  free_shops?: number;
};

export default function AdminApp({ path }: { path: string }) {
  const { me } = useSession();
  const [stats, setStats] = useState<Stats | null>(null);
  const [month, setMonth] = useState<Month | null>(null);
  const [todo, setTodo] = useState<{ todo: Todo; launch: LaunchItem[]; now: number } | null>(null);
  const [customers, setCustomers] = useState<CustomerStatsData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [spinning, setSpinning] = useState(false);
  const allowed = me?.user?.role === "admin" || !!me?.demo_admin;

  const load = useCallback(async () => {
    try {
      const [s, d] = await Promise.all([
        api<{ stats: Stats; month?: Month }>("/admin/stats"),
        api<{ todo: Todo; launch: LaunchItem[]; now: number }>("/admin/todo"),
      ]);
      setStats(s.stats);
      setMonth(s.month ?? null);
      setTodo(d);
      setError(null);
      // สถิติลูกค้าโหลดแยก ไม่ให้หน้าภาพรวมรอ
      api<{ customers: CustomerStatsData }>("/admin/customers/stats")
        .then((r) => setCustomers(r.customers))
        .catch(() => {});
    } catch (e: any) {
      setError(e.message);
    }
  }, []);

  // ตัวเลขในแถบซ้ายอัปเดตเมื่อเปลี่ยนหน้า (หลังอนุมัติ/ตัดสินแล้วเลขลดลง)
  useEffect(() => {
    if (allowed) load();
  }, [allowed, load, path]);

  if (!me) return <Loading />;
  if (!me.user) return <AdminLogin />;
  if (me.admin_reauth) return <AdminLogin reauth />;
  if (!allowed) return <AdminDenied />;

  const help = match("/admin/help/:id", path);
  const dispute = match("/admin/disputes/:id", path);
  const problem = match("/admin/problems/:id", path);
  const post = match("/admin/posts/:id", path);
  const n = (k: string) => stats?.[k] ?? 0;
  const HOME: AdminNavItem = ["/admin", t("ภาพรวม")];
  const GROUPS: AdminNavGroup[] = [
    {
      id: "review",
      label: t("งานรอตรวจ"),
      icon: "check",
      items: [
        ["/admin/shops", t("ร้านรออนุมัติ"), n("shops_pending"), "warn"],
        ["/admin/banners", t("แบนเนอร์โฆษณา"), n("banners_pending"), "warn"],
        ["/admin/topups", t("สลิปเติม Token"), n("topups_pending"), "warn"],
      ],
    },
    {
      id: "disputes",
      label: t("ข้อพิพาทและเงินคืน"),
      icon: "scale",
      items: [
        ["/admin/disputes", t("เรื่องร้องเรียนและธง"), n("disputes_open"), "hot"],
        ["/admin/problems", t("ร้านไม่ตอบเกิน 24 ชม."), n("problems_waiting"), "hot"],
      ],
    },
    {
      id: "support",
      label: t("ซัพพอร์ตและผู้ใช้"),
      icon: "chat",
      items: [
        ["/admin/support", t("กล่องซัพพอร์ต"), n("support_unread"), "warn"],
        ["/admin/orders", t("ค้นหาออเดอร์")],
        ["/admin/all-shops", t("ร้านทั้งหมด")],
        ["/admin/users", t("ผู้ใช้และธง")],
      ],
    },
    {
      id: "news",
      label: t("สื่อสาร"),
      icon: "bell",
      items: [
        ["/admin/posts", t("โพสต์เว็บกลาง")],
        ["/admin/broadcast", t("ประกาศถึงผู้ใช้")],
      ],
    },
    {
      id: "money",
      label: t("รายได้และโฆษณา"),
      icon: "coin",
      items: [
        ["/admin/billing", t("ค่าบริการและ Token"), n("bills_pending"), "warn"],
        ["/admin/codes", t("โค้ดส่วนลด")],
        ["/admin/invite", t("ชวนเพื่อน")],
        ["/admin/payback", t("โอนคืนส่วนลดให้ร้าน"), n("payback_shops"), "warn"],
      ],
    },
    {
      id: "system",
      label: t("ระบบ"),
      icon: "gear",
      items: [
        ["/admin/system", t("สถานะระบบ")],
        ["/admin/places", t("สถานที่รอบ มจพ.")],
        ["/admin/audit", t("บันทึกการกระทำ")],
        ["/admin/admins", t("สิทธิ์แอดมิน")],
        ["/admin/settings", t("บัญชีรับเงินและการตั้งค่า")],
      ],
    },
  ];
  const active = help ? "/admin/support" : dispute ? "/admin/disputes" : problem ? "/admin/problems" : post ? "/admin/posts" : path;

  return (
    <AdminLayout home={HOME} groups={GROUPS} active={active} alerts="/admin/alerts">
      {help ? (
        <HelpPage shopId={help.id} />
      ) : dispute ? (
        <DisputeDetailPage id={dispute.id} />
      ) : problem ? (
        <ProblemsPage id={problem.id} />
      ) : path === "/admin/problems" ? (
        <ProblemsPage />
      ) : path === "/admin/invite" ? (
        <InvitePage />
      ) : path === "/admin/payback" ? (
        <PaybackPage />
      ) : path === "/admin/shops" ? (
        <ShopsPage />
      ) : path === "/admin/disputes" ? (
        <DisputesPage />
      ) : path === "/admin/users" ? (
        <UsersPage />
      ) : path === "/admin/billing" ? (
        <BillingPage view="billing" />
      ) : path === "/admin/topups" ? (
        <BillingPage view="topups" />
      ) : path === "/admin/settings" ? (
        <BillingPage view="settings" />
      ) : path === "/admin/banners" ? (
        <BannersPage />
      ) : path === "/admin/support" ? (
        <SupportPage />
      ) : path === "/admin/codes" ? (
        <CodesPage />
      ) : path === "/admin/audit" ? (
        <AuditPage />
      ) : path === "/admin/all-shops" ? (
        <AllShopsPage />
      ) : path === "/admin/orders" ? (
        <OrderLookupPage />
      ) : path === "/admin/alerts" ? (
        <AlertsPage />
      ) : path === "/admin/admins" ? (
        <AdminsPage />
      ) : path === "/admin/system" ? (
        <SystemPage />
      ) : path === "/admin/places" ? (
        <PlacesPage />
      ) : post ? (
        <PostEditorPage key={post.id} id={post.id} />
      ) : path === "/admin/posts" ? (
        <PostsPage />
      ) : path === "/admin/broadcast" ? (
        <BroadcastPage />
      ) : (
        overview()
      )}
    </AdminLayout>
  );

  function overview() {
    const baht = (v: number) => v.toLocaleString(locale());
    const d = todo?.todo;
    const waiting = d
      ? d.shops_pending + d.disputes_open + d.refunds_overdue + d.topups_pending + (d.bills_pending ?? 0) + d.banners_pending + d.support_unread
      : null;
    const STATS: [string, number | undefined, string?][] = [
      [t("ร้านที่เปิดใช้งาน"), stats?.shops_active],
      [t("ออเดอร์เดือนนี้"), month?.orders_month],
      [t("รายได้ค่าบริการ (ประมาณ)"), month?.fee_estimate, "฿"],
      [t("Token ที่ใช้กับโฆษณา"), month?.ad_tokens_month],
    ];
    return (
      <>
        <PageHead
          title={
            <span className="adm-title">
              {t("ภาพรวมแพลตฟอร์ม")}
              <span className="adm-aside">
                {new Date().toLocaleDateString(locale(), { weekday: "long", day: "numeric", month: "long" })}
                {waiting != null && " · " + (waiting ? t("มีงานรอคุณ {0} เรื่อง", { 0: waiting }) : t("ไม่มีงานค้าง"))}
              </span>
            </span>
          }
        >
          <button
            className="btn sm"
            disabled={spinning}
            onClick={async () => {
              setSpinning(true);
              await Promise.all([load(), new Promise((r) => setTimeout(r, 600))]);
              setSpinning(false);
            }}
          >
            <svg
              className={spinning ? "an-spin" : undefined}
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              aria-hidden="true"
            >
              <path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7" />
            </svg>
            {t("รีเฟรช")}
          </button>
        </PageHead>
        <ErrorBox message={error} />
        {todo && <LaunchCard items={todo.launch} />}
        <div className="adm-stats">
          {STATS.map(([label, v, unit]) => (
            <div key={label} className="adm-stat">
              <div className="k">{label}</div>
              <div className="v">
                {v != null ? <StatNum value={v} /> : "–"}
                {v != null && unit}
              </div>
            </div>
          ))}
        </div>
        {customers && <CustomerStats c={customers} />}
        <div className="adm-two">
          {todo ? <TodoCard todo={todo.todo} now={todo.now} /> : <Loading />}
          <section className="adm-card tight" aria-labelledby="tiers-h">
            <h2 id="tiers-h">{t("ค่าบริการตามขั้น (เดือนนี้)")}</h2>
            <div style={{ overflowX: "auto" }}>
              <table className="adm-tbl plain">
                <thead>
                  <tr>
                    <th>{t("ออเดอร์ต่อเดือน")}</th>
                    <th>{t("ค่าบริการ")}</th>
                    <th className="r">{t("จำนวนร้าน")}</th>
                  </tr>
                </thead>
                <tbody>
                  {month?.free_shops ? (
                    <tr>
                      <td>{t("ช่วงใช้ฟรี")}</td>
                      <td>{t("ฟรี")}</td>
                      <td className="r">{baht(month.free_shops)}</td>
                    </tr>
                  ) : null}
                  {month?.first_month ? (
                    <tr>
                      <td>{t("ร้านใหม่ (เดือนแรก)")}</td>
                      <td>100฿</td>
                      <td className="r">{baht(month.first_month)}</td>
                    </tr>
                  ) : null}
                  {month?.tiers.map((x) => (
                    <tr key={x.tier}>
                      <td>{x.max == null ? t("{0} ขึ้นไป", { 0: baht(x.min - 1) }) : `${baht(x.min)}–${baht(x.max)}`}</td>
                      <td>{baht(x.fee)}฿</td>
                      <td className="r">{baht(x.shops)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!month && <Loading />}
            </div>
            <span className="adm-help">
              {t("นับจากออเดอร์สำเร็จของเดือนนี้ ออกบิลวันที่ 1 ของเดือนถัดไป")} · <Link href="/admin/billing">{t("ดูบิลค่าบริการ")}</Link>
            </span>
          </section>
        </div>
      </>
    );
  }
}

/** ตัวเลขสรุป: นับขึ้นจาก 0 ใน 700ms ตอนเปิดหน้า · รีเฟรชแล้วค่าเปลี่ยน ไฮไลต์ 1.6s */
function StatNum({ value }: { value: number }) {
  const shown = useCountUp(value, 700, true);
  const ref = useRef<HTMLSpanElement>(null);
  const prev = usePrevious(value);
  useEffect(() => {
    if (prev != null && prev !== value) replay(ref.current?.closest(".adm-stat"), "flash");
  }, [value]);
  return <span ref={ref}>{(shown ?? value).toLocaleString(locale())}</span>;
}
