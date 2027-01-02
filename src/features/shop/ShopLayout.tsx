import { PinBar } from "@/components/PinBar.tsx";
import { useShopPin } from "@/lib/home-extras.ts";
import { useEffect, useState, type ReactNode } from "react";
import { Link } from "@/app/router.tsx";
import { useSession } from "@/app/session.tsx";
import { useWide } from "@/lib/use-wide.ts";
import { LangSwitch } from "@/components/LangSwitch.tsx";
import { logoutTo } from "@/features/auth/LoginOptions.tsx";
import { baht } from "@/lib/api.ts";
import { BumpCount } from "@/lib/motion.tsx";
import { locale, t } from "@/lib/i18n.ts";
import { playSound, soundReady, unlockShopSound } from "@/lib/sound.ts";
import type { MyShop, ShopRole } from "./ShopApp.tsx";
import { Glyph } from "./icons.tsx";
import { ShopAskHost } from "./components/ShopAsk.tsx";
import { ShopStatus } from "./components/BusyBar.tsx";
import { Sheet, SheetRow } from "./components/Sheet.tsx";
import { UndoFloat } from "./components/UndoBar.tsx";
import { WalkinForm } from "./components/WalkinPanel.tsx";
import { MoreList } from "./pages/MorePage.tsx";
import { thumbUrl } from "@/lib/thumb.ts";
import { initialOf } from "@/lib/initial.ts";

/** [ที่อยู่, ชื่อ, ไอคอน] ของแต่ละแท็บ */
export type NavItem = readonly [href: string, label: string, icon?: string];
type Badges = Record<string, number>;
/** ยอดวันนี้บนหัว (พนักงานได้ sales เป็น null) */
export type Today = { n: number; sales: number | null };

const ROLE_LABEL: Record<ShopRole | "pending", string> = {
  owner: "เจ้าของร้าน",
  front: "พนักงานหน้าร้าน/ครัว",
  delivery: "พนักงานส่ง",
  help: "ทีมงานช่วยตั้งค่า",
  pending: "ใบสมัครร้าน",
};

/** เบราว์เซอร์ให้เล่นเสียงได้หรือยัง (ต้องแตะจอก่อน 1 ครั้ง) */
function useSoundReady() {
  const [on, setOn] = useState(soundReady());
  useEffect(() => {
    if (on) return;
    const check = () => setTimeout(() => setOn(soundReady()), 250);
    document.addEventListener("pointerup", check);
    return () => document.removeEventListener("pointerup", check);
  }, [on]);
  return on;
}

function Thumb({ shop }: { shop: MyShop }) {
  return shop.image_url ? (
    <img className="sa-thumb" src={thumbUrl(shop.image_url)!} alt="" />
  ) : (
    <span className="sa-thumb ph" aria-hidden="true">
      {initialOf(shop.name)}
    </span>
  );
}

/**
 * โครงแอปร้าน หน้าตาเดียวกับแอป iOS/Android (ios-shop App/Wide.swift, Views/PhoneKit.swift)
 * ดูจากความกว้างหน้าต่าง ไม่ดูรุ่นเครื่อง: แคบกว่า 700 = มือถือ แถบล่าง · 700 ขึ้นไป = แถบบน "เพิ่มเติม" เป็นสองช่อง
 */
export function ShopLayout({
  shop,
  role,
  path,
  tabs,
  badges = {},
  today,
  support = "/shop/support",
  onShopChange,
  children,
}: {
  shop: MyShop;
  role: ShopRole | "pending";
  path: string;
  /** แท็บหลัก ตัวแรก = หน้าแรก */
  tabs: readonly NavItem[];
  badges?: Badges;
  today?: Today | null;
  /** ติดต่อทีมงาน (null = พนักงาน ไม่มี) */
  support?: string | null;
  onShopChange?: (s: MyShop) => void;
  children: ReactNode;
}) {
  const wide = useWide();
  const shopPin = useShopPin(role !== "help");
  const { me, reload } = useSession();
  const sound = useSoundReady();
  const [sheet, setSheet] = useState<"walkin" | "me" | null>(null);
  const home = tabs[0][0];
  const root = tabs.some(([h]) => h === path);
  const active = root ? path : tabs.some(([h]) => h === "/shop/more") ? "/shop/more" : "";
  const working = shop.status === "approved" && role !== "delivery" && role !== "pending" && role !== "help";
  const owner = role === "owner";
  const name = me?.user?.nickname || me?.user?.name || me?.user?.email || "";
  const board = working && path === home;

  const demo = me?.user?.is_demo ? (
    <div className="sa-note warn" role="status">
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
    <div className={`sa-note ${shop.hold.kind === "suspended" ? "bad" : "warn"}`} role="status">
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
  // ค้างค่าบริการเกินกำหนด: ขึ้นทุกหน้าจนกว่าจะจ่าย
  const bill = shop.bill_closed ? (
    <div className="sa-note bad" role="alert">
      <Glyph name="warn" />
      <span>
        <b>{t("ค้างค่าบริการ ร้านปิดชั่วคราว")}</b>
        {" · "}
        {t("ลูกค้าสั่งใหม่ไม่ได้ ออเดอร์ที่รับไว้แล้วทำต่อได้")} {role === "owner" ? <Link href="/shop/pay/bills">{t("ดูบิลและจ่าย")}</Link> : t("แจ้งเจ้าของร้านให้ดูบิล")}
      </span>
    </div>
  ) : null;
  const askSound =
    !sound && role !== "pending" && role !== "help" && path === home ? (
      <button className="sa-note sa-sound" onClick={unlockShopSound}>
        <Glyph name="mute" />
        <span>{t("แตะเพื่อเปิดเสียงเตือน")}</span>
      </button>
    ) : null;
  // ประกาศจากทีมงาน: หน้าแรกของทุกบทบาท (คนส่งเห็นในหน้างานส่ง) · มือถืออยู่ใต้ชื่อร้าน
  const pin = <PinBar pin={shopPin} slim />;
  const notes = (
    <>
      {wide && path === home && pin}
      {demo}
      {bill}
      {hold}
      {askSound}
    </>
  );

  const badge = (href: string) =>
    badges[href] ? (
      <span className="sa-badge">
        <BumpCount value={badges[href]} />
        <span className="sr-only">{t("{0} รายการใหม่", { 0: badges[href] })}</span>
      </span>
    ) : null;
  const walkinBtn = working ? (
    <button className="sa-cap sa-walkin" onClick={() => setSheet("walkin")} aria-label={t("ขายหน้าร้าน ออกเลขคิว")}>
      <Glyph name="plus" />
      <span className="lbl">{t("ขายหน้าร้าน")}</span>
    </button>
  ) : null;
  const status = working && onShopChange ? <ShopStatus shop={shop} role={role as ShopRole} onShopChange={onShopChange} /> : null;
  // ช่วยตั้งค่า: บัญชีในหน้าต่างนี้คือแอดมิน ไม่มีเมนูออกจากระบบของร้าน
  const meBtn =
    role === "help" ? null : (
      <button className="sa-me" onClick={() => setSheet("me")} aria-label={t("บัญชีของ {0}", { 0: name })}>
        {initialOf(name, "?")}
      </button>
    );
  const sheets = (
    <>
      {sheet === "walkin" && (
        <Sheet title={t("ขายหน้าร้าน")} sub={t("ออกเลขคิวเดียวกับออเดอร์ออนไลน์")} wide onClose={() => setSheet(null)}>
          <WalkinForm />
        </Sheet>
      )}
      {sheet === "me" && (
        <Sheet title={name || t("บัญชี")} sub={`${t(ROLE_LABEL[role])} · ${shop.name}`} onClose={() => setSheet(null)}>
          {role !== "pending" && (
            <SheetRow
              icon="sound"
              label={t("ลองฟังเสียงเตือน")}
              onClick={() => {
                unlockShopSound();
                setTimeout(() => playSound("shop-new-order"), 150);
              }}
            />
          )}
          {support && (
            <Link href={support} className="sa-row" onClick={() => setSheet(null)}>
              <Glyph name="help" />
              <span className="txt">
                <span className="lbl">{t("ติดต่อทีมงาน")}</span>
                <span className="sub">{t("ตอบในเวลาทำการ 9:00–21:00")}</span>
              </span>
            </Link>
          )}
          <div className="sa-row static">
            <span className="txt">
              <span className="lbl">{t("ภาษา · Language")}</span>
            </span>
            <LangSwitch />
          </div>
          <SheetRow icon="logout" label={t("ออกจากระบบ")} onClick={() => logoutTo(reload, "/shop")} />
        </Sheet>
      )}
      <ShopAskHost />
    </>
  );

  if (!wide)
    return (
      <div className="sv2 sa sa-m shop-app">
        {path === home ? (
          <header className="sa-head">
            <Thumb shop={shop} />
            <span className="who">
              <strong>{shop.name}</strong>
              {!owner && <span>{[role === "pending" ? "" : name, t(ROLE_LABEL[role])].filter(Boolean).join(" ")}</span>}
            </span>
            {walkinBtn}
            {!working && meBtn}
            {shopPin && <div className="sa-notice">{pin}</div>}
            {status && (
              <span className="line2">
                {status}
                {owner && today && <span className="day">{t("วันนี้ {0} ออเดอร์ {1}", { 0: today.n, 1: baht(today.sales ?? 0) })}</span>}
              </span>
            )}
          </header>
        ) : (
          !root && (
            <header className="sa-back">
              <Link href={active || home}>
                <Glyph name="chev-l" size={22} />
                {active ? t("เพิ่มเติม") : t("กลับ")}
              </Link>
            </header>
          )
        )}
        <main className={`sa-mmain${root ? "" : " sub"}`}>
          {notes}
          {children}
        </main>
        {root && (
          <nav className="sa-bar" aria-label={t("เมนูร้าน")}>
            {tabs.map(([href, label, icon]) => (
              <Link key={href} href={href} className={active === href ? "on" : ""} aria-current={active === href ? "page" : undefined}>
                <span className="ic">
                  <Glyph name={icon ?? "dots"} size={22} />
                  {badge(href)}
                </span>
                {t(label)}
              </Link>
            ))}
          </nav>
        )}
        {sheets}
        <UndoFloat />
      </div>
    );

  const split = owner && active === "/shop/more";
  return (
    <div className="sv2 sa sa-w shop-app">
      <header className="sa-top">
        <Thumb shop={shop} />
        <nav className="sa-tabs" aria-label={t("เมนูร้าน")}>
          {tabs.map(([href, label, icon]) => (
            <Link key={href} href={href} className={active === href ? "on" : ""} aria-current={active === href ? "page" : undefined} aria-label={t(label)}>
              <Glyph name={icon ?? "dots"} />
              <span className="lbl">{t(label)}</span>
              {badge(href)}
            </Link>
          ))}
        </nav>
        {today && working && (
          <span className="sa-today">
            <span>{t("วันนี้ {n} ออเดอร์", { n: today.n })}</span>
            {today.sales != null && <strong>{baht(today.sales)}</strong>}
          </span>
        )}
        <span className="grow" />
        {walkinBtn}
        {status}
        {meBtn}
      </header>
      {split ? (
        <div className="sa-split">
          <aside className="sa-pane">
            <MoreList path={path} badges={badges} today={today} compact />
          </aside>
          <main className="sa-main">
            {notes}
            {children}
          </main>
        </div>
      ) : (
        <main className={`sa-main${board ? " fit" : ""}`}>
          {notes}
          {children}
        </main>
      )}
      {sheets}
      <UndoFloat />
    </div>
  );
}
