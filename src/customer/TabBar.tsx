import { Link } from "../lib/router.tsx";
import { useSession } from "../lib/session.tsx";

export function TabBar({ active }: { active: "home" | "orders" }) {
  const { me } = useSession();
  return (
    <nav className="tabbar" aria-label="เมนูหลัก">
      <Link href="/" className={active === "home" ? "active" : ""}>
        หน้าแรก
      </Link>
      <Link href={me?.user ? "/orders" : "/login?next=/orders"} className={active === "orders" ? "active" : ""}>
        ออเดอร์ของฉัน
      </Link>
      {me?.shop && <Link href="/shop">ร้านของฉัน</Link>}
      {me?.user?.role === "admin" && <Link href="/admin">แอดมิน</Link>}
    </nav>
  );
}
