import { useEffect, useState, type ReactNode } from "react";
import { Link } from "@/app/router.tsx";
import { useSession } from "@/app/session.tsx";
import { LangSwitch } from "@/components/LangSwitch.tsx";
import { logoutTo } from "@/features/auth/LoginOptions.tsx";
import { t } from "@/lib/i18n.ts";
import { AskHost } from "./Ask.tsx";
import { webVersion } from "@/lib/version.ts";

/** รายการเมนู: ที่อยู่ ชื่อ จำนวนงาน และสีเลข (hot = ส้มอิฐ เงินค้าง · warn = เหลือง รอตรวจ) */
export type AdminNavItem = readonly [href: string, label: string, count?: number, tone?: "hot" | "warn"];
export type AdminNavGroup = { id: string; label: string; icon: string; items: readonly AdminNavItem[] };

const RAIL_KEY = "adm-rail";
const OPEN_KEY = "adm-open";
const readOpen = (): string[] => {
  try {
    return JSON.parse(localStorage.getItem(OPEN_KEY) || "[]");
  } catch {
    return [];
  }
};

/**
 * โครงหน้าแอดมิน (แคนวาส AdminV2): แถบเมนูเข้มแบ่งกลุ่ม พับ/กางได้ ค้นหาเมนูได้ ย่อเป็นแถบไอคอนได้
 * จอแคบ (≤ 900px) แถบเมนูกลายเป็นลิ้นชักเลื่อนออกจากปุ่มเมนูด้านบน
 * ท้ายแถบ: การแจ้งเตือน · ภาษา · บัญชีแอดมิน · ออกจากระบบ
 */
export function AdminLayout({
  home,
  groups,
  active,
  alerts,
  children,
}: {
  home: AdminNavItem;
  groups: readonly AdminNavGroup[];
  active: string;
  alerts: string;
  children: ReactNode;
}) {
  const { me, reload } = useSession();
  const activeGroup = groups.find((g) => g.items.some(([h]) => h === active))?.id;
  const [rail, setRail] = useState(() => localStorage.getItem(RAIL_KEY) === "1");
  const [open, setOpen] = useState<string[]>(() => [...new Set([...readOpen(), ...(activeGroup ? [activeGroup] : [])])]);
  const [drawer, setDrawer] = useState(false);
  const [q, setQ] = useState("");

  // เปลี่ยนหน้า → ปิดลิ้นชัก และกางกลุ่มของหน้าที่อยู่
  useEffect(() => {
    setDrawer(false);
    if (activeGroup) setOpen((o) => (o.includes(activeGroup) ? o : [...o, activeGroup]));
  }, [active, activeGroup]);
  useEffect(() => localStorage.setItem(OPEN_KEY, JSON.stringify(open)), [open]);
  useEffect(() => localStorage.setItem(RAIL_KEY, rail ? "1" : "0"), [rail]);
  useEffect(() => {
    if (!drawer) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setDrawer(false);
    addEventListener("keydown", esc);
    return () => removeEventListener("keydown", esc);
  }, [drawer]);

  const query = q.trim().toLowerCase();
  const shown = groups
    .map((g) => ({ ...g, items: query ? g.items.filter(([, label]) => label.toLowerCase().includes(query)) : g.items }))
    .filter((g) => !query || g.items.length || g.label.toLowerCase().includes(query));
  const total = (g: AdminNavGroup) => g.items.reduce((a, [, , n]) => a + (n ?? 0), 0);
  const groupTone = (g: AdminNavGroup) => (g.items.some(([, , n, tone]) => n && tone === "hot") ? "hot" : "warn");
  const toggle = (id: string) => setOpen((o) => (o.includes(id) ? o.filter((x) => x !== id) : [...o, id]));

  const item = ([href, label, count, tone]: AdminNavItem, icon?: string) => (
    <Link
      key={href}
      href={href}
      className={`adm-item${active === href ? " on" : ""}`}
      aria-current={active === href ? "page" : undefined}
      title={rail ? label : undefined}
    >
      {icon && <Icon name={icon} size={18} />}
      <span className="lbl">{label}</span>
      {count ? (
        <span className={`adm-count ${tone ?? "warn"}`} aria-label={t("{0} รายการ", { 0: count })}>
          {count}
        </span>
      ) : null}
    </Link>
  );

  const email = me?.user?.email;
  return (
    <div className={`adm${rail ? " rail" : ""}${drawer ? " drawer" : ""}`}>
      <header className="adm-top">
        <button className="adm-iconbtn" aria-label={t("เปิดเมนู")} aria-expanded={drawer} onClick={() => setDrawer(true)}>
          <Icon name="menu" size={20} />
        </button>
        <Link href="/admin" className="adm-top-brand">
          {t("กินแถวนี้")} <span>{t("แอดมิน")}</span>
        </Link>
        <Link href={alerts} className="adm-iconbtn" aria-label={t("การแจ้งเตือนของฉัน")}>
          <Icon name="bell" size={20} />
        </Link>
      </header>
      <div className="adm-veil" onClick={() => setDrawer(false)} aria-hidden="true" />
      <nav className="adm-side" aria-label={t("เมนูแอดมิน")}>
        <div className="adm-side-head">
          <Link href="/admin" className="adm-logo" aria-label={t("กินแถวนี้ · แอดมิน")}>
            <span className="mark" aria-hidden="true">
              ก
            </span>
            <span className="txt">
              <strong>{t("กินแถวนี้")}</strong>
              <span>{t("แอดมิน")}</span>
            </span>
          </Link>
          <button className="adm-iconbtn adm-railbtn" aria-label={rail ? t("ขยายเมนู") : t("ย่อเมนู")} onClick={() => setRail(!rail)}>
            <Icon name={rail ? "right" : "left"} size={18} />
          </button>
          <button className="adm-iconbtn adm-closebtn" aria-label={t("ปิดเมนู")} onClick={() => setDrawer(false)}>
            <Icon name="x" size={18} />
          </button>
        </div>
        <label className="adm-search">
          <Icon name="search" size={16} />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("ค้นหาเมนู")} aria-label={t("ค้นหาเมนู")} />
        </label>
        <div className="adm-groups">
          {!query && item(home, "home")}
          {shown.map((g) => {
            const isOpen = !!query || open.includes(g.id);
            const n = total(g);
            return (
              <div key={g.id} className={`adm-group${isOpen ? " open" : ""}${g.id === activeGroup ? " has-on" : ""}`}>
                <button
                  className="adm-group-btn"
                  aria-expanded={isOpen}
                  title={rail ? g.label : undefined}
                  onClick={() => (rail ? (setRail(false), setOpen((o) => (o.includes(g.id) ? o : [...o, g.id]))) : toggle(g.id))}
                >
                  <Icon name={g.icon} size={18} />
                  <span className="lbl">{g.label}</span>
                  {n > 0 && !isOpen ? <span className={`adm-count ${groupTone(g)}`}>{n}</span> : null}
                  <Icon name="chev" size={14} />
                </button>
                {isOpen && <div className="adm-group-items">{g.items.map((it) => item(it))}</div>}
              </div>
            );
          })}
          {query && shown.length === 0 && <span className="adm-nomatch">{t("ไม่พบเมนูที่ค้นหา")}</span>}
        </div>
        <div className="adm-side-foot">
          {item([alerts, t("การแจ้งเตือนของฉัน")], "bell")}
          <div className="adm-lang">
            <span>{t("ภาษา · Language")}</span>
            <LangSwitch />
          </div>
          {email && (
            <span className="adm-who" title={email}>
              {email}
            </span>
          )}
          <span className="adm-who">{t("เวอร์ชันเว็บ {0}", { 0: webVersion("admin") })}</span>
          <button className="adm-logout" onClick={() => logoutTo(reload, "/admin")}>
            <Icon name="out" size={18} />
            <span className="lbl">{t("ออกจากระบบ")}</span>
          </button>
        </div>
      </nav>
      <main className="adm-main">
        {me?.user?.is_demo && (
          <div className="adm-note warn" role="status">
            <span>
              {t("แอดมินทดลอง: เห็นเฉพาะข้อมูลชุดทดลอง และดูได้อย่างเดียว")} <Link href="/account">{t("ออกจากโหมดทดลอง")}</Link>
            </span>
          </div>
        )}
        {children}
      </main>
      <AskHost />
    </div>
  );
}

/** หัวหน้า: h1 26px + ของด้านขวา (ปุ่ม/ข้อความ) */
export function PageHead({ title, children }: { title: ReactNode; children?: ReactNode }) {
  return (
    <div className="adm-head">
      <h1>{title}</h1>
      {children}
    </div>
  );
}

/** กล่องข้อความมีไอคอน (เตือน = เหลือง · ล็อก/ข้อมูล = เทา · โล่ = ฟ้า) */
export function Note({
  tone = "info",
  icon = "info",
  children,
}: {
  tone?: "warn" | "info" | "grey";
  icon?: "info" | "warn" | "lock" | "shield";
  children: ReactNode;
}) {
  return (
    <div className={`adm-note ${tone}`}>
      <Icon name={icon} />
      <span>{children}</span>
    </div>
  );
}

const PATHS: Record<string, ReactNode> = {
  info: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v6M12 7.5h.01" />
    </>
  ),
  warn: (
    <>
      <path d="M12 3l10 18H2z" />
      <path d="M12 10v5M12 18h.01" />
    </>
  ),
  lock: (
    <>
      <rect x="5" y="11" width="14" height="10" rx="2" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" />
    </>
  ),
  shield: <path d="M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z" />,
  download: <path d="M12 4v11M7 10l5 5 5-5M5 20h14" />,
  ban: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M6 6l12 12" />
    </>
  ),
  home: <path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z" />,
  check: (
    <>
      <rect x="4" y="4" width="16" height="16" rx="3" />
      <path d="M8 12l3 3 5-6" />
    </>
  ),
  scale: <path d="M12 4v16M7 20h10M5 8h14M5 8l-3 6h6zM19 8l-3 6h6z" />,
  chat: <path d="M4 5h16v11H9l-5 4z" />,
  coin: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M14.5 9.5c-.5-1-1.5-1.5-2.5-1.5-1.5 0-2.5.8-2.5 2s1 1.6 2.5 2 2.5.8 2.5 2-1 2-2.5 2c-1 0-2-.5-2.5-1.5M12 6.5V8M12 16v1.5" />
    </>
  ),
  gear: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1" />
    </>
  ),
  bell: <path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 20a2 2 0 0 0 4 0" />,
  menu: <path d="M4 7h16M4 12h16M4 17h16" />,
  search: (
    <>
      <circle cx="11" cy="11" r="6" />
      <path d="M20 20l-4.5-4.5" />
    </>
  ),
  chev: <path d="M6 9l6 6 6-6" />,
  left: <path d="M15 6l-6 6 6 6" />,
  right: <path d="M9 6l6 6-6 6" />,
  x: <path d="M6 6l12 12M18 6L6 18" />,
  out: <path d="M14 4h5v16h-5M10 8l-4 4 4 4M6 12h10" />,
};

/** ไอคอนเส้นจากแคนวาส (stroke ตามสีตัวอักษร) */
export function Icon({ name, size = 16 }: { name: keyof typeof PATHS | string; size?: number }) {
  return (
    <svg className="adm-ic" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      {PATHS[name]}
    </svg>
  );
}
