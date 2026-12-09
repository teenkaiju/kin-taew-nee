import { useEffect, useState } from "react";
import { api, baht, STATUS_TH, timeTH } from "@/lib/api.ts";
import { Link, navigate } from "@/app/router.tsx";
import { useSession } from "@/app/session.tsx";
import { ErrorBox, Loading } from "@/components/ui.tsx";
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
        {!orders && !error && <Loading />}
        {orders?.length === 0 && (
          <div className="empty">
            {t("ยังไม่มีออเดอร์ ·")} <Link href="/">{t("เลือกร้าน")}</Link>
          </div>
        )}
        <div className="stack">
          {orders?.map((o) => (
            <Link key={o.id} href={`/o/${o.id}`} className="shop-card" style={{ flexDirection: "column", gap: 4 }}>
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
