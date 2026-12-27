import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "@/app/router.tsx";
import { useSession } from "@/app/session.tsx";
import { LangSwitch } from "@/components/LangSwitch.tsx";
import { logoutTo } from "@/features/auth/LoginOptions.tsx";
import { t } from "@/lib/i18n.ts";
import { AskHost } from "./Ask.tsx";
import { VersionLink } from "./Update.tsx";

import type { AdminSection } from "../lib/sections.ts";

/** ย่อ/ขยายแถบเมนู: จำไว้ในเครื่อง · ยังไม่เคยเลือก = จอกลางย่อไว้ก่อน */
const MINI = "adm_side_mini";
function useMini() {
  const [mini, setMini] = useState(() => {
    try {
      const v = localStorage.getItem(MINI);
      if (v) return v === "1";
    } catch {}
    return window.innerWidth <= 1000;
  });
  return [
    mini,
    () => {
      setMini(!mini);
      try {
        localStorage.setItem(MINI, mini ? "0" : "1");
      } catch {}
    },
  ] as const;
}

/** หัวข้อของหน้า: page = หน้าเดี่ยว (h1) · tab = อยู่ใต้แท็บที่บอกชื่อแล้ว · pane = ช่องรายละเอียดในหน้าวันนี้ */
const HeadCtx = createContext<"page" | "tab" | "pane">("page");
export const HeadLevel = HeadCtx.Provider;

export type Counts = Record<string, number>;

/**
 * โครงหน้าแอดมิน (แคนวาส "แบบใหม่ ทุกหน้า"): แถบซ้ายสีเทาอ่อน 7 หมวด · หน้าย่อยเป็นแท็บใต้ชื่อหมวด
 * ย่อแถบซ้ายเหลือไอคอนได้ (ไอคอนอยู่ที่เดิม ชี้แล้วเห็นชื่อ) จอกลาง (≤ 1000) ย่อไว้ก่อน · มือถือ (≤ 700) เป็นแถบล่าง 5 ปุ่ม ที่เหลืออยู่ใน "เพิ่มเติม"
 */
export function AdminLayout({
  sections,
  path,
  counts,
  bare = false,
  aside,
  children,
}: {
  sections: readonly AdminSection[];
  path: string;
  /** จำนวนงานตามที่อยู่ของแท็บ · ตามรหัสหมวดสำหรับแถบซ้าย */
  counts: Counts;
  /** หน้ารายละเอียด: ไม่มีชื่อหมวดและแท็บ (หน้าใส่หัวเอง) */
  bare?: boolean;
  aside?: ReactNode;
  children: ReactNode;
}) {
  const { me } = useSession();
  const [mini, flip] = useMini();
  const cur = sections.find((s) => s.tabs.some(([h]) => h === path) || s.under?.some((u) => path.startsWith(u)));
  const more = path === "/admin/more" || path === "/admin/search" || (cur && !cur.bar);
  const email = me?.user?.email;
  const strip = useRef<HTMLElement>(null);
  // แท็บที่เลือกอยู่นอกจอ (มือถือ) → เลื่อนมาให้เห็น
  useEffect(() => {
    const on = strip.current?.querySelector<HTMLElement>(".on");
    if (on && strip.current) strip.current.scrollLeft = on.offsetLeft - 16;
  }, [path, counts.today]);
  const link = (s: AdminSection) => (
    <Link
      key={s.id}
      href={s.tabs[0][0]}
      className={`adm-item${cur === s ? " on" : ""}${s.bar ? "" : " wide-only"}`}
      aria-current={cur === s ? "page" : undefined}
      data-tip={t(s.label)}
    >
      <Icon name={s.icon} size={22} />
      <span className="lbl">{t(s.label)}</span>
      {counts[s.id] ? (
        <span className="adm-count" aria-label={t("{0} รายการ", { 0: counts[s.id] })}>
          {counts[s.id] > 99 ? "99+" : counts[s.id]}
        </span>
      ) : null}
    </Link>
  );
  return (
    <div className={`adm${mini ? " mini" : ""}`}>
      <nav className="adm-side" aria-label={t("เมนูแอดมิน")}>
        <Link href="/admin" className="adm-logo" aria-label={t("กินแถวนี้ · แอดมิน")}>
          <span className="mark" aria-hidden="true">
            <Pinto h={26} />
          </span>
          <span className="txt">
            <strong>{t("กินแถวนี้")}</strong>
            <span>{t("แอดมิน")}</span>
          </span>
        </Link>
        <Link
          href="/admin/search"
          className={`adm-find${path === "/admin/search" ? " on" : ""}`}
          aria-current={path === "/admin/search" ? "page" : undefined}
          data-tip={t("ค้นหาทุกอย่าง")}
        >
          <Icon name="search" size={20} />
          <span className="lbl">{t("ค้นหาทุกอย่าง")}</span>
        </Link>
        {sections.map(link)}
        <Link href="/admin/more" className={`adm-item phone-only${more ? " on" : ""}`} aria-current={more ? "page" : undefined}>
          <Icon name="more" size={22} />
          <span className="lbl">{t("เพิ่มเติม")}</span>
          {sections.some((s) => !s.bar && counts[s.id]) && <span className="adm-dot" aria-hidden="true" />}
        </Link>
        <div className="adm-side-foot">
          {email && (
            <span className="adm-who" title={email}>
              {me?.user?.name || email}
            </span>
          )}
          <AdminFoot short />
        </div>
        <button type="button" className="adm-item adm-mini" aria-expanded={!mini} data-tip={t("ขยายเมนู")} onClick={flip}>
          <svg
            className="adm-ic"
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <rect x="3" y="4.500" width="18" height="15" rx="3" />
            <path className="bar" d="M9 4.500v15" />
          </svg>
          <span className="lbl">{mini ? t("ขยายเมนู") : t("ย่อเมนู")}</span>
        </button>
        <VersionLink />
      </nav>
      <main className="adm-main">
        {me?.user?.is_demo && (
          <div className="adm-note warn" role="status">
            <span>
              {t("แอดมินทดลอง: เห็นเฉพาะข้อมูลชุดทดลอง และดูได้อย่างเดียว")} <Link href="/account">{t("ออกจากโหมดทดลอง")}</Link>
            </span>
          </div>
        )}
        {cur && !bare ? (
          <>
            <div className="adm-sec">
              <h1>{t(cur.label)}</h1>
              {aside}
            </div>
            {cur.tabs.length > 1 && (
              <nav className="adm-tabs" aria-label={t(cur.label)} ref={strip}>
                {cur.tabs.map(([href, label]) => (
                  <Link key={href} href={href} className={path === href ? "on" : ""} aria-current={path === href ? "page" : undefined}>
                    {t(label)}
                    {counts[href] ? <span className="n">{counts[href]}</span> : null}
                  </Link>
                ))}
              </nav>
            )}
            <HeadLevel value="tab">{children}</HeadLevel>
          </>
        ) : (
          children
        )}
      </main>
      <AskHost />
    </div>
  );
}

/** ภาษาและออกจากระบบ (ท้ายแถบซ้าย และหน้าเพิ่มเติมบนมือถือ) */
export function AdminFoot({ short = false }: { short?: boolean }) {
  const { reload } = useSession();
  return (
    <div className="adm-foot">
      <LangSwitch short={short} />
      <button className="adm-logout" onClick={() => logoutTo(reload, "/admin")}>
        <Icon name="out" size={18} />
        <span className="lbl">{t("ออกจากระบบ")}</span>
      </button>
    </div>
  );
}

/** เครื่องหมายปิ่นโต */
export function Pinto({ h }: { h: number }) {
  return (
    <svg aria-hidden="true" width={Math.round(h * 0.78)} height={h} viewBox="138 119 236 302" fill="currentColor">
      <path
        d="M220 200V166a36 36 0 0 1 72 0V200M149 399V215q0-17 17-17H346q17 0 17 17V399"
        fill="none"
        stroke="currentColor"
        strokeWidth="22"
        strokeLinecap="round"
      />
      <rect x="172" y="226" width="168" height="54" rx="12" />
      <rect x="172" y="291" width="168" height="54" rx="12" />
      <rect x="172" y="356" width="168" height="54" rx="12" />
    </svg>
  );
}

/** หัวหน้า + ของด้านขวา (ปุ่ม/ข้อความ) · อยู่ใต้แท็บแล้วไม่เขียนชื่อซ้ำ ให้โปรแกรมอ่านจอได้ยินอย่างเดียว */
export function PageHead({ title, children }: { title: ReactNode; children?: ReactNode }) {
  const level = useContext(HeadCtx);
  if (level === "tab")
    return (
      <>
        <h2 className="sr-only">{title}</h2>
        {children && <div className="adm-head end">{children}</div>}
      </>
    );
  return (
    <div className="adm-head">
      {level === "pane" ? <h2 className="big">{title}</h2> : <h1>{title}</h1>}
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
  today: (
    <>
      <path d="M4 6.5h16M4 12h10M4 17.5h7" />
      <path d="M15.5 17l2 2 3.5-4" />
    </>
  ),
  shop: <path d="M4 9.5 5.5 4h13L20 9.5a2.7 2.7 0 0 1-5.3 0 2.7 2.7 0 0 1-5.4 0 2.7 2.7 0 0 1-5.3 0zM5.5 12.500V20h13v-7.500M10 20v-4.500h4V20" />,
  user: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4.5 20c.8-4 3.7-6 7.5-6s6.7 2 7.5 6" />
    </>
  ),
  money: (
    <>
      <rect x="3" y="6" width="18" height="12" rx="2.5" />
      <circle cx="12" cy="12" r="2.7" />
      <path d="M6.5 12h.01M17.5 12h.01" />
    </>
  ),
  news: <path d="M4 10v4h3l7 4V6l-7 4zM17.5 9a4 4 0 0 1 0 6" />,
  camera: (
    <>
      <path d="M4 8h3l1.500-2.500h7L17 8h3v11H4z" />
      <circle cx="12" cy="13" r="3.300" />
    </>
  ),
  star: <path d="M12 4l2.500 5.200 5.700.8-4.100 4 1 5.700-5.100-2.700-5.100 2.700 1-5.700-4.100-4 5.700-.8z" />,
  more: <path d="M5 12h.01M12 12h.01M19 12h.01" strokeWidth="3.2" />,
  slip: <path d="M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6" />,
  help: <path d="M14.5 6.5a4 4 0 0 0-5 5L4 17v3h3l5.5-5.500a4 4 0 0 0 5-5L15 12l-3-3z" />,
  ad: (
    <>
      <rect x="3" y="5" width="18" height="14" rx="2.5" />
      <path d="M3 15l5-4 4 3 3-2 6 4" />
    </>
  ),
  back: <path d="M15 5l-7 7 7 7" />,
  tick: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  phone: (
    <>
      <rect x="7" y="3" width="10" height="18" rx="2.5" />
      <path d="M11 18h2" />
    </>
  ),
  pc: (
    <>
      <rect x="3" y="4" width="18" height="12" rx="2" />
      <path d="M9 20h6M12 16v4" />
    </>
  ),
  order: (
    <>
      <path d="M6 4h12v16H6z" />
      <path d="M9 9h6M9 13h3" />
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
  chevR: <path d="M9 6l6 6-6 6" />,
  chev: <path d="M6 9l6 6 6-6" />,
  up: <path d="M6 15l6-6 6 6" />,
  plus: <path d="M12 5v14M5 12h14" />,
  right: <path d="M9 6l6 6-6 6" />,
  x: <path d="M6 6l12 12M18 6L6 18" />,
  out: <path d="M14 4h5v16h-5M10 8l-4 4 4 4M6 12h10" />,
};

/** ไอคอนเส้นจากแคนวาส (stroke ตามสีตัวอักษร) */
export function Icon({ name, size = 16 }: { name: keyof typeof PATHS | string; size?: number }) {
  return (
    <svg
      className="adm-ic"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {PATHS[name]}
    </svg>
  );
}
