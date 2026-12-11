import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api.ts";
import { Link } from "@/app/router.tsx";
import { useSession } from "@/app/session.tsx";
import { ErrorBox, Loading } from "@/components/ui.tsx";
import { DeskLayout } from "@/features/shop/ShopApp.tsx";
import { AdminDenied, AdminLogin } from "@/features/auth/AdminEntry.tsx";
import DisputesPage from "./pages/DisputesPage.tsx";
import BillingPage from "./pages/BillingPage.tsx";
import CodesPage from "./pages/CodesPage.tsx";
import SupportPage from "./pages/SupportPage.tsx";
import HelpPage from "./pages/HelpPage.tsx";
import AuditPage from "./pages/AuditPage.tsx";
import UsersPage from "./pages/UsersPage.tsx";
import OrderLookupPage from "./pages/OrderLookupPage.tsx";
import AlertsPage from "./pages/AlertsPage.tsx";
import AdminsPage from "./pages/AdminsPage.tsx";
import { LaunchCard, TodoCard, type LaunchItem, type Todo } from "./components/Overview.tsx";
import { match } from "@/app/router.tsx";
import { t } from "@/lib/i18n.ts";
import { reducedMotion, replay, toast, useCountUp, usePrevious } from "@/lib/motion.tsx";

type PendingShop = {
  id: string;
  name: string;
  description: string;
  phone: string;
  lat: number | null;
  lng: number | null;
  owner_email: string;
  owner_name: string;
  menu_count: number;
  accept_pickup: number;
  accept_delivery: number;
  accept_dinein: number;
  created_at: number;
};

export default function AdminApp({ path }: { path: string }) {
  const { me } = useSession();
  const [stats, setStats] = useState<Record<string, number> | null>(null);
  const [shops, setShops] = useState<PendingShop[] | null>(null);
  const [todo, setTodo] = useState<{ todo: Todo; launch: LaunchItem[]; now: number } | null>(null);
  const [note, setNote] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [leaving, setLeaving] = useState<Record<string, true>>({});
  const [spinning, setSpinning] = useState(false);

  const load = useCallback(async () => {
    try {
      const [s, p, d] = await Promise.all([
        api<{ stats: Record<string, number> }>("/admin/stats"),
        api<{ shops: PendingShop[] }>("/admin/shops?status=pending"),
        api<{ todo: Todo; launch: LaunchItem[]; now: number }>("/admin/todo"),
      ]);
      setStats(s.stats);
      setShops(p.shops);
      setTodo(d);
    } catch (e: any) {
      setError(e.message);
    }
  }, []);

  useEffect(() => {
    if (me?.user?.role === "admin" || me?.demo_admin) load();
  }, [me, load]);

  if (!me) return <Loading />;
  if (!me.user) return <AdminLogin />;
  if (me.admin_reauth) return <AdminLogin reauth />;
  if (me.user.role !== "admin" && !me.demo_admin) return <AdminDenied />;

  async function decide(id: string, decision: "approve" | "changes" | "reject") {
    try {
      await api(`/admin/shops/${id}/decision`, { method: "POST", json: { decision, note: note[id] ?? "" } });
      const name = shops?.find((x) => x.id === id)?.name ?? "";
      // การ์ดเลื่อนออกทางขวา 200ms แล้วขึ้นข้อความยืนยัน
      setLeaving((m) => ({ ...m, [id]: true }));
      await new Promise((r) => setTimeout(r, reducedMotion() ? 120 : 200));
      await load();
      toast(
        decision === "approve"
          ? t("อนุมัติร้าน {0} แล้ว", { 0: name })
          : decision === "changes"
            ? t("ส่งคำขอแก้ไขถึงร้าน {0} แล้ว", { 0: name })
            : t("ไม่อนุมัติร้าน {0} แล้ว", { 0: name })
      );
    } catch (e: any) {
      setError(e.message);
    }
  }

  const help = match("/admin/help/:id", path);
  const STATS: [string, string][] = [
    ["shops_active", t("ร้านที่อนุมัติแล้ว")],
    ["shops_pending", t("ร้านรออนุมัติ")],
    ["orders_paid", t("ออเดอร์ที่จ่ายแล้ว")],
    ["orders_completed", t("ออเดอร์สำเร็จ")],
    ["refunds_open", t("เรื่องคืนเงินค้าง")],
    ["disputes_open", t("เรื่องร้องเรียนรอตัดสิน")],
    ["users", t("ลูกค้าทั้งหมด")],
  ];

  return (
    <DeskLayout
      title={t("เจ้าของเว็บ")}
      sub={t("เจ้าของเว็บ")}
      nav={[
        ["/admin", t("ภาพรวม + อนุมัติร้าน")],
        ["/admin/disputes", t("เรื่องร้องเรียนและธง{0}", { 0: stats?.disputes_open ? ` (${stats.disputes_open})` : "" })],
        ["/admin/users", t("ผู้ใช้และธง")],
        [
          "/admin/billing",
          t("Token และค่าแพลตฟอร์ม{0}", {
            0: (stats?.topups_pending ?? 0) + (stats?.banners_pending ?? 0) ? ` (${(stats?.topups_pending ?? 0) + (stats?.banners_pending ?? 0)})` : "",
          }),
        ],
        ["/admin/support", t("กล่องซัพพอร์ต{0}", { 0: stats?.support_unread ? ` (${stats.support_unread})` : "" })],
        ["/admin/orders", t("ค้นหาออเดอร์")],
        ["/admin/codes", t("โค้ดส่วนลด")],
        ["/admin/audit", t("บันทึกการกระทำ")],
        ["/admin/alerts", t("การแจ้งเตือน")],
        ["/admin/admins", t("สิทธิ์แอดมิน")],
      ]}
      path={help ? "/admin/support" : path}
      lang
    >
      {help ? (
        <HelpPage shopId={help.id} />
      ) : path === "/admin/disputes" ? (
        <DisputesPage />
      ) : path === "/admin/users" ? (
        <UsersPage />
      ) : path === "/admin/billing" ? (
        <BillingPage />
      ) : path === "/admin/support" ? (
        <SupportPage />
      ) : path === "/admin/codes" ? (
        <CodesPage />
      ) : path === "/admin/audit" ? (
        <AuditPage />
      ) : path === "/admin/orders" ? (
        <OrderLookupPage />
      ) : path === "/admin/alerts" ? (
        <AlertsPage />
      ) : path === "/admin/admins" ? (
        <AdminsPage />
      ) : (
        overview()
      )}
    </DeskLayout>
  );

  function overview() {
    return (
      <>
        <div className="row between">
          <h1 style={{ fontSize: 26 }}>{t("ภาพรวมแพลตฟอร์ม")}</h1>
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
        </div>
        <ErrorBox message={error} />
        {todo && <LaunchCard items={todo.launch} />}
        {todo && <TodoCard todo={todo.todo} now={todo.now} />}
        <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 12 }}>
          {STATS.map(([k, label]) => (
            <div key={k} className="stat">
              <div className="small muted">{label}</div>
              <div className="v">{stats ? <StatNum value={stats[k] ?? 0} /> : "–"}</div>
            </div>
          ))}
        </div>
        <h2 id="pending">{t("ร้านรออนุมัติ")}</h2>
        {!shops && <Loading />}
        {shops?.length === 0 && <div className="empty">{t("ไม่มีร้านรออนุมัติ")}</div>}
        <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))" }}>
          {shops?.map((s) => (
            <section key={s.id} className={`card stack${leaving[s.id] ? " an-out-right" : ""}`}>
              <h2>{s.name}</h2>
              <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: 10 }}>
                <div>
                  <div className="small muted">{t("เจ้าของ")}</div>
                  {s.owner_name} · {s.owner_email}
                </div>
                <div>
                  <div className="small muted">{t("เบอร์โทร")}</div>
                  {s.phone || "-"}
                </div>
                <div>
                  <div className="small muted">{t("เมนูที่ลงไว้")}</div>
                  {s.menu_count} {t("รายการ")}
                </div>
                <div>
                  <div className="small muted">{t("ตำแหน่งร้าน")}</div>
                  {s.lat != null ? (
                    <a href={`https://www.google.com/maps?q=${s.lat},${s.lng}`} target="_blank" rel="noreferrer">
                      {t("ดูแผนที่")}
                    </a>
                  ) : (
                    t("ยังไม่ตั้ง")
                  )}
                </div>
              </div>
              <div className="notice">{t("เช็กก่อนอนุมัติ: ชื่อบัญชีพร้อมเพย์ตรงกับเจ้าของร้าน · ตำแหน่งอยู่แถว มจพ · เมนูและราคาครบ")}</div>
              <label className="field">
                {t("หมายเหตุถึงร้าน (ถ้าขอแก้ไข)")}
                <input className="input" value={note[s.id] ?? ""} onChange={(e) => setNote({ ...note, [s.id]: e.target.value })} />
              </label>
              <div className="row wrap">
                <button className="btn primary" onClick={() => decide(s.id, "approve")}>
                  {t("อนุมัติร้าน")}
                </button>
                <button className="btn" onClick={() => decide(s.id, "changes")}>
                  {t("ขอให้แก้ไข")}
                </button>
                <button className="btn danger" onClick={() => decide(s.id, "reject")}>
                  {t("ไม่อนุมัติ")}
                </button>
              </div>
            </section>
          ))}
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
    if (prev != null && prev !== value) replay(ref.current?.closest(".stat"), "flash");
  }, [value]);
  return <span ref={ref}>{(shown ?? value).toLocaleString("th-TH")}</span>;
}
