import { useEffect, useState } from "react";
import { api, baht, STATUS_TH, timeTH } from "@/lib/api.ts";
import { Link, navigate } from "@/app/router.tsx";
import { useSession } from "@/app/session.tsx";
import { ErrorBox } from "@/components/ui.tsx";
import { EmptyState, SkeletonList, stagger } from "@/lib/motion.tsx";
import { TabBar } from "@/features/customer/components/TabBar.tsx";
import { t } from "@/lib/i18n.ts";

type Row = { id: string; code: string; status: string; total: number; shop_name: string; created_at: number };

export default function MyOrdersPage() {
  const { me, reload } = useSession();
  const [orders, setOrders] = useState<Row[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (me && !me.user) navigate("/login?next=/orders", true);
    if (me?.user)
      api<{ orders: Row[] }>("/orders")
        .then((r) => setOrders(r.orders))
        .catch((e) => setError(e.message));
  }, [me]);

  async function logout() {
    await api("/auth/logout", { method: "POST" });
    await reload();
    navigate("/");
  }

  return (
    <div className="phone">
      <div className="phone-body">
        <div className="row between">
          <h1>{t("ออเดอร์ของฉัน")}</h1>
          {me?.user && (
            <button className="btn sm" onClick={logout}>
              {t("ออกจากระบบ")}
            </button>
          )}
        </div>
        <ErrorBox message={error} />
        {!orders && !error && <SkeletonList label={t("กำลังโหลด…")} />}
        {orders?.length === 0 && (
          <EmptyState icon={BAG_ICON} title={t("ยังไม่มีออเดอร์")} sub={t("หิวแล้วเลือกร้านแถวมอได้เลย")}>
            <Link href="/" className="btn primary sm">
              {t("เลือกร้าน")}
            </Link>
          </EmptyState>
        )}
        <div className="stack">
          {orders?.map((o, i) => (
            <Link key={o.id} href={`/o/${o.id}`} className="shop-card an-up" style={{ flexDirection: "column", gap: 4, ...stagger(i) }}>
              <div className="row between">
                <strong>{o.shop_name}</strong>
                <span>{baht(o.total)}</span>
              </div>
              <div className="row between small muted">
                <span>
                  #{o.code} · {timeTH(o.created_at)}
                </span>
                <span className="price">{STATUS_TH[o.status]}</span>
              </div>
            </Link>
          ))}
        </div>
      </div>
      <TabBar active="orders" />
    </div>
  );
}

const BAG_ICON = (
  <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
    <path d="M5 8h14l-1 12H6L5 8zM9 8V6a3 3 0 0 1 6 0v2" />
  </svg>
);
