/** โค้ดแจกลูกค้ารายตัว (แคนวาส AD-Code): ใช้ไปเท่าไร ใช้ที่ร้านไหน และแก้ร้าน จำนวนคน วันหมดเขต */
import { useEffect, useState } from "react";
import { api } from "@/lib/api.ts";
import { Link } from "@/app/router.tsx";
import { ErrorBox } from "@/components/ui.tsx";
import { Loading } from "../components/Skeleton.tsx";
import { locale, t } from "@/lib/i18n.ts";
import { toast } from "@/lib/motion.tsx";
import { Icon } from "../components/AdminLayout.tsx";
import { ask } from "../components/Ask.tsx";
import { Meters, Num } from "../components/Charts.tsx";
import { WhichShops, type Code } from "../components/CustomerCodes.tsx";
import type { PickShop } from "../components/ShopPicker.tsx";
import { dayMonth } from "../lib/format.ts";

type Data = { code: Code; by_shop: { id: string; name: string; n: number }[]; new_customers: number; now: number };
const n = (v: number) => v.toLocaleString(locale());

export default function CodePage({ id }: { id: string }) {
  const [d, setD] = useState<Data | null>(null);
  const [shops, setShops] = useState<PickShop[] | null>(null);
  const [picked, setPicked] = useState<PickShop[] | null>(null);
  const [max, setMax] = useState("");
  const [days, setDays] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const load = async () => {
    try {
      const [r, s] = await Promise.all([api<Data>(`/admin/customer-codes/${id}`), api<{ shops: PickShop[] }>("/admin/shops?status=approved")]);
      setD(r);
      setShops(s.shops);
      setPicked(r.code.shops.length ? s.shops.filter((x) => r.code.shops.some((y) => y.id === x.id)) : null);
      setMax(String(r.code.max_uses));
      setDays(r.code.expires_at ? String(Math.max(1, Math.ceil((r.code.expires_at - r.now) / 86400))) : "");
      setError(null);
    } catch (e: any) {
      setError(e.message);
    }
  };
  useEffect(() => {
    load();
  }, [id]);
  const back = (
    <Link href="/admin/codes" className="adm-back">
      <Icon name="back" size={20} /> {t("โค้ด")}
    </Link>
  );
  if (!d)
    return (
      <>
        {back}
        {error ? <ErrorBox message={error} /> : <Loading kind="detail" />}
      </>
    );
  const k = d.code;
  const left = k.expires_at ? Math.ceil((k.expires_at - d.now) / 86400) : null;
  const [tone, label] = !k.active
    ? ["", t("ปิดอยู่")]
    : left !== null && left <= 0
      ? ["", t("หมดเขต")]
      : k.used >= k.max_uses
        ? ["", t("ใช้ครบแล้ว")]
        : ["ok", t("เปิดอยู่")];
  async function save(json: unknown, done: string) {
    setBusy(true);
    try {
      await api(`/admin/customer-codes/${id}`, { method: "PUT", json });
      toast(done);
      await load();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function toggle() {
    if (k.active && !(await ask({ title: t("ปิดโค้ด {0}?", { 0: k.code }), body: t("ลูกค้าใช้โค้ดนี้เพิ่มไม่ได้ ออเดอร์ที่ใช้ไปแล้วไม่เปลี่ยน"), ok: t("ปิดโค้ด") }))) return;
    try {
      await api(`/admin/customer-codes/${id}/active`, { method: "POST", json: { active: !k.active } });
      toast(k.active ? t("ปิดโค้ด {0} แล้ว", { 0: k.code }) : t("เปิดโค้ด {0} แล้ว", { 0: k.code }));
      load();
    } catch (e: any) {
      setError(e.message);
    }
  }
  const same = JSON.stringify((picked ?? []).map((s) => s.id).sort()) === JSON.stringify(k.shops.map((s) => s.id).sort()) && !picked === !k.shops.length;
  return (
    <>
      {back}
      <div className="adm-head">
        <div className="stack" style={{ gap: 4 }}>
          <h1>{k.code}</h1>
          <span className="adm-muted">
            {k.min_order ? t("ลด {0} บาท เมื่อสั่งครบ {1} บาท", { 0: n(k.amount / 100), 1: n(k.min_order / 100) }) : t("ลด {0} บาท", { 0: n(k.amount / 100) })} ·{" "}
            {t("คนละครั้ง")}
          </span>
        </div>
        <div className="adm-actions">
          <span className={`adm-tag ${tone}`}>{label}</span>
          <button
            className="btn"
            onClick={() =>
              navigator.clipboard.writeText(k.code).then(
                () => toast(t("คัดลอกแล้ว")),
                () => setError(t("คัดลอกไม่ได้ ลองอีกครั้ง"))
              )
            }
          >
            {t("คัดลอกโค้ด")}
          </button>
          <button className={`btn${k.active ? " danger" : ""}`} onClick={toggle}>
            {k.active ? t("ปิดโค้ด") : t("เปิดอีกครั้ง")}
          </button>
        </div>
      </div>
      <ErrorBox message={error} />
      <div className="adm-stats">
        <Num v={k.used} label={t("ใช้แล้ว")} sub={t("จาก {0} คน", { 0: n(k.max_uses) })} />
        <Num v={k.spent / 100} label={t("บาทที่คุณจ่าย")} sub={t("เต็มที่ {0} บาท", { 0: n((k.max_uses * k.amount) / 100) })} />
        <Num v={d.new_customers} label={t("ลูกค้าใหม่")} sub={t("สั่งครั้งแรกด้วยโค้ดนี้")} />
        <Num
          v={left === null ? t("ไม่มีกำหนด") : t("{0} วัน", { 0: Math.max(0, left) })}
          label={t("เหลือเวลา")}
          sub={k.expires_at ? t("หมดเขต {0}", { 0: dayMonth(k.expires_at) }) : undefined}
        />
      </div>
      <div className="adm-make">
        <section className="adm-sheet" aria-labelledby="where-h">
          <h2 id="where-h">{t("ใช้ได้ที่ร้านไหน")}</h2>
          <WhichShops picked={picked} shops={shops} onChange={setPicked} />
          <span className="adm-help">{t("ร้านอื่นใส่โค้ดนี้ไม่ได้ ลูกค้าจะเห็นชื่อร้านที่ใช้ได้")}</span>
          <button
            className="btn primary"
            style={{ alignSelf: "flex-start" }}
            disabled={busy || same || picked?.length === 0}
            onClick={() => save({ shop_ids: picked?.map((s) => s.id) ?? null }, t("บันทึกร้านแล้ว"))}
          >
            {t("บันทึกร้าน")}
          </button>
        </section>
        <div className="stack" style={{ gap: 28, minWidth: 0 }}>
          <section className="adm-section" aria-labelledby="used-h">
            <h2 id="used-h">{t("ใช้ที่ร้านไหนบ้าง")}</h2>
            {d.by_shop.length ? <Meters unit={t("ครั้ง")} rows={d.by_shop.map((s) => [s.name, s.n])} /> : <span className="adm-muted">{t("ยังไม่มีคนใช้")}</span>}
          </section>
          <form
            className="adm-section"
            style={{ gap: 14 }}
            onSubmit={(e) => {
              e.preventDefault();
              save({ max_uses: max, days }, t("บันทึกแล้ว"));
            }}
          >
            <h2>{t("แก้ได้ทีหลัง")}</h2>
            <div className="adm-codegrid">
              <label className="field">
                {t("ใช้ได้กี่คน")}
                <input className="input" inputMode="numeric" value={max} onChange={(e) => setMax(e.target.value.replace(/\D/g, "").slice(0, 5))} />
              </label>
              <label className="field">
                {t("หมดเขตในกี่วัน")}
                <input
                  className="input"
                  inputMode="numeric"
                  value={days}
                  placeholder={t("ไม่หมดเขต")}
                  onChange={(e) => setDays(e.target.value.replace(/\D/g, "").slice(0, 3))}
                />
              </label>
            </div>
            <button className="btn" style={{ alignSelf: "flex-start" }} disabled={busy || !Number(max)}>
              {t("บันทึก")}
            </button>
          </form>
        </div>
      </div>
    </>
  );
}
