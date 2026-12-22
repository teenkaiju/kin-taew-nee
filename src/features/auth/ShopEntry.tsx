/** แอปร้านค้า: หน้าเข้าสู่ระบบ (ยังไม่เข้า) และหน้าเลือก "เปิดร้านใหม่ / เข้าร่วมร้าน" (บัญชีที่ยังไม่อยู่ในร้านไหน) — ตามแคนวาส Login-S-* */
import type { ReactNode } from "react";
import { Link } from "@/app/router.tsx";
import { useSession } from "@/app/session.tsx";
import { DemoCard, DevLoginForm, ProviderButtons, logoutTo, useAuthConfig } from "@/features/auth/LoginOptions.tsx";
import { Loading } from "@/components/ui.tsx";
import { LangSwitch } from "@/components/LangSwitch.tsx";
import { useNarrow } from "@/lib/use-narrow.ts";
import { t, locale } from "@/lib/i18n.ts";

const Ic = ({ size = 22, children }: { size?: number; children: ReactNode }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
    {children}
  </svg>
);
const StoreIc = () => (
  <Ic>
    <path d="M4 10l1.5-5h13L20 10" />
    <path d="M4 10v9h16v-9" />
    <path d="M4 10c0 1.7 1.3 3 3 3s3-1.3 3-3c0 1.7 1.3 3 3 3s3-1.3 3-3c0 1.7 1.3 3 3 3" />
  </Ic>
);
const KeyIc = () => (
  <Ic>
    <circle cx="8" cy="15" r="4" />
    <path d="M11 12l9-9M16 7l3 3" />
  </Ic>
);
const Chev = () => (
  <span className="chev">
    <Ic size={18}>
      <path d="M9 5l7 7-7 7" />
    </Ic>
  </span>
);

/** การ์ดตัวเลือกใหญ่ (ไอคอนวงกลม + หัวข้อ + คำอธิบาย + ลูกศร) */
function ChoiceCard({ href, icon, title, sub, on = false }: { href?: string; icon: ReactNode; title: string; sub: string; on?: boolean }) {
  const body = (
    <>
      <span className="ic">{icon}</span>
      <span className="txt">
        <strong>{title}</strong>
        <span>{sub}</span>
      </span>
      {href && <Chev />}
    </>
  );
  return href ? (
    <Link href={href} className={on ? "shop-choice on" : "shop-choice"} aria-current={on ? "step" : undefined}>
      {body}
    </Link>
  ) : (
    <div className="shop-choice">{body}</div>
  );
}

export function ShopLogin({ next }: { next: string }) {
  const cfg = useAuthConfig();
  const narrow = useNarrow();
  if (!cfg) return <Loading />;
  const providers = cfg.google || !!cfg.line;
  const terms = (
    <p className="small muted shop-entry-terms">
      {t("ครั้งแรกที่เข้าใช้ จะให้อ่านและกดยอมรับ")} <Link href="/terms">{t("ข้อกำหนดการใช้งาน")}</Link> {t("และ")} <Link href="/privacy">{t("นโยบายความเป็นส่วนตัว")}</Link>
    </p>
  );
  // กดเลือก "สมัครร้าน / ใส่รหัสเชิญ" ก่อนเข้าสู่ระบบได้: ไปที่ /shop/register หรือ /shop/join
  // ซึ่งยังไม่ได้เข้าระบบก็ขึ้นหน้านี้ แต่ next เปลี่ยน → เข้าสู่ระบบเสร็จแล้วไปหน้านั้นทันที
  const picked = next === "/shop/register" || next === "/shop/join";
  const choices = (
    <>
      <div className="shop-or">{picked ? t("เลือกแล้ว เข้าสู่ระบบด้านบน แล้วไปต่อให้ทันที") : t("เลือกก่อนก็ได้ เข้าสู่ระบบแล้วไปต่อทันที")}</div>
      <ChoiceCard href="/shop/register" on={next === "/shop/register"} icon={<StoreIc />} title={t("ยังไม่มีร้าน")} sub={t("สมัครเปิดร้าน ทีมงานตรวจก่อนเปิดรับออเดอร์")} />
      <ChoiceCard href="/shop/join" on={next === "/shop/join"} icon={<KeyIc />} title={t("เป็นพนักงานร้าน")} sub={t("ใส่รหัสเชิญ 6 ตัวที่เจ้าของร้านส่งให้")} />
    </>
  );
  const login = (
    <>
      <ProviderButtons cfg={cfg} next={next} />
      {cfg.demo && <DemoCard primary={!providers} focus="shop" />}
      <DevLoginForm cfg={cfg} open={!providers && !cfg.demo} />
    </>
  );
  if (narrow)
    return (
      <div className="phone shop-entry-m">
        <div className="shop-entry-top">
          <h1>{t("สำหรับร้านค้า")}</h1>
          <LangSwitch />
        </div>
        <div className="shop-entry-brand">
          <img src="/icons/logo-256.png" alt={t("ไอคอนกินแถวนี้")} width={64} height={64} />
          <span className="stack" style={{ gap: 2 }}>
            <strong>{t("กินแถวนี้ ร้านค้า")}</strong>
            <span className="muted">{t("เจ้าของร้านและพนักงานเข้าที่นี่")}</span>
          </span>
        </div>
        <div className="shop-entry-body">
          {login}
          {choices}
        </div>
        <div className="shop-entry-foot plain">
          {terms}
          <Link href="/" className="shop-entry-cust">
            {t("มาสั่งอาหาร? ไปหน้าลูกค้า")}
          </Link>
        </div>
      </div>
    );
  return (
    <div className="shop-entry-desk">
      <section className="shop-entry-side">
        <img src="/icons/logo-256.png" alt={t("ไอคอนกินแถวนี้")} width={112} height={112} />
        <h1>
          {t("กินแถวนี้")}
          <br />
          {t("สำหรับร้านค้า")}
        </h1>
        <p>{t("รับออเดอร์ ตอบแชทลูกค้า ดูยอดขาย เงินเข้าพร้อมเพย์ร้านโดยตรง")}</p>
      </section>
      <main className="shop-entry-main">
        <div className="shop-entry-col">
          <div className="row between">
            <h2>{t("เข้าสู่ระบบร้านค้า")}</h2>
            <LangSwitch />
          </div>
          <span className="shop-entry-lead">{t("เจ้าของร้านและพนักงานเข้าที่นี่ ใช้บัญชีเดียวกับตอนสั่งอาหารได้")}</span>
          {login}
          {choices}
          {terms}
          <Link href="/" className="shop-entry-cust">
            {t("มาสั่งอาหาร? ไปหน้าลูกค้า")}
          </Link>
        </div>
      </main>
    </div>
  );
}

export function ShopChoose() {
  const { me, reload } = useSession();
  const u = me?.user;
  if (!u) return null;
  const removed = me?.removed_from;
  const via = u.via === "line" ? "LINE" : u.via === "google" ? "Google" : null;
  if (removed && !u.is_demo)
    return (
      <div className="phone shop-removed">
        <div className="shop-removed-body">
          <span className="shop-removed-ic">
            <Ic size={30}>
              <path d="M4 10l1.5-5h13L20 10v9H4z" />
              <path d="M9 14h6" />
            </Ic>
          </span>
          <strong className="shop-removed-title">{t("คุณไม่ได้อยู่ในร้าน {0} แล้ว", { 0: removed.name })}</strong>
          <span className="shop-removed-text">
            {t("เจ้าของร้านเอาบัญชีนี้ออกจากทีมเมื่อ {0} ถ้าไม่ได้ตั้งใจ บอกเจ้าของร้านให้ส่งรหัสเชิญใหม่", {
              0: new Date(removed.at * 1000).toLocaleString(locale(), { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }),
            })}
          </span>
          <div className="shop-ok-box">
            <Ic size={18}>
              <circle cx="12" cy="12" r="9" />
              <path d="M8 12l3 3 5-6" />
            </Ic>
            <span>{t("บัญชีของคุณยังใช้สั่งอาหารได้ตามปกติ")}</span>
          </div>
        </div>
        <div className="shop-entry-foot">
          <Link href="/shop/join" className="btn primary block shop-big-btn">
            {t("ใส่รหัสเชิญใหม่")}
          </Link>
          <Link href="/" className="btn block shop-big-btn shop-text-btn">
            {t("ไปหน้าสั่งอาหาร")}
          </Link>
          <Link href="/shop/register" className="small" style={{ textAlign: "center" }}>
            {t("หรือเปิดร้านใหม่")}
          </Link>
        </div>
      </div>
    );
  return (
    <div className="phone shop-choose">
      <div className="shop-choose-head">
        <img src="/icons/logo-256.png" alt={t("ไอคอนกินแถวนี้")} width={56} height={56} />
        <h1>{t("สวัสดี {0}", { 0: u.nickname || u.name || t("ผู้ใช้") })}</h1>
        <span className="shop-entry-lead">{t("บัญชีนี้ยังไม่ได้อยู่ในร้านไหน จะทำอะไรต่อ")}</span>
      </div>
      <div className="shop-entry-body">
        {u.is_demo && <DemoCard primary focus="shop" />}
        {!u.is_demo && (
          <>
            <ChoiceCard href="/shop/register" icon={<StoreIc />} title={t("เปิดร้านใหม่")} sub={t("กรอกข้อมูลร้าน พร้อมเพย์ และรูป 3 ขั้น แล้วรอทีมงานตรวจ")} />
            <ChoiceCard href="/shop/join" icon={<KeyIc />} title={t("เข้าร่วมร้านด้วยรหัสเชิญ")} sub={t("สำหรับพนักงานหน้าร้าน ครัว หรือพนักงานส่ง")} />
          </>
        )}
      </div>
      <div className="shop-entry-foot">
        <span className="small muted" style={{ textAlign: "center" }}>
          {via && u.email ? t("เข้าด้วย {0} · {1}", { 0: via, 1: u.email }) : u.email}
        </span>
        <button className="btn block shop-big-btn shop-text-btn" onClick={() => logoutTo(reload, "/shop")}>
          {t("ใช้บัญชีอื่น")}
        </button>
        <Link href="/" className="small" style={{ textAlign: "center" }}>
          {t("ไปหน้าสั่งอาหาร")}
        </Link>
      </div>
    </div>
  );
}
