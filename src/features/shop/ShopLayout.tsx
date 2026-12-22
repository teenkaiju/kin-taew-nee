import { useEffect, useState, type ReactNode } from "react";
import { Link } from "@/app/router.tsx";
import { useSession } from "@/app/session.tsx";
import { useNarrow, useTablet } from "@/lib/use-narrow.ts";
import { LangSwitch } from "@/components/LangSwitch.tsx";
import { logoutTo } from "@/features/auth/LoginOptions.tsx";
import { api } from "@/lib/api.ts";
import { toast } from "@/lib/motion.tsx";
import { locale, t } from "@/lib/i18n.ts";
import { currentSlot, fmtMinute } from "@shared/hours.ts";
import type { MyShop, ShopRole } from "./ShopApp.tsx";
import { Glyph } from "./icons.tsx";
import { ShopAskHost } from "./components/ShopAsk.tsx";
import { thumbUrl } from "@/lib/thumb.ts";

/** [ที่อยู่, ชื่อ, ไอคอน] ของแต่ละปุ่มเมนู */
export type NavItem = readonly [href: string, label: string, icon?: string];
export type NavGroup = { id: string; label: string; icon: string; items: readonly NavItem[] };
type Badges = Record<string, number>;

/** สีตัวเลข: hot = ส้มอิฐ (ออเดอร์ใหม่ เงินต้องคืน) · warn = เหลือง (ข้อความรอตอบ) */
const HOT = new Set(["/shop", "/shop/refunds", "/shop/deliveries"]);
const RAIL_KEY = "shop-rail";
const OPEN_KEY = "shop-nav-open";
const readOpen = (): string[] => {
  try {
    return JSON.parse(localStorage.getItem(OPEN_KEY) || "[]");
  } catch {
    return [];
  }
};

const ROLE_LABEL: Record<ShopRole | "pending", string> = {
  owner: "เจ้าของร้าน",
  front: "พนักงานหน้าร้าน/ครัว",
  delivery: "พนักงานส่ง",
  help: "ทีมงานช่วยตั้งค่า",
  pending: "ใบสมัครร้าน",
};

/** ข้อความสถานะเปิด/ปิดร้าน (แถบซ้ายและหัวมือถือ) */
export function openLabel(shop: MyShop, short = false) {
  if (!shop.is_open) {
    const paused = shop.hours?.auto && shop.closed_until > Date.now() / 1000;
    if (short) return t("ปิดอยู่");
    return paused ? t("ปิดชั่วคราว · ถึงหมดรอบนี้") : t("ปิดอยู่ · ลูกค้าสั่งไม่ได้");
  }
  if (short) return t("เปิดรับ");
  const slot = shop.hours?.auto ? currentSlot(shop.hours, Date.now() / 1000) : null;
  return slot ? t("เปิดรับออเดอร์ · ถึง {0}", { 0: fmtMinute(slot[1] % 1440) }) : t("เปิดรับออเดอร์");
}

/** เปิด/ปิดรับออเดอร์ (เจ้าของร้านและทีมงานช่วยตั้งค่า) — ใช้ทั้งแถบซ้าย หัวมือถือ และหน้าออเดอร์ */
export async function toggleShopOpen(shop: MyShop, onShopChange: (s: MyShop) => void) {
  try {
    const r = await api<{ shop: MyShop }>("/shop", { method: "PATCH", json: { is_open: !shop.is_open } });
    onShopChange(r.shop);
    toast(r.shop.is_open ? t("เปิดรับออเดอร์แล้ว") : t("ปิดรับออเดอร์แล้ว ลูกค้าเห็นร้านแต่สั่งไม่ได้"));
  } catch (e: any) {
    toast(e.message);
  }
}

/**
 * โครงแอปร้าน (แคนวาส "ร้านค้า · ดีไซน์ใหม่"):
 * คอม/แท็บเล็ต = แถบเมนูเข้ม รูปและชื่อร้าน · ปุ่มเปิด/ปิดรับออเดอร์ · ค้นหาเมนู · ออเดอร์ · กลุ่มพับ/กาง · ติดต่อทีมงาน · บัญชี · ภาษา
 *   ย่อเป็นแถบไอคอนได้ (จำไว้ในเครื่อง)
 * มือถือ = หัวเข้ม (รูปร้าน ชื่อหน้า ปุ่มเปิดรับ) + แถบล่างขาว 4 ปุ่มมีไอคอน
 */
export function ShopLayout({
  shop,
  role,
  path,
  home,
  groups = [],
  items = [],
  mobileTabs,
  badges,
  support = "/shop/support",
  onShopChange,
  children,
}: {
  shop: MyShop;
  role: ShopRole | "pending";
  path: string;
  /** ปุ่มบนสุด (ออเดอร์ / งานส่งของฉัน / สถานะการสมัคร) */
  home: NavItem;
  groups?: readonly NavGroup[];
  /** ปุ่มเดี่ยวไม่มีกลุ่ม (พนักงาน ใบสมัคร) */
  items?: readonly NavItem[];
  mobileTabs: readonly NavItem[];
  badges?: Badges;
  /** ปุ่ม "ติดต่อทีมงาน" ชิดล่าง (null = ไม่แสดง เช่น พนักงาน) */
  support?: string | null;
  onShopChange?: (s: MyShop) => void;
  children: ReactNode;
}) {
  const narrow = useNarrow();
  const { me, reload } = useSession();
  const activeGroup = groups.find((g) => g.items.some(([h]) => h === path))?.id;
  // แท็บเล็ตแนวตั้ง: ย่อเมนูไว้ก่อน ให้บอร์ดมีที่พอ (กดขยายได้ จำแยกจากจอคอม)
  const tablet = useTablet();
  const railKey = tablet ? `${RAIL_KEY}-tablet` : RAIL_KEY;
  const [rails, setRails] = useState<Record<string, boolean>>(() => ({
    [RAIL_KEY]: localStorage.getItem(RAIL_KEY) === "1",
    [`${RAIL_KEY}-tablet`]: localStorage.getItem(`${RAIL_KEY}-tablet`) !== "0",
  }));
  const rail = rails[railKey];
  const setRail = (on: boolean) => setRails((r) => ({ ...r, [railKey]: on }));
  const [open, setOpen] = useState<string[]>(() => [...new Set([...readOpen(), ...(activeGroup ? [activeGroup] : [])])]);
  const [q, setQ] = useState("");
  useEffect(() => {
    if (activeGroup) setOpen((o) => (o.includes(activeGroup) ? o : [...o, activeGroup]));
  }, [activeGroup]);
  useEffect(() => localStorage.setItem(OPEN_KEY, JSON.stringify(open)), [open]);
  useEffect(() => localStorage.setItem(railKey, rail ? "1" : "0"), [railKey, rail]);

  const canToggle = !!onShopChange && shop.status === "approved" && (role === "owner" || role === "help");
  const toggle = () => onShopChange && toggleShopOpen(shop, onShopChange);
  const n = (href: string) => badges?.[href] ?? 0;
  const tone = (href: string) => (HOT.has(href) ? "hot" : "warn");
  const count = (href: string, on = false) =>
    n(href) ? (
      <span className={`sv2-count ${on ? "on" : tone(href)}`} aria-label={t("{0} รายการใหม่", { 0: n(href) })}>
        {n(href)}
      </span>
    ) : null;

  const demo = me?.user?.is_demo ? (
    <div className="sv2-note warn" role="status">
      <Glyph name="warn" />
      <span>
        {shop.id.startsWith("demo-shop-")
          ? t("ร้านตัวอย่าง (เข้าแบบทดสอบ): รับออเดอร์และเปิดปิดร้านได้ แก้ข้อมูลร้านไม่ได้")
          : t("ร้านทดลอง: ออเดอร์ในโหมดนี้ไม่ใช่ของจริง และไม่ปนกับร้านจริง")}{" "}
        <Link href="/account">{t("ออกจากโหมดทดลอง")}</Link>
      </span>
    </div>
  ) : null;
  // แอดมินซ่อน/ระงับร้าน: บอกเหตุผลและถึงเมื่อไร
  const until = shop.hold?.until ? new Date(shop.hold.until * 1000).toLocaleDateString(locale(), { day: "numeric", month: "short" }) : null;
  const hold = shop.hold ? (
    <div className={`sv2-note ${shop.hold.kind === "suspended" ? "bad" : "warn"}`} role="status">
      <Glyph name="warn" />
      <span>
        <b>{shop.hold.kind === "suspended" ? t("ร้านถูกระงับชั่วคราว") : t("ร้านถูกซ่อนจากหน้าแรกชั่วคราว")}</b>
        {" · "}
        {shop.hold.reason}
        {until ? ` · ${t("ถึง {0}", { 0: until })}` : ` · ${t("จนกว่าทีมงานจะปลด")}`}
        {" · "}
        {shop.hold.kind === "suspended" ? t("ลูกค้าสั่งใหม่ไม่ได้ ออเดอร์ที่ค้างยังต้องทำให้จบหรือคืนเงิน") : t("ลูกค้าที่มีลิงก์ร้านยังสั่งได้")}{" "}
        <Link href="/shop/support">{t("ติดต่อทีมงาน")}</Link>
      </span>
    </div>
  ) : null;
  const thumb = (cls: string) =>
    shop.image_url ? (
      <img className={cls} src={thumbUrl(shop.image_url)!} alt="" />
    ) : (
      <span className={`${cls} ph`} aria-hidden="true">
        {shop.name.slice(0, 1)}
      </span>
    );

  if (narrow) {
    const all = [home, ...items, ...groups.flatMap((g) => g.items), ...mobileTabs];
    const here = all.find(([h]) => h === path);
    const title = here ? t(here[1]) : path === "/shop/support" ? t("ติดต่อทีมงาน") : t("เพิ่มเติม");
    const inMore = mobileTabs.some(([h]) => h === "/shop/more") && !mobileTabs.some(([h]) => h === path);
    return (
      <div className="sv2 sv2-m shop-app">
        <header className="sv2-mhead">
          {thumb("sv2-mthumb")}
          <span className="sv2-mtitle">
            <span className="sub">{shop.name}</span>
            <strong>{title}</strong>
          </span>
          {canToggle ? (
            <button
              className={`sv2-mopen${shop.is_open ? "" : " off"}`}
              role="switch"
              aria-checked={!!shop.is_open}
              onClick={toggle}
              aria-label={t("เปิดรับออเดอร์")}
            >
              <span className="dot" aria-hidden="true" />
              {openLabel(shop, true)}
            </button>
          ) : shop.status === "approved" ? (
            <span className={`sv2-mopen static${shop.is_open ? "" : " off"}`}>
              <span className="dot" aria-hidden="true" />
              {openLabel(shop, true)}
            </span>
          ) : null}
        </header>
        <main className="sv2-mmain">
          {demo}
          {hold}
          {children}
        </main>
        <nav className="sv2-tabs" aria-label={t("เมนูร้าน")}>
          {mobileTabs.map(([href, label, icon]) => {
            const on = path === href || (href === "/shop/more" && inMore);
            return (
              <Link key={href} href={href} className={on ? "on" : ""} aria-current={on ? "page" : undefined}>
                <Glyph name={icon ?? "dots"} size={24} />
                <span>{t(label)}</span>
                {n(href) ? (
                  <span className={`sv2-dot ${tone(href)}`} aria-label={t("{0} รายการใหม่", { 0: n(href) })}>
                    {n(href)}
                  </span>
                ) : null}
              </Link>
            );
          })}
        </nav>
        <ShopAskHost />
      </div>
    );
  }

  const query = q.trim().toLowerCase();
  const match = (label: string) => t(label).toLowerCase().includes(query) || label.includes(query);
  const shownGroups = groups
    .map((g) => ({ ...g, items: query && !match(g.label) ? g.items.filter(([, l]) => match(l)) : g.items }))
    .filter((g) => g.items.length);
  const shownItems = query ? items.filter(([, l]) => match(l)) : items;
  const showHome = !query || match(home[1]);
  const groupTotal = (g: NavGroup) => g.items.reduce((a, [h]) => a + n(h), 0);
  const groupTone = (g: NavGroup) => (g.items.some(([h]) => n(h) && HOT.has(h)) ? "hot" : "warn");
  const item = ([href, label, icon]: NavItem, cls = "sv2-item") => {
    const on = path === href;
    return (
      <Link key={href} href={href} className={`${cls}${on ? " on" : ""}`} aria-current={on ? "page" : undefined} title={rail ? t(label) : undefined}>
        {icon && <Glyph name={icon} size={cls === "sv2-home" ? 22 : 20} />}
        <span className="lbl">{t(label)}</span>
        {count(href, on)}
      </Link>
    );
  };
  const name = me?.user?.nickname || me?.user?.name || me?.user?.email || "";

  return (
    <div className={`sv2 sv2-desk shop-app${rail ? " rail" : ""}`}>
      <nav className="sv2-side" aria-label={t("เมนูร้าน")}>
        <div className="sv2-side-head">
          {rail ? (
            canToggle ? (
              <button className="sv2-railshop" onClick={toggle} aria-label={shop.is_open ? t("ร้านเปิดรับออเดอร์อยู่ กดเพื่อปิดชั่วคราว") : t("ร้านปิดอยู่ กดเพื่อเปิดรับออเดอร์")}>
                {thumb("sv2-thumb")}
                <span className={`sv2-raildot${shop.is_open ? "" : " off"}`} aria-hidden="true" />
              </button>
            ) : (
              thumb("sv2-thumb")
            )
          ) : (
            <>
              {thumb("sv2-thumb")}
              <span className="sv2-shopname">
                <strong>{shop.name}</strong>
                <span>{t("กินแถวนี้ · {0}", { 0: t(ROLE_LABEL[role]) })}</span>
              </span>
            </>
          )}
          <button className="sv2-iconbtn" onClick={() => setRail(!rail)} aria-label={rail ? t("ขยายเมนู") : t("ย่อเมนู")}>
            <Glyph name={rail ? "chev-r" : "chev-l"} />
          </button>
        </div>
        {!rail && canToggle && (
          <button
            className={`sv2-open${shop.is_open ? "" : " off"}`}
            role="switch"
            aria-checked={!!shop.is_open}
            onClick={toggle}
            aria-label={t("เปิดรับออเดอร์")}
          >
            <span className="dot" aria-hidden="true" />
            <span className="lbl">{openLabel(shop)}</span>
          </button>
        )}
        {!rail && !canToggle && shop.status === "approved" && (
          <span className={`sv2-open static${shop.is_open ? "" : " off"}`} role="status">
            <span className="dot" aria-hidden="true" />
            <span className="lbl">{openLabel(shop)}</span>
          </span>
        )}
        {!rail && (groups.length > 0 || items.length > 3) && (
          <label className="sv2-search">
            <Glyph name="search" size={18} />
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("ค้นหาเมนู")} aria-label={t("ค้นหาเมนู")} />
          </label>
        )}
        <div className="sv2-groups">
          {showHome && item(home, "sv2-home")}
          {shownItems.map((it) => item(it, "sv2-home"))}
          {shownGroups.map((g) => {
            const isOpen = !!query || open.includes(g.id);
            const total = groupTotal(g);
            return (
              <div key={g.id} className={`sv2-group${isOpen && !rail ? " open" : ""}`}>
                <button
                  className="sv2-group-btn"
                  aria-expanded={rail ? false : isOpen}
                  aria-label={rail ? t(g.label) : undefined}
                  title={rail ? t(g.label) : undefined}
                  onClick={() =>
                    rail
                      ? (setRail(false), setOpen((o) => (o.includes(g.id) ? o : [...o, g.id])))
                      : setOpen((o) => (o.includes(g.id) ? o.filter((x) => x !== g.id) : [...o, g.id]))
                  }
                >
                  <Glyph name={g.icon} />
                  <span className="lbl">{t(g.label)}</span>
                  {total > 0 && (rail || !isOpen) ? (
                    <span className={`sv2-count ${groupTone(g)}`} aria-label={t("{0} รายการรอ", { 0: total })}>
                      {total}
                    </span>
                  ) : null}
                  <Glyph name={isOpen ? "chev-u" : "chev-d"} size={18} className="sv2-ic chev" />
                </button>
                {isOpen && !rail && <div className="sv2-group-items">{g.items.map((it) => item(it))}</div>}
              </div>
            );
          })}
          {query && !showHome && !shownItems.length && !shownGroups.length && <span className="sv2-nomatch">{t("ไม่พบเมนูที่ตรงกับคำค้น")}</span>}
        </div>
        <div className="sv2-side-foot">
          {support && (
            <Link
              href={support}
              className={`sv2-home sv2-support${path === support ? " on" : ""}`}
              aria-current={path === support ? "page" : undefined}
              title={rail ? t("ติดต่อทีมงาน") : undefined}
            >
              <Glyph name="help" />
              <span className="lbl">{t("ติดต่อทีมงาน")}</span>
              {n(support) ? count(support, path === support) : <span className="hrs">9:00–21:00</span>}
            </Link>
          )}
          {!rail && (
            <div className="sv2-me">
              <span className="av" aria-hidden="true">
                {(name || "?").slice(0, 1).toUpperCase()}
              </span>
              <span className="txt">
                <strong title={me?.user?.email}>{name}</strong>
                <span>{t(ROLE_LABEL[role])}</span>
              </span>
            </div>
          )}
          {!rail && (
            <div className="sv2-lang">
              <span>{t("ภาษา · Language")}</span>
              <LangSwitch />
            </div>
          )}
          <button className="sv2-home sv2-logout" onClick={() => logoutTo(reload, "/shop")} title={rail ? t("ออกจากระบบ") : undefined}>
            <Glyph name="logout" />
            <span className="lbl">{t("ออกจากระบบ")}</span>
          </button>
        </div>
      </nav>
      <main className="sv2-main">
        {demo}
        {hold}
        {children}
      </main>
      <ShopAskHost />
    </div>
  );
}
