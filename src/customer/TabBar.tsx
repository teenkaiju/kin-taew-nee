import { Link } from "../lib/router.tsx";
import { useSession } from "../lib/session.tsx";

export function TabBar({ active }: { active: "home" | "orders" | "account" }) {
  const { me } = useSession();
  const tab = (key: typeof active, href: string, label: string) => (
    <Link href={href} className={active === key ? "active" : ""} aria-current={active === key ? "page" : undefined}>
      {label}
    </Link>
  );
  return (
    <nav className="tabbar" aria-label="เมนูหลัก">
      {tab("home", "/", "หน้าแรก")}
      {tab("orders", me?.user ? "/orders" : "/login?next=/orders", "ออเดอร์ของฉัน")}
      {tab("account", me?.user ? "/account" : "/login?next=/account", "บัญชี")}
    </nav>
  );
}
