import { Link } from "@/app/router.tsx";
import { useSession } from "@/app/session.tsx";
import { t } from "@/lib/i18n.ts";

export function TabBar({ active }: { active: "home" | "orders" | "account" }) {
  const { me } = useSession();
  const tab = (key: typeof active, href: string, label: string) => (
    <Link href={href} className={active === key ? "active" : ""} aria-current={active === key ? "page" : undefined}>
      {label}
    </Link>
  );
  return (
    <nav className="tabbar" aria-label={t("เมนูหลัก")}>
      {tab("home", "/", t("หน้าแรก"))}
      {tab("orders", me?.user ? "/orders" : "/login?next=/orders", t("ออเดอร์ของฉัน"))}
      {tab("account", me?.user ? "/account" : "/login?next=/account", t("บัญชี"))}
    </nav>
  );
}
