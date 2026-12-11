/** แอปแอดมิน: เข้าด้วย Google ที่ได้รับสิทธิ์เท่านั้น · บัญชีไม่มีสิทธิ์ → ใช้บัญชีอื่น */
import { Link } from "@/app/router.tsx";
import { useSession } from "@/app/session.tsx";
import { DevLoginForm, ProviderButton, TestLoginForm, logoutTo, useAuthConfig } from "@/features/auth/LoginOptions.tsx";
import { Loading } from "@/components/ui.tsx";
import { t } from "@/lib/i18n.ts";

export function AdminLogin({ reauth = false }: { reauth?: boolean }) {
  const cfg = useAuthConfig();
  if (!cfg) return <Loading />;
  return (
    <div className="entry-desk admin">
      <aside className="entry-side">
        <span className="brand-word">{t("กินแถวนี้")}</span>
        <span className="badge" style={{ alignSelf: "flex-start" }}>
          {t("เจ้าของเว็บ")}
        </span>
      </aside>
      <main className="entry-main stack">
        <h1 style={{ margin: 0 }}>{t("เข้าสู่ระบบแอดมิน")}</h1>
        <p className="muted" style={{ margin: 0 }}>
          {t("ใช้บัญชี Google ที่ได้รับสิทธิ์แอดมินเท่านั้น")}
        </p>
        {cfg.demo && (
          <section className="card stack demo-card" style={{ gap: 10 }}>
            <strong>{t("แอดมินทดลอง")}</strong>
            <span className="small muted">{t("เห็นเฉพาะร้าน ลูกค้า และออเดอร์ชุดทดลอง ดูได้อย่างเดียว ไม่เห็นข้อมูลจริงของใคร")}</span>
            <TestLoginForm as="admin" />
          </section>
        )}
        {reauth && <div className="notice">{t("แอดมินต้องเข้าด้วย Google เท่านั้น ออกแล้วเข้าใหม่ด้วย Google")}</div>}
        {cfg.google ? (
          <ProviderButton via="google" next="/admin" label={t("เข้าสู่ระบบด้วย Google")} />
        ) : (
          <>
            <div className="notice">{t("ยังไม่ได้ตั้งค่า Google ในเว็บนี้ ระหว่างนี้แอดมินเข้าด้วยรหัสทดสอบจากทีมงาน")}</div>
            <DevLoginForm cfg={cfg} open />
          </>
        )}
        <p className="small muted" style={{ margin: 0 }}>
          {t("เปิดการยืนยัน 2 ขั้นตอนในบัญชี Google นี้ไว้ ทุกการกระทำของแอดมินถูกเก็บในบันทึกการกระทำ")}
        </p>
      </main>
    </div>
  );
}

export function AdminDenied() {
  const { me, reload } = useSession();
  const u = me?.user;
  if (!u) return null;
  return (
    <div className="phone">
      <div className="phone-body" style={{ justifyContent: "center", gap: 12 }}>
        <h1 style={{ margin: 0 }}>{t("บัญชีนี้ไม่มีสิทธิ์แอดมิน")}</h1>
        <p className="muted" style={{ margin: 0 }}>
          {u.is_demo ? t("บัญชีทดลองเข้าแอปแอดมินไม่ได้") : t("ตอนนี้เข้าอยู่ด้วย {0} ถ้าคุณเป็นแอดมิน ออกแล้วเข้าใหม่ด้วยบัญชีที่ได้รับสิทธิ์", { 0: u.email || u.name })}
        </p>
        <button className="btn primary block" onClick={() => logoutTo(reload, "/admin")}>
          {t("ใช้บัญชีอื่น")}
        </button>
        <Link href="/" className="btn block">
          {t("ไปหน้าสั่งอาหาร")}
        </Link>
      </div>
    </div>
  );
}
