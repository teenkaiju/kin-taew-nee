import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api.ts";
import { Link } from "@/app/router.tsx";
import { useSession } from "@/app/session.tsx";
import { ErrorBox, Loading } from "@/components/ui.tsx";
import { DeskLayout } from "@/features/shop/ShopApp.tsx";
import DisputesPage from "./pages/DisputesPage.tsx";
import BillingPage from "./pages/BillingPage.tsx";

type PendingShop = {
  id: string;
  name: string;
  description: string;
  phone: string;
  promptpay_id: string;
  promptpay_name: string;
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
  const [note, setNote] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [s, p] = await Promise.all([api<{ stats: Record<string, number> }>("/admin/stats"), api<{ shops: PendingShop[] }>("/admin/shops?status=pending")]);
      setStats(s.stats);
      setShops(p.shops);
    } catch (e: any) {
      setError(e.message);
    }
  }, []);

  useEffect(() => {
    if (me?.user?.role === "admin") load();
  }, [me, load]);

  if (!me) return <Loading />;
  if (me.user?.role !== "admin")
    return (
      <div className="phone" style={{ padding: 24, justifyContent: "center", textAlign: "center", gap: 12 }}>
        <h1>สำหรับแอดมินเท่านั้น</h1>
        {!me.user && (
          <Link href="/login?next=/admin" className="btn primary">
            เข้าสู่ระบบ
          </Link>
        )}
      </div>
    );

  async function decide(id: string, decision: "approve" | "changes" | "reject") {
    try {
      await api(`/admin/shops/${id}/decision`, { method: "POST", json: { decision, note: note[id] ?? "" } });
      load();
    } catch (e: any) {
      setError(e.message);
    }
  }

  const STATS: [string, string][] = [
    ["shops_active", "ร้านที่อนุมัติแล้ว"],
    ["shops_pending", "ร้านรออนุมัติ"],
    ["orders_paid", "ออเดอร์ที่จ่ายแล้ว"],
    ["orders_completed", "ออเดอร์สำเร็จ"],
    ["refunds_open", "เรื่องคืนเงินค้าง"],
    ["disputes_open", "เรื่องร้องเรียนรอตัดสิน"],
    ["users", "ผู้ใช้ทั้งหมด"],
  ];

  return (
    <DeskLayout
      title="เจ้าของเว็บ"
      sub="เจ้าของเว็บ"
      nav={[
        ["/admin", "ภาพรวม + อนุมัติร้าน"],
        ["/admin/disputes", `เรื่องร้องเรียนและธง${stats?.disputes_open ? ` (${stats.disputes_open})` : ""}`],
        ["/admin/billing", `Token และค่าแพลตฟอร์ม${stats?.topups_pending ? ` (${stats.topups_pending})` : ""}`],
      ]}
      path={path}
    >
      {path === "/admin/disputes" ? <DisputesPage /> : path === "/admin/billing" ? <BillingPage /> : overview()}
    </DeskLayout>
  );

  function overview() {
    return (
      <>
        <h1 style={{ fontSize: 26 }}>ภาพรวมแพลตฟอร์ม</h1>
        <ErrorBox message={error} />
        <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 12 }}>
          {STATS.map(([k, label]) => (
            <div key={k} className="stat">
              <div className="small muted">{label}</div>
              <div className="v">{stats ? (stats[k] ?? 0) : "–"}</div>
            </div>
          ))}
        </div>
        <h2>ร้านรออนุมัติ</h2>
        {!shops && <Loading />}
        {shops?.length === 0 && <div className="empty">ไม่มีร้านรออนุมัติ</div>}
        <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))" }}>
          {shops?.map((s) => (
            <section key={s.id} className="card stack">
              <h2>{s.name}</h2>
              <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: 10 }}>
                <div>
                  <div className="small muted">เจ้าของ</div>
                  {s.owner_name} · {s.owner_email}
                </div>
                <div>
                  <div className="small muted">เบอร์โทร</div>
                  {s.phone || "-"}
                </div>
                <div>
                  <div className="small muted">พร้อมเพย์</div>
                  {s.promptpay_id}
                </div>
                <div>
                  <div className="small muted">ชื่อบัญชี</div>
                  {s.promptpay_name}
                </div>
                <div>
                  <div className="small muted">เมนูที่ลงไว้</div>
                  {s.menu_count} รายการ
                </div>
                <div>
                  <div className="small muted">ตำแหน่งร้าน</div>
                  {s.lat != null ? (
                    <a href={`https://www.google.com/maps?q=${s.lat},${s.lng}`} target="_blank" rel="noreferrer">
                      ดูแผนที่
                    </a>
                  ) : (
                    "ยังไม่ตั้ง"
                  )}
                </div>
              </div>
              <div className="notice">เช็กก่อนอนุมัติ: ชื่อบัญชีพร้อมเพย์ตรงกับเจ้าของร้าน · ตำแหน่งอยู่แถว มจพ · เมนูและราคาครบ</div>
              <label className="field">
                หมายเหตุถึงร้าน (ถ้าขอแก้ไข)
                <input className="input" value={note[s.id] ?? ""} onChange={(e) => setNote({ ...note, [s.id]: e.target.value })} />
              </label>
              <div className="row wrap">
                <button className="btn primary" onClick={() => decide(s.id, "approve")}>
                  อนุมัติร้าน
                </button>
                <button className="btn" onClick={() => decide(s.id, "changes")}>
                  ขอให้แก้ไข
                </button>
                <button className="btn danger" onClick={() => decide(s.id, "reject")}>
                  ไม่อนุมัติ
                </button>
              </div>
            </section>
          ))}
        </div>
      </>
    );
  }
}
