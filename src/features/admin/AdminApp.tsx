import "@/styles/shop.css";
import "@/styles/admin.css";
import { useCallback, useEffect, useRef, useState } from "react";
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
import BanksPage from "./pages/BanksPage.tsx";
import BroadcastPage from "./pages/BroadcastPage.tsx";
import PostsPage from "./pages/PostsPage.tsx";
import PostEditorPage from "./pages/PostEditorPage.tsx";
import PopupsPage from "./pages/PopupsPage.tsx";
import PopupEditPage from "./pages/PopupEditPage.tsx";
import PinPage from "./pages/PinPage.tsx";
import GroupsPage from "./pages/GroupsPage.tsx";
import GroupEditPage from "./pages/GroupEditPage.tsx";
import InvitePage from "./pages/InvitePage.tsx";
import TokenPromoPage from "./pages/TokenPromoPage.tsx";
import SlipsPage from "./pages/SlipsPage.tsx";
import MoneyPage from "./pages/MoneyPage.tsx";
import ReviewsPage from "./pages/ReviewsPage.tsx";
import AdPage from "./pages/AdPage.tsx";
import CodePage from "./pages/CodePage.tsx";
import BillDetailPage from "./pages/BillDetailPage.tsx";
import PaybackPage from "./pages/PaybackPage.tsx";
import ProblemsPage from "./pages/ProblemsPage.tsx";
import TodayPage from "./pages/TodayPage.tsx";
import DonePage from "./pages/DonePage.tsx";
import NumbersPage, { type Month, type Pulse } from "./pages/NumbersPage.tsx";
import SearchPage from "./pages/SearchPage.tsx";
import MorePage from "./pages/MorePage.tsx";
import ShopDetailPage from "./pages/ShopDetailPage.tsx";
import { AdminLayout, type Counts } from "./components/AdminLayout.tsx";
import type { LaunchItem, Todo } from "./components/Overview.tsx";
import { SECTIONS } from "./lib/sections.ts";
import type { Task } from "./lib/tasks.ts";
import { useChatSocket } from "@/lib/chat-socket.ts";
import { INBOX_EVENT } from "./lib/inbox.ts";
import { usePolling } from "@/lib/polling.ts";
import { locale, t } from "@/lib/i18n.ts";

type Stats = Record<string, number>;

export default function AdminApp({ path }: { path: string }) {
  const { me } = useSession();
  const [stats, setStats] = useState<Stats | null>(null);
  const [month, setMonth] = useState<Month | null>(null);
  const [todo, setTodo] = useState<{ todo: Todo; launch: LaunchItem[]; now: number } | null>(null);
  const [tasks, setTasks] = useState<Task[] | null>(null);
  const [pulse, setPulse] = useState<Pulse | null>(null);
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

  // คนออนไลน์และร้านที่เปิดอยู่: เฉพาะหมวดวันนี้
  const today = path === "/admin" || path === "/admin/done" || path === "/admin/numbers";
  const loadPulse = useCallback(() => {
    api<Pulse>("/admin/pulse")
      .then(setPulse)
      .catch(() => {});
  }, []);
  useEffect(() => {
    if (allowed && today) loadPulse();
  }, [allowed, today, loadPulse]);
  usePolling(loadPulse, 30_000, allowed && today);

  // ตัวเลขในเมนูอัปเดตเมื่อเปลี่ยนหน้า (หลังอนุมัติ/ตัดสินแล้วเลขลดลง) และทุก 1 นาที
  useEffect(() => {
    if (allowed) load();
  }, [allowed, load, path]);
  usePolling(load, 60000, allowed);

  // มีร้านหรือลูกค้าทักมา: รายการแชทขึ้นทันที ตัวเลขในเมนูตามมาในไม่กี่วินาที
  const late = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const inbox = useChatSocket("/admin/support-live/ws", allowed && !me?.demo_admin, (ev) => {
    if (ev.t !== "changed" && ev.t !== "seen") return;
    dispatchEvent(new Event(INBOX_EVENT));
    if (ev.t === "seen") return;
    clearTimeout(late.current);
    late.current = setTimeout(load, 1500);
  });
  useEffect(() => () => clearTimeout(late.current), []);
  // สายสดหลุด: ให้หน้าแชทดึงเองทุก 15 วินาทีไปก่อน
  usePolling(() => dispatchEvent(new Event(INBOX_EVENT)), 15_000, allowed && !inbox.connected, 30_000);

  if (!me) return <Loading />;
  if (!me.user) return <AdminLogin />;
  if (me.admin_reauth) return <AdminLogin reauth />;
  if (!allowed) return <AdminDenied />;

  const help = match("/admin/help/:id", path);
  const shop = match("/admin/shop/:id", path);
  const dispute = match("/admin/disputes/:id", path);
  const problem = match("/admin/problems/:id", path);
  const post = match("/admin/posts/:id", path);
  const popup = match("/admin/popups/:id", path);
  const group = match("/admin/groups/:id", path);
  const ad = match("/admin/ad/:kind/:id", path);
  const code = match("/admin/code/:id", path);
  const bill = match("/admin/bill/:id", path);
  const n = (k: string) => stats?.[k] ?? 0;
  const counts: Counts = {
    today: tasks?.length ?? 0,
    chat: n("support_unread"),
    // เรื่องเดียวในหมวดเงินที่ไม่อยู่ในงานที่รอ: รอบโอนคืนส่วนลดประจำวัน
    money: n("payback_shops"),
    "/admin": tasks?.length ?? 0,
    "/admin/shops": n("shops_pending"),
    "/admin/reviews": n("reviews_reported"),
    "/admin/disputes": n("cases_open"),
    "/admin/problems": n("problems_waiting"),
    "/admin/billing": n("bills_pending"),
    "/admin/topups": n("topups_pending"),
    "/admin/banners": n("banners_pending"),
    "/admin/payback": n("payback_shops"),
  };
  const bare =
    !!(help || shop || dispute || problem || post || popup || group || ad || code || bill) ||
    path === "/admin/search" ||
    path === "/admin/more" ||
    path === "/admin/token-promo";

  return (
    <AdminLayout
      sections={SECTIONS}
      path={path}
      counts={counts}
      bare={bare}
      aside={
        today && (
          <span className="adm-pulse">
            {/* ยังไม่มีตัวเลข: วางโครงเดียวกันไว้ก่อน ตัวเลขมาแล้วแถบไม่ขยับ */}
            <span>
              <strong>{pulse ? pulse.online.total.toLocaleString(locale()) : "–"}</strong> {t("คนออนไลน์")}
            </span>
            <span>
              <strong>{pulse ? pulse.shops.open.toLocaleString(locale()) : "–"}</strong> {t("ร้านเปิดอยู่")}
            </span>
            <span>
              <strong>{pulse ? pulse.orders_today.toLocaleString(locale()) : "–"}</strong> {t("ออเดอร์วันนี้")}
            </span>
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
      ) : ad ? (
        <AdPage key={path} kind={ad.kind} id={ad.id} />
      ) : code ? (
        <CodePage key={code.id} id={code.id} />
      ) : bill ? (
        <BillDetailPage key={bill.id} id={bill.id} />
      ) : post ? (
        <PostEditorPage key={post.id} id={post.id} />
      ) : popup ? (
        <PopupEditPage key={popup.id} id={popup.id} />
      ) : group ? (
        <GroupEditPage key={group.id} id={group.id} />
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
        return <NumbersPage pulse={pulse} month={month} launch={todo?.launch ?? null} />;
      case "/admin/popups":
        return <PopupsPage />;
      case "/admin/pin":
        return <PinPage />;
      case "/admin/groups":
        return <GroupsPage />;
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
      case "/admin/reviews":
        return <ReviewsPage />;
      case "/admin/money":
        return <MoneyPage payback={n("payback_shops")} />;
      case "/admin/billing":
        return <BillingPage view="billing" />;
      case "/admin/topups":
        return <BillingPage view="topups" />;
      case "/admin/slips":
        return <SlipsPage />;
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
      case "/admin/banks":
        return <BanksPage />;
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
