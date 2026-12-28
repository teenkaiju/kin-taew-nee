/** แถบบนของแอปลูกค้าบนจอกว้าง: สั่งจาก · ค้นหา · เมนูหลักเป็นแคปซูลเดียว · กระดิ่ง (แทนแถบล่างของมือถือ) */
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link, navigate } from "@/app/router.tsx";
import { useSession } from "@/app/session.tsx";
import { setFinder, useFinder } from "@/lib/finder.ts";
import { t } from "@/lib/i18n.ts";
import { useMyLocation } from "@/lib/location.ts";
import { useSpot } from "@/lib/spot-name.ts";
import { PlaceSheet } from "@/features/customer/components/PlaceSheet.tsx";
import { BellIcon, replay, toast, usePrevious } from "@/lib/motion.tsx";
import { useChatUnread } from "@/features/customer/components/ChatNotifier.tsx";
import { TAB_ICONS, type CustomerTab } from "@/features/customer/components/TabBar.tsx";
import { WideIcon } from "./kit.tsx";

export function MainBar({ path, active }: { path: string; active?: CustomerTab }) {
  const { me } = useSession();
  const chatUnread = useChatUnread();
  const q = useFinder();
  const [loc, askLoc] = useMyLocation();
  const spot = useSpot(loc);
  const [naming, setNaming] = useState(false);
  const [asking, setAsking] = useState(false);
  // กระดิ่งส่ายครั้งเดียวเมื่อมีแจ้งเตือนใหม่
  const bell = useRef<HTMLSpanElement>(null);
  const unread = me?.unread ?? 0;
  const before = usePrevious(unread);
  useEffect(() => {
    if (unread > (before ?? 0)) replay(bell.current, "an-wiggle");
  }, [unread, before]);

  const login = (to: string) => (me?.user ? to : `/login?next=${encodeURIComponent(to)}`);
  const tab = (key: CustomerTab, href: string, label: string, badge = 0) => (
    <Link href={href} className={active === key ? "on" : ""} aria-current={active === key ? "page" : undefined} aria-label={label}>
      <svg
        width="21"
        height="21"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d={TAB_ICONS[key]} />
      </svg>
      <span className="lbl">{label}</span>
      {badge > 0 && (
        <>
          <span key={badge} className="w-count an-pop" aria-hidden="true">
            {badge > 99 ? "99+" : badge}
          </span>
          <span className="sr-only">{t("ยังไม่อ่าน {0}", { 0: badge })}</span>
        </>
      )}
    </Link>
  );
  return (
    <header className="w-bar w-main-bar">
      <img className="w-logo" src="/icons/icon-192.png" alt="" width="48" height="48" />
      <button
        type="button"
        className="w-place"
        disabled={asking}
        aria-label={loc ? t("สั่งจาก {0} แตะเพื่อตั้งชื่อที่นี่", { 0: spot.text }) : t("สั่งจากร้านหลัง มจพ. แตะเพื่อใช้ตำแหน่งปัจจุบัน")}
        onClick={() => {
          if (loc) return setNaming(true);
          setAsking(true);
          askLoc()
            .catch((e) => toast(t(e.message)))
            .finally(() => setAsking(false));
        }}
      >
        <span>{t("สั่งจาก")}</span>
        <strong>{spot.text}</strong>
      </button>
      {naming && createPortal(<PlaceSheet loc={loc} spot={spot} askLoc={askLoc} onClose={() => setNaming(false)} />, document.body)}
      <label className="w-search">
        <WideIcon name="search" />
        <input
          type="search"
          enterKeyHint="search"
          placeholder={t("ค้นหาร้านหรือเมนู")}
          aria-label={t("ค้นหาร้านหรือเมนู")}
          value={q}
          onFocus={() => path !== "/" && navigate("/")}
          onChange={(e) => setFinder(e.target.value)}
        />
      </label>
      <nav className="w-tabs" aria-label={t("เมนูหลัก")}>
        {tab("home", "/", t("หน้าแรก"))}
        {tab("spin", "/spin", t("จับฉลาก"))}
        {tab("orders", login("/orders"), t("ออเดอร์"))}
        {tab("chats", login("/chats"), t("แชท"), me?.user ? chatUnread : 0)}
        {tab("account", login("/account"), t("บัญชี"))}
      </nav>
      {me?.user ? (
        <Link href="/notifications" className="w-round s52" aria-label={unread ? t("การแจ้งเตือน ยังไม่อ่าน {0}", { 0: unread }) : t("การแจ้งเตือน")}>
          <span ref={bell} style={{ display: "inline-flex", transformOrigin: "50% 10%" }}>
            <BellIcon />
          </span>
          {!!unread && <span key={unread} className="dot an-pop" aria-hidden="true" />}
        </Link>
      ) : (
        me && (
          <Link href="/login" className="w-btn ink w-login">
            {t("เข้าสู่ระบบ")}
          </Link>
        )
      )}
    </header>
  );
}
