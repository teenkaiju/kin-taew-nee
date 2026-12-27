/** โค้ด: แจกลูกค้า (แอปออกส่วนลด) | ร้านออกเอง | ร้านใหม่ · ช่องที่เปิดอยู่จำไว้ในที่อยู่ ?kind= */
import { useState } from "react";
import { t } from "@/lib/i18n.ts";
import { CustomerCodes } from "../components/CustomerCodes.tsx";
import BillingPage from "./BillingPage.tsx";
import CodesPage from "./CodesPage.tsx";

const KINDS = [
  ["customer", "แจกลูกค้า"],
  ["shop", "ร้านออกเอง"],
  ["new", "ร้านใหม่"],
] as const;
type Kind = (typeof KINDS)[number][0];

export default function CodesHub() {
  const [kind, setKind] = useState<Kind>(() => {
    const k = new URLSearchParams(location.search).get("kind");
    return KINDS.find(([x]) => x === k)?.[0] ?? "customer";
  });
  const open = (k: Kind) => {
    setKind(k);
    history.replaceState(history.state, "", `/admin/codes?kind=${k}`);
  };
  return (
    <>
      <span className="adm-seg" role="group" aria-label={t("ชนิดของโค้ด")} style={{ alignSelf: "flex-start" }}>
        {KINDS.map(([k, label]) => (
          <button key={k} type="button" className={kind === k ? "on" : ""} aria-pressed={kind === k} onClick={() => open(k)}>
            {t(label)}
          </button>
        ))}
      </span>
      {kind === "shop" && <span className="adm-help">{t("โค้ดที่ร้านสร้างเอง ร้านเป็นคนออกส่วนลด ไม่มีการโอนคืน")}</span>}
      {kind === "customer" ? <CustomerCodes /> : kind === "shop" ? <CodesPage /> : <BillingPage view="shopcodes" />}
    </>
  );
}
