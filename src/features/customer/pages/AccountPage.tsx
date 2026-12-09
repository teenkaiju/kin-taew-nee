import { api } from "@/lib/api.ts";
import { Link, navigate } from "@/app/router.tsx";
import { useSession } from "@/app/session.tsx";
import { Loading } from "@/components/ui.tsx";
import { TabBar } from "@/features/customer/components/TabBar.tsx";

export default function AccountPage() {
  const { me, reload } = useSession();
  if (!me) return <Loading />;
  if (!me.user) {
    navigate("/login?next=/account", true);
    return null;
  }
  async function logout() {
    await api("/auth/logout", { method: "POST" });
    await reload();
    navigate("/");
  }
  return (
    <div className="phone">
      <div className="phone-body">
        <h1>บัญชี</h1>
        <div className="card stack" style={{ gap: 2 }}>
          <strong>{me.user.name || "ผู้ใช้"}</strong>
          <span className="small muted">{me.user.email}</span>
        </div>
        <div className="card" style={{ padding: "0 14px" }}>
          <Link href="/orders" className="list-row" style={{ color: "var(--ink)" }}>
            ออเดอร์ของฉัน
          </Link>
          <Link href="/shop" className="list-row" style={{ color: "var(--ink)" }}>
            {me.shop ? `ร้านของฉัน · ${me.shop.name}` : "สมัครเปิดร้าน"}
          </Link>
          {me.user.role === "admin" && (
            <Link href="/admin" className="list-row" style={{ color: "var(--ink)" }}>
              แอปเจ้าของเว็บ
            </Link>
          )}
        </div>
        <button className="btn" onClick={logout}>
          ออกจากระบบ
        </button>
      </div>
      <TabBar active="account" />
    </div>
  );
}
