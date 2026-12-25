/** แอปร้านค้า: หน้าเข้าสู่ระบบ (เลือกได้เลยว่ามีร้านแล้ว เปิดร้านใหม่ หรือเป็นพนักงาน) และหน้าเลือกทางของบัญชีที่ยังไม่อยู่ในร้านไหน */
import { useState } from "react";
import { Link, navigate } from "@/app/router.tsx";
import { useSession } from "@/app/session.tsx";
import { AuthProviders, DemoCard, TryOut, logoutTo, useAuthConfig, useGoing, useLoginProblem, useOpening } from "@/features/auth/LoginOptions.tsx";
import { EmailFlow } from "@/features/auth/EmailFlow.tsx";
import { AuthAlert, AuthButton, AuthFoot, AuthHead, AuthNote, AuthStage, ChoiceTiles, Ic } from "@/features/auth/kit/AuthKit.tsx";
import { AuthCard, IC } from "@/features/auth/kit/AuthParts.tsx";
import { Loading } from "@/components/ui.tsx";
import { LangSwitch } from "@/components/LangSwitch.tsx";
import { useWide } from "@/lib/use-wide.ts";
import { t, locale } from "@/lib/i18n.ts";

type Who = "have" | "open" | "staff";
/** เลือกแล้ว next เปลี่ยนตาม → เข้าสู่ระบบเสร็จไปหน้านั้นทันที */
const GO: Record<Who, string> = { have: "/shop", open: "/shop/register", staff: "/shop/join" };

export function ShopLogin({ next, errorKey = "" }: { next: string; errorKey?: string }) {
  const cfg = useAuthConfig();
  const wide = useWide();
  const [email, setEmail] = useState(false);
  const [going, setGoing] = useGoing();
  const problem = useLoginProblem(errorKey);
  const opening = useOpening(!errorKey);
  if (!cfg) return <Loading />;
  if (email && cfg.email) return <EmailFlow brand="shop" next={next} onBack={() => setEmail(false)} />;
  const who: Who = next === GO.open ? "open" : next === GO.staff ? "staff" : "have";
  const hint: Record<Who, string> = {
    have: t("เข้าแล้วไปหน้าออเดอร์ทันที"),
    open: t("กรอก 3 ขั้น ทีมงานตรวจก่อนเปิดรับออเดอร์"),
    staff: t("เตรียมรหัสเชิญ 6 ตัวจากเจ้าของร้าน"),
  };
  const anyProvider = cfg.google || !!cfg.line;
  return (
    <AuthStage
      brand="shop"
      hero
      mood={going ? "busy" : problem ? (problem.calm ? "still" : "error") : opening ? "open" : "idle"}
      title={t("กินแถวนี้ ร้านค้า")}
      sub={t("รับออเดอร์ ตอบแชท ดูยอดขาย")}
      corner={<LangSwitch short />}
    >
      {wide && <h2 className="ak-h2">{t("เข้าสู่ระบบ")}</h2>}
      <ChoiceTiles
        label={t("คุณเข้าในฐานะอะไร")}
        picked={[who]}
        onPick={(k) => k !== who && navigate(GO[k], true)}
        items={[
          { key: "have", icon: <Ic d={IC.clip} size={26} />, label: t("มีร้านแล้ว") },
          { key: "open", icon: <Ic d={IC.store} size={26} />, label: t("เปิดร้านใหม่") },
          { key: "staff", icon: <Ic d={IC.key} size={26} />, label: t("เป็นพนักงาน") },
        ]}
      />
      {problem ? (
        problem.calm ? (
          <AuthNote>{problem.text}</AuthNote>
        ) : (
          <AuthAlert>{problem.text}</AuthAlert>
        )
      ) : (
        <p className="ak-under" role="status">
          {hint[who]}
        </p>
      )}
      <AuthProviders cfg={cfg} next={next} going={going} onGo={setGoing} again={!!problem} />
      {cfg.email && (
        <div className={going ? "ak-dim" : undefined}>
          <AuthButton kind={anyProvider ? "line" : "main"} icon={<Ic d={IC.mail} />} onClick={() => setEmail(true)}>
            {t("ใช้อีเมลและรหัสผ่าน")}
          </AuthButton>
        </div>
      )}
      <p className="ak-fine">
        {t("ใช้บัญชีเดียวกับตอนสั่งอาหารได้")}
        <br />
        {t("ครั้งแรกจะให้อ่าน")} <Link href="/terms">{t("ข้อตกลง")}</Link> {t("และ")} <Link href="/privacy">{t("ความเป็นส่วนตัว")}</Link> {t("ก่อน")}
        <br />
        <Link href="/">{t("มาสั่งอาหาร? ไปหน้าลูกค้า")}</Link>
      </p>
      <TryOut cfg={cfg} focus="shop" />
    </AuthStage>
  );
}

export function ShopChoose() {
  const { me, reload } = useSession();
  const u = me?.user;
  if (!u) return null;
  const removed = me?.removed_from;
  const out = () => logoutTo(reload, "/shop");
  if (removed && !u.is_demo)
    return (
      <AuthStage brand="shop" mood="error">
        <AuthHead
          title={t("คุณไม่ได้อยู่ในร้าน {0} แล้ว", { 0: removed.name })}
          sub={t("เจ้าของร้านเอาบัญชีนี้ออกจากทีมเมื่อ {0} ถ้าไม่ได้ตั้งใจ บอกเจ้าของร้านให้ส่งรหัสเชิญใหม่", {
            0: new Date(removed.at * 1000).toLocaleString(locale(), { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }),
          })}
        />
        <AuthNote icon={<Ic d={IC.check} />}>{t("บัญชีของคุณยังใช้สั่งอาหารได้ตามปกติ")}</AuthNote>
        <AuthFoot>
          <AuthButton onClick={() => navigate("/shop/join")}>{t("ใส่รหัสเชิญใหม่")}</AuthButton>
          <AuthButton kind="line" onClick={() => navigate("/shop/register")}>
            {t("เปิดร้านใหม่")}
          </AuthButton>
          <AuthButton kind="text" onClick={() => navigate("/")}>
            {t("ไปหน้าสั่งอาหาร")}
          </AuthButton>
        </AuthFoot>
      </AuthStage>
    );
  return (
    <AuthStage brand="shop" roomy>
      <AuthHead title={t("เริ่มแบบไหนดี")} sub={t("บัญชีนี้ยังไม่ได้อยู่ในร้านไหน")} />
      {u.is_demo ? (
        <DemoCard focus="shop" />
      ) : (
        <div className="ak-cards">
          <AuthCard href="/shop/register" icon={IC.store} title={t("เปิดร้านใหม่")} sub={t("กรอก 3 ขั้น ทีมงานตรวจก่อนเปิดรับออเดอร์")} />
          <AuthCard href="/shop/join" icon={IC.key} title={t("เข้าร่วมร้าน")} sub={t("ใช้รหัสเชิญ 6 ตัวจากเจ้าของร้าน")} />
        </div>
      )}
      <AuthNote icon={<Ic d={IC.team} />}>{t("เข้าผิดบัญชีหรือเปล่า ตอนนี้ใช้ {0}", { 0: u.email || u.nickname || u.name || t("ผู้ใช้") })}</AuthNote>
      <AuthFoot>
        <AuthButton kind="text" onClick={out}>
          {t("ออกจากระบบ")}
        </AuthButton>
        {!u.is_demo && (
          <AuthButton kind="text" onClick={() => navigate("/shop/delete")}>
            {t("ลบบัญชี")}
          </AuthButton>
        )}
        <AuthButton kind="text" onClick={() => navigate("/")}>
          {t("ไปหน้าสั่งอาหาร")}
        </AuthButton>
      </AuthFoot>
    </AuthStage>
  );
}
