/** ส่วนลดเติม Token ในหน้า เงิน › Token: รายการ และเปิด/ปิด · สร้างที่ /admin/token-promo */
import { useEffect, useState } from "react";
import { api } from "@/lib/api.ts";
import { Link } from "@/app/router.tsx";
import { ErrorBox } from "@/components/ui.tsx";
import { locale, t } from "@/lib/i18n.ts";
import { toast } from "@/lib/motion.tsx";
import { dayMonth } from "../lib/format.ts";
import { Icon } from "./AdminLayout.tsx";
import { ask } from "./Ask.tsx";

export type Promo = {
  id: string;
  name: string;
  kind: "pct" | "add";
  value: number;
  min_amount: number;
  audience: "all" | "first" | "some";
  starts_at: number;
  ends_at: number | null;
  active: number;
  used: number;
  used_shops: number;
  cost: number;
  bonus: number;
  shops: { id: string; name: string }[];
};
const n = (v: number) => v.toLocaleString(locale());

export function TokenPromos() {
  const [d, setD] = useState<{ promos: Promo[]; now: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    api<{ promos: Promo[]; now: number }>("/admin/token-promos")
      .then(setD)
      .catch((e) => setError(e.message));
  }, []);
  async function toggle(p: Promo) {
    if (p.active && !(await ask({ title: t("ปิดส่วนลด {0}?", { 0: p.name }), body: t("ร้านใช้เพิ่มไม่ได้ QR ที่ร้านสร้างไปแล้วยังได้ราคาเดิม"), ok: t("ปิดส่วนลด") }))) return;
    try {
      setD(await api(`/admin/token-promos/${p.id}/active`, { method: "POST", json: { active: !p.active } }));
      toast(p.active ? t("ปิด {0} แล้ว", { 0: p.name }) : t("เปิด {0} แล้ว", { 0: p.name }));
    } catch (e: any) {
      setError(e.message);
    }
  }
  const state = (p: Promo): [string, string] =>
    !p.active
      ? ["", t("ปิดอยู่")]
      : p.ends_at != null && p.ends_at <= d!.now
        ? ["", t("จบแล้ว")]
        : p.starts_at > d!.now
          ? ["info", t("เริ่ม {0}", { 0: dayMonth(p.starts_at) })]
          : ["ok", p.ends_at ? t("ถึง {0}", { 0: dayMonth(p.ends_at - 1) }) : t("เปิดอยู่")];
  return (
    <section className="adm-section" aria-labelledby="promos-h">
      <div className="adm-card-head">
        <div>
          <h2 id="promos-h">{t("ส่วนลดเติม Token")}</h2>
          <span className="adm-help">{t("ร้านเห็นที่หน้าเติม Token บนเว็บ")}</span>
        </div>
        <Link className="btn primary" href="/admin/token-promo">
          <Icon name="plus" size={20} /> {t("สร้างส่วนลด")}
        </Link>
      </div>
      <ErrorBox message={error} />
      {d && !d.promos.length && <div className="empty">{t("ยังไม่มีส่วนลดเติม Token")}</div>}
      {d && d.promos.length > 0 && (
        <div className="adm-tbl-wrap">
          <table className="adm-tbl">
            <thead>
              <tr>
                <th scope="col">{t("โปร")}</th>
                <th scope="col">{t("ให้ร้าน")}</th>
                <th scope="col">{t("ร้านไหนได้")}</th>
                <th scope="col">{t("ใช้แล้ว")}</th>
                <th scope="col">{t("สถานะ")}</th>
                <th scope="col">
                  <span className="sr-only">{t("จัดการ")}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {d.promos.map((p) => (
                <tr key={p.id}>
                  <td>
                    <strong>{p.name}</strong>
                  </td>
                  <td>
                    {p.kind === "pct" ? t("ลด {0}%", { 0: p.value }) : t("แถม {0} Token", { 0: n(p.value) })}
                    {p.min_amount > 0 && <div className="adm-help">{t("เติมครบ {0} บาท", { 0: n(p.min_amount) })}</div>}
                  </td>
                  <td>
                    {p.audience === "all" ? (
                      t("ทุกร้าน")
                    ) : p.audience === "first" ? (
                      t("เติมครั้งแรก")
                    ) : (
                      <span title={p.shops.map((s) => s.name).join(", ")}>{t("{0} ร้านที่เลือก", { 0: p.shops.length })}</span>
                    )}
                  </td>
                  <td>
                    {t("{0} ร้าน", { 0: n(p.used_shops) })}
                    {p.used > 0 && (
                      <div className="adm-help">{p.kind === "pct" ? t("ลดไป {0} บาท", { 0: n(p.cost) }) : t("แถมไป {0} Token", { 0: n(p.bonus) })}</div>
                    )}
                  </td>
                  <td>
                    <span className={`adm-tag ${state(p)[0]}`}>{state(p)[1]}</span>
                  </td>
                  <td className="r nw">
                    {(p.ends_at == null || p.ends_at > d.now) && (
                      <button className="btn sm" onClick={() => toggle(p)}>
                        {p.active ? t("ปิดส่วนลด") : t("เปิดอีกครั้ง")}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
