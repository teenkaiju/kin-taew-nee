import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api.ts";
import { match } from "@/app/router.tsx";
import { useSession } from "@/app/session.tsx";
import { Loading } from "./components/Skeleton.tsx";
import { AdminDenied, AdminLogin } from "@/features/auth/AdminEntry.tsx";
import DisputesPage from "./pages/DisputesPage.tsx";
import DisputeDetailPage from "./pages/DisputeDetailPage.tsx";
import BillingPage from "./pages/BillingPage.tsx";
import BannersPage from "./pages/BannersPage.tsx";
import CodesHub from "./pages/CodesHub.tsx";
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
import TokenPromoPage from "./pages/TokenPromoPage.tsx";
import PaybackPage from "./pages/PaybackPage.tsx";
import ProblemsPage from "./pages/ProblemsPage.tsx";
import TodayPage from "./pages/TodayPage.tsx";
import DonePage from "./pages/DonePage.tsx";
import NumbersPage, { type Month } from "./pages/NumbersPage.tsx";
import SearchPage from "./pages/SearchPage.tsx";
import MorePage from "./pages/MorePage.tsx";
import ShopDetailPage from "./pages/ShopDetailPage.tsx";
import { AdminLayout, type Counts } from "./components/AdminLayout.tsx";
import type { LaunchItem, Todo } from "./components/Overview.tsx";
import { SECTIONS } from "./lib/sections.ts";
import type { Task } from "./lib/tasks.ts";
import { usePolling } from "@/lib/polling.ts";
import { locale, t } from "@/lib/i18n.ts";

type Stats = Record<string, number>;

export default function AdminApp({ path }: { path: string }) {
  const { me } = useSession();
  const [stats, setStats] = useState<Stats | null>(null);
  const [month, setMonth] = useState<Month | null>(null);
  const [todo, setTodo] = useState<{ todo: Todo; launch: LaunchItem[]; now: number } | null>(null);
  const [tasks, setTasks] = useState<Task[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const allowed = me?.user?.role === "admin" || !!me?.demo_admin;

  const load = useCallback(async () => {
    try {
      const [s, d, w] = await Promise.all([
        api<{ stats: Stats; month?: Month }>("/admin/stats"),
        api<{ todo: Todo; launch: LaunchItem[]; now: number }>("/admin/todo"),
        api<{ tasks: Task[] }>("/admin/tasks"),
      ]);
      setStats(s.stats);
      setMonth(s.month ?? null);
      setTodo(d);
      setTasks(w.tasks);
      setError(null);
    } catch (e: any) {
      setError(e.message);
    }
  }, []);

  // ตัวเลขในเมนูอัปเดตเมื่อเปลี่ยนหน้า (หลังอนุมัติ/ตัดสินแล้วเลขลดลง) และทุก 1 นาที
  useEffect(() => {
    if (allowed) load();
  }, [allowed, load, path]);
  usePolling(load, 60000, allowed);

  if (!me) return <Loading />;
  if (!me.user) return <AdminLogin />;
  if (me.admin_reauth) return <AdminLogin reauth />;
  if (!allowed) return <AdminDenied />;

  const help = match("/admin/help/:id", path);
  const shop = match("/admin/shop/:id", path);
  const dispute = match("/admin/disputes/:id", path);
  const problem = match("/admin/problems/:id", path);
  const post = match("/admin/posts/:id", path);
  const n = (k: string) => stats?.[k] ?? 0;
  const counts: Counts = {
    today: tasks?.length ?? 0,
    chat: n("support_unread"),
    // เรื่องเดียวในหมวดเงินที่ไม่อยู่ในงานที่รอ: รอบโอนคืนส่วนลดประจำวัน
    money: n("payback_shops"),
    "/admin": tasks?.length ?? 0,
    "/admin/shops": n("shops_pending"),
    "/admin/disputes": n("disputes_open"),
    "/admin/problems": n("problems_waiting"),
    "/admin/billing": n("bills_pending"),
    "/admin/topups": n("topups_pending"),
    "/admin/banners": n("banners_pending"),
    "/admin/payback": n("payback_shops"),
  };
  const bare = !!(help || shop || dispute || problem || post) || path === "/admin/search" || path === "/admin/more" || path === "/admin/token-promo";
  const today = path === "/admin" || path === "/admin/done" || path === "/admin/numbers";

  return (
    <AdminLayout
      sections={SECTIONS}
      path={path}
      counts={counts}
      bare={bare}
      aside={
        today && (
          <span className="adm-muted">
            {new Date().toLocaleDateString(locale(), { weekday: "long", day: "numeric", month: "long" })}
            {stats && ` · ${t("{n} ร้านเปิดใช้งาน", { n: n("shops_active") })}`}
          </span>
        )
      }
    >
      {help ? (
        <HelpPage key={help.id} shopId={help.id} />
      ) : shop ? (
        <ShopDetailPage key={shop.id} id={shop.id} />
      ) : dispute ? (
        <DisputeDetailPage id={dispute.id} />
      ) : problem ? (
        <ProblemsPage id={problem.id} />
      ) : post ? (
        <PostEditorPage key={post.id} id={post.id} />
      ) : (
        page()
      )}
    </AdminLayout>
  );

  function page() {
    switch (path) {
      case "/admin/done":
        return <DonePage />;
      case "/admin/numbers":
        return <NumbersPage stats={stats} month={month} launch={todo?.launch ?? null} />;
      case "/admin/search":
        return <SearchPage />;
      case "/admin/more":
        return <MorePage counts={counts} />;
      case "/admin/support":
        return <SupportPage />;
      case "/admin/all-shops":
        return <AllShopsPage />;
      case "/admin/shops":
        return <ShopsPage />;
      case "/admin/users":
        return <UsersPage />;
      case "/admin/orders":
        return <OrderLookupPage />;
      case "/admin/disputes":
        return <DisputesPage />;
      case "/admin/problems":
        return <ProblemsPage />;
      case "/admin/billing":
        return <BillingPage view="billing" />;
      case "/admin/topups":
        return <BillingPage view="topups" />;
      case "/admin/token-promo":
        return <TokenPromoPage />;
      case "/admin/codes":
        return <CodesHub />;
      case "/admin/invite":
        return (
          <>
            <InvitePage />
            <BillingPage view="referral" />
          </>
        );
      case "/admin/banners":
        return <BannersPage />;
      case "/admin/payback":
        return <PaybackPage />;
      case "/admin/posts":
        return <PostsPage />;
      case "/admin/broadcast":
        return <BroadcastPage />;
      case "/admin/settings":
        return <BillingPage view="settings" />;
      case "/admin/system":
        return <SystemPage />;
      case "/admin/places":
        return <PlacesPage />;
      case "/admin/admins":
        return <AdminsPage />;
      case "/admin/alerts":
        return <AlertsPage />;
      case "/admin/audit":
        return <AuditPage />;
      default:
        return <TodayPage tasks={tasks} todo={todo?.todo ?? null} now={todo?.now ?? Date.now() / 1000} error={error} reload={load} />;
    }
  }
}
