/** แอปแอดมิน: เข้าด้วย Google ที่ได้รับสิทธิ์เท่านั้น · บัญชีไม่มีสิทธิ์ → ใช้บัญชีอื่น (แคนวาส Login-A-Desk / Login-A-Denied) */
import { Link } from "@/app/router.tsx";
import { useSession } from "@/app/session.tsx";
import { DevLoginForm, ProviderButton, TestLoginForm, logoutTo, useAuthConfig } from "@/features/auth/LoginOptions.tsx";
import { Loading } from "@/components/ui.tsx";
import { Icon, Note } from "@/features/admin/components/AdminLayout.tsx";
import { t } from "@/lib/i18n.ts";

export function AdminLogin({ reauth = false }: { reauth?: boolean }) {
  const cfg = useAuthConfig();
  if (!cfg) return <Loading />;
  return (
    <div className="adm-entry">
      <main className="adm-entry-card">
        <div className="adm-entry-brand">
          <img src="/icons/logo-256.png" alt={t("ไอคอนกินแถวนี้")} width={56} height={56} />
          <span>
            <strong>{t("กินแถวนี้")}</strong>
            <span>{t("เจ้าของเว็บ")}</span>
          </span>
        </div>
        <h1>{t("เข้าสู่ระบบแอดมิน")}</h1>
        <p className="lead">{t("ใช้บัญชี Google ที่ได้รับสิทธิ์แอดมินเท่านั้น")}</p>
        {reauth && <Note tone="warn">{t("แอดมินต้องเข้าด้วย Google เท่านั้น ออกแล้วเข้าใหม่ด้วย Google")}</Note>}
        {cfg.google ? (
          <ProviderButton via="google" next="/admin" label={t("เข้าสู่ระบบด้วย Google")} />
        ) : (
          <>
            <Note tone="warn">{t("ยังไม่ได้ตั้งค่า Google ในเว็บนี้ ระหว่างนี้แอดมินเข้าด้วยรหัสทดสอบจากทีมงาน")}</Note>
            <DevLoginForm cfg={cfg} open />
          </>
        )}
        <Note tone="grey" icon="shield">
          {t("เปิดการยืนยัน 2 ขั้นตอนในบัญชี Google นี้ไว้ ทุกการกระทำของแอดมินถูกเก็บในบันทึกการกระทำ")}
        </Note>
        {cfg.demo && (
          <section className="adm-card tight" style={{ gap: 10 }}>
            <strong>{t("แอดมินทดลอง")}</strong>
            <span className="small muted">{t("เห็นเฉพาะร้าน ลูกค้า และออเดอร์ชุดทดลอง ดูได้อย่างเดียว ไม่เห็นข้อมูลจริงของใคร")}</span>
            <TestLoginForm as="admin" />
          </section>
        )}
      </main>
    </div>
  );
}

export function AdminDenied() {
  const { me, reload } = useSession();
  const u = me?.user;
  if (!u) return null;
  return (
    <div className="adm-entry">
      <main className="adm-entry-card denied">
        <div className="adm-entry-mark">
          <Icon name="ban" size={26} />
        </div>
        <h1>{t("บัญชีนี้ไม่มีสิทธิ์แอดมิน")}</h1>
        <p className="lead">
          {u.is_demo ? t("บัญชีทดลองเข้าแอปแอดมินไม่ได้") : t("ตอนนี้เข้าอยู่ด้วย {0} ถ้าคุณเป็นแอดมิน ออกแล้วเข้าใหม่ด้วยบัญชีที่ได้รับสิทธิ์", { 0: u.email || u.name })}
        </p>
        <button className="btn primary block" onClick={() => logoutTo(reload, "/admin")}>
          {t("ใช้บัญชีอื่น")}
        </button>
        <Link href="/" className="btn block ghost">
          {t("ไปหน้าสั่งอาหาร")}
        </Link>
      </main>
    </div>
  );
}
