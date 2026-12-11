/** แอปร้านค้า: หน้าเข้าสู่ระบบ (ยังไม่เข้า) และหน้าเลือก "เปิดร้านใหม่ / เข้าร่วมร้าน" (บัญชีที่ยังไม่อยู่ในร้านไหน) */
import { Link } from "@/app/router.tsx";
import { useSession } from "@/app/session.tsx";
import { DemoCard, DevLoginForm, ProviderButtons, logoutTo, useAuthConfig } from "@/features/auth/LoginOptions.tsx";
import { Loading } from "@/components/ui.tsx";
import { LangSwitch } from "@/components/LangSwitch.tsx";
import { t, locale } from "@/lib/i18n.ts";

export function ShopLogin({ next }: { next: string }) {
  const cfg = useAuthConfig();
  if (!cfg) return <Loading />;
  const providers = cfg.google || !!cfg.line;
  return (
    <div className="entry-desk">
      <aside className="entry-side">
        <span className="brand-word">{t("กินแถวนี้")}</span>
        <span className="badge brand" style={{ alignSelf: "flex-start" }}>
          {t("สำหรับร้านค้า")}
        </span>
        <p>{t("รับออเดอร์ ตอบแชทลูกค้า ดูยอดขาย เงินเข้าพร้อมเพย์ร้านโดยตรง")}</p>
      </aside>
      <main className="entry-main stack">
        <div className="row between">
          <h1 style={{ margin: 0 }}>{t("เข้าสู่ระบบร้านค้า")}</h1>
          <LangSwitch />
        </div>
        <p className="muted" style={{ margin: 0 }}>
          {t("เจ้าของร้านและพนักงานเข้าที่นี่ ใช้บัญชีเดียวกับตอนสั่งอาหารได้")}
        </p>
        <ProviderButtons cfg={cfg} next={next} />
        {cfg.demo && <DemoCard primary={!providers} focus="shop" />}
        <DevLoginForm cfg={cfg} open={!providers && !cfg.demo} />
        <div className="card stack" style={{ gap: 8 }}>
          <strong className="small">{t("เข้าแล้วเลือกได้")}</strong>
          <span className="small">
            <b>{t("ยังไม่มีร้าน")}</b> · {t("สมัครเปิดร้าน ทีมงานตรวจก่อนเปิดรับออเดอร์")}
          </span>
          <span className="small">
            <b>{t("เป็นพนักงานร้าน")}</b> · {t("ใส่รหัสเชิญ 6 ตัวที่เจ้าของร้านส่งให้")}
          </span>
        </div>
        <p className="small muted" style={{ margin: 0 }}>
          {t("ครั้งแรกที่เข้าใช้ จะให้อ่านและกดยอมรับ")} <Link href="/terms">{t("ข้อกำหนดการใช้งาน")}</Link> {t("และ")}{" "}
          <Link href="/privacy">{t("นโยบายความเป็นส่วนตัว")}</Link>
        </p>
        <Link href="/" className="small">
          {t("มาสั่งอาหาร? ไปหน้าลูกค้า")}
        </Link>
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
  return (
    <div className="phone">
      <div className="phone-body">
        {removed && (
          <div className="card stack" style={{ gap: 6 }}>
            <strong>{t("คุณไม่ได้อยู่ในร้าน {0} แล้ว", { 0: removed.name })}</strong>
            <span className="small">
              {t("เจ้าของร้านเอาบัญชีนี้ออกจากทีมเมื่อ {0} ถ้าไม่ได้ตั้งใจ บอกเจ้าของร้านให้ส่งรหัสเชิญใหม่", {
                0: new Date(removed.at * 1000).toLocaleString(locale(), { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }),
              })}
            </span>
            <span className="small muted">{t("บัญชีของคุณยังใช้สั่งอาหารได้ตามปกติ")}</span>
          </div>
        )}
        <div className="stack" style={{ gap: 4 }}>
          <h1 style={{ margin: 0 }}>{t("สวัสดี {0}", { 0: u.nickname || u.name || t("ผู้ใช้") })}</h1>
          <p className="muted" style={{ margin: 0 }}>
            {t("บัญชีนี้ยังไม่ได้อยู่ในร้านไหน จะทำอะไรต่อ")}
          </p>
        </div>
        {u.is_demo && <DemoCard primary focus="shop" />}
        {!u.is_demo && (
          <>
            <Link href="/shop/register" className="card stack choose-card" style={{ gap: 2 }}>
              <strong>{t("เปิดร้านใหม่")}</strong>
              <span className="small muted">{t("กรอกข้อมูลร้าน พร้อมเพย์ และรูป 3 ขั้น แล้วรอทีมงานตรวจ")}</span>
            </Link>
            <Link href="/shop/join" className="card stack choose-card" style={{ gap: 2 }}>
              <strong>{removed ? t("ใส่รหัสเชิญใหม่") : t("เข้าร่วมร้านด้วยรหัสเชิญ")}</strong>
              <span className="small muted">{t("สำหรับพนักงานหน้าร้าน ครัว หรือพนักงานส่ง")}</span>
            </Link>
          </>
        )}
        <div className="row between wrap small muted">
          <span>{via && u.email ? t("เข้าด้วย {0} · {1}", { 0: via, 1: u.email }) : u.email}</span>
          <button className="btn sm" onClick={() => logoutTo(reload, "/shop")}>
            {t("ใช้บัญชีอื่น")}
          </button>
        </div>
        <Link href="/" className="small">
          {t("ไปหน้าสั่งอาหาร")}
        </Link>
      </div>
    </div>
  );
}
