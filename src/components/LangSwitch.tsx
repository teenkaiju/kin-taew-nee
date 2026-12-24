import { setLang, useLang } from "@/lib/i18n.ts";

/** สลับภาษา ไทย / English · short = ที่แคบ ใช้ EN */
export function LangSwitch({ short = false }: { short?: boolean }) {
  const lang = useLang();
  return (
    <div className="lang-switch" role="group" aria-label="ภาษา / Language">
      <button type="button" className={lang === "th" ? "on" : ""} aria-pressed={lang === "th"} onClick={() => setLang("th")}>
        ไทย
      </button>
      <button type="button" className={lang === "en" ? "on" : ""} aria-pressed={lang === "en"} onClick={() => setLang("en")}>
        {short ? "EN" : "English"}
      </button>
    </div>
  );
}
