/** บัญชีที่เชื่อมไว้ (ดีไซน์ AcctLinked): บัญชีที่ใช้เข้าสู่ระบบอยู่ · LINE/Apple ยังเชื่อมเพิ่มไม่ได้ (เร็ว ๆ นี้) */
import { Loading } from "@/components/ui.tsx";
import { t } from "@/lib/i18n.ts";
import { AcctIcon, AcctSubpage, providerName, useSignedIn } from "./AccountSettingsPage.tsx";

const PROVIDERS = [
  { key: "google", mark: "G", cls: "g" },
  { key: "line", mark: "L", cls: "l" },
  { key: "apple", mark: "A", cls: "a" },
] as const;

export default function AccountLinkedPage() {
  const user = useSignedIn("/account/linked");
  if (!user) return <Loading />;
  // เข้าด้วยอะไรก็ตามที่ไม่ใช่ LINE/Apple (Google, รหัสทดสอบ) = แสดงเป็น Google
  const linked = user.via === "line" || user.via === "apple" ? user.via : "google";
  return (
    <AcctSubpage back="/account/settings" title={t("บัญชีที่เชื่อมไว้")}>
      <ul className="acct-card acct-linked" aria-label={t("บัญชีที่เชื่อมไว้")}>
        {PROVIDERS.map((p) => {
          const on = p.key === linked;
          return (
            <li key={p.key} className={`acct-row static${on ? "" : " soon"}`} aria-disabled={on ? undefined : true}>
              <span className="acct-linked-main">
                <span className={`acct-prov ${p.cls}`} aria-hidden="true">
                  {p.mark}
                </span>
                <span className="acct-row-text">
                  <span>{providerName(p.key)}</span>
                  <span className="acct-row-sub">{on ? t("{0} · ใช้เข้าสู่ระบบ", { 0: user.email }) : t("เร็ว ๆ นี้")}</span>
                </span>
              </span>
              {on ? (
                <span className="acct-linked-state">
                  <AcctIcon name="check" size={16} />
                  {t("เชื่อมแล้ว")}
                </span>
              ) : (
                <span className="acct-linked-state">{t("เร็ว ๆ นี้")}</span>
              )}
            </li>
          );
        })}
      </ul>
      <p className="acct-note">
        {t("เชื่อมได้หลายบัญชี เข้าสู่ระบบด้วยอันไหนก็เป็นบัญชีเดียวกัน ต้องเหลืออย่างน้อย 1 บัญชีไว้เข้าสู่ระบบ จึงยกเลิก {0} ไม่ได้ตอนนี้", {
          0: providerName(linked),
        })}
      </p>
    </AcctSubpage>
  );
}
