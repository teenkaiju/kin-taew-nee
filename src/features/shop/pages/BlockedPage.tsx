/** ลูกค้าที่ร้านบล็อกไว้ · บล็อกจากปุ่มรายงานในแชท (CustomerActions) */
import { useEffect, useState } from "react";
import { api } from "@/lib/api.ts";
import { ErrorBox, Loading } from "@/components/ui.tsx";
import { PintoEmpty } from "@/features/shop/components/Sheet.tsx";
import { initialOf } from "@/lib/initial.ts";
import { locale, t } from "@/lib/i18n.ts";
import { toast } from "@/lib/motion.tsx";

type Customer = { id: string; name: string; created_at: number };

export default function BlockedPage() {
  const [list, setList] = useState<Customer[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    api<{ customers: Customer[] }>("/shop/blocked")
      .then((r) => setList(r.customers))
      .catch((e) => setError(e.message));
  }, []);
  async function unblock(u: Customer) {
    setBusy(u.id);
    setError(null);
    try {
      await api(`/shop/blocked/${u.id}`, { method: "DELETE" });
      setList((cur) => cur?.filter((x) => x.id !== u.id) ?? null);
      toast(t("เลิกบล็อก {0} แล้ว", { 0: u.name }));
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(null);
    }
  }
  return (
    <div className="sa-page">
      <h1>{t("ลูกค้าที่บล็อก")}</h1>
      <ErrorBox message={error} />
      {!list ? (
        !error && <Loading />
      ) : !list.length ? (
        <PintoEmpty title={t("ยังไม่ได้บล็อกใคร")} sub={t("บล็อกได้จากปุ่มธงในห้องแชทของลูกค้า")} />
      ) : (
        <div className="sa-group">
          {list.map((u) => (
            <div key={u.id} className="sa-row static">
              <span className="sa-letter" aria-hidden="true">
                {initialOf(u.name)}
              </span>
              <span className="txt">
                <span className="lbl">{u.name}</span>
                <span className="sub">
                  {t("บล็อกเมื่อ {0}", { 0: new Date(u.created_at * 1000).toLocaleDateString(locale(), { day: "numeric", month: "short", year: "2-digit" }) })}
                </span>
              </span>
              <button className="btn" disabled={busy === u.id} onClick={() => unblock(u)}>
                {t("เลิกบล็อก")}
              </button>
            </div>
          ))}
        </div>
      )}
      <span className="small muted">{t("ลูกค้าที่บล็อกสั่งร้านนี้ใหม่ไม่ได้ ออเดอร์ที่ค้างอยู่ยังทำต่อตามปกติ")}</span>
    </div>
  );
}
