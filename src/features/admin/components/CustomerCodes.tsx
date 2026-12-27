/** โค้ดที่แอปแจกลูกค้า: ใช้ได้ทุกร้านหรือเฉพาะร้านที่เลือก คนละครั้ง แอปออกส่วนลด ร้านได้เงินเต็มราคา (โอนคืนที่แท็บโอนคืนร้าน) */
import { useEffect, useState } from "react";
import { api } from "@/lib/api.ts";
import { Link } from "@/app/router.tsx";
import { ErrorBox } from "@/components/ui.tsx";
import { locale, t } from "@/lib/i18n.ts";
import { toast } from "@/lib/motion.tsx";
import { ask } from "./Ask.tsx";
import { Icon } from "./AdminLayout.tsx";
import { ShopPicker, type PickShop } from "./ShopPicker.tsx";

export type Code = {
  id: string;
  code: string;
  amount: number;
  min_order: number;
  max_uses: number;
  expires_at: number | null;
  active: number;
  used: number;
  spent: number;
  /** ร้านที่ใช้ได้ · ว่าง = ทุกร้าน */
  shops: { id: string; name: string }[];
};
const n = (v: number) => v.toLocaleString(locale());
const day = (s: number) => new Date(s * 1000).toLocaleDateString(locale(), { day: "numeric", month: "short", year: "2-digit" });
const EMPTY = { code: "", baht: "20", min_baht: "80", max_uses: "100", days: "30" };

export function CustomerCodes() {
  const [codes, setCodes] = useState<Code[] | null>(null);
  const [f, setF] = useState(EMPTY);
  /** null = ทุกร้าน */
  const [picked, setPicked] = useState<PickShop[] | null>(null);
  const [shops, setShops] = useState<PickShop[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    api<{ codes: Code[] }>("/admin/customer-codes")
      .then((r) => setCodes(r.codes))
      .catch((e) => setError(e.message));
  }, []);
  const some = picked !== null;
  useEffect(() => {
    if (some && !shops)
      api<{ shops: PickShop[] }>("/admin/shops?status=approved")
        .then((r) => setShops(r.shops))
        .catch((e) => setError(e.message));
  }, [some, shops]);

  async function send(path: string, json: unknown, done: string) {
    setBusy(true);
    setError(null);
    try {
      setCodes((await api<{ codes: Code[] }>(path, { method: "POST", json })).codes);
      toast(done);
      return true;
    } catch (e: any) {
      setError(e.message);
      return false;
    } finally {
      setBusy(false);
    }
  }
  const baht = Number(f.baht) || 0;
  const min = Number(f.min_baht) || 0;
  const most = baht * (Number(f.max_uses) || 0);
  async function create() {
    const ok = await ask({
      title: t("ออกโค้ด {0}?", { 0: f.code }),
      body: t("ลูกค้าใช้ได้ทันที ถ้าใช้ครบทุกสิทธิ์คุณจ่าย {0} บาท", { 0: n(most) }),
      ok: t("ออกโค้ด"),
    });
    if (ok && (await send("/admin/customer-codes", { ...f, shop_ids: picked?.map((s) => s.id) }, t("ออกโค้ด {0} แล้ว", { 0: f.code })))) {
      setF(EMPTY);
      setPicked(null);
    }
  }
  async function toggle(k: Code) {
    if (k.active && !(await ask({ title: t("ปิดโค้ด {0}?", { 0: k.code }), body: t("ลูกค้าใช้โค้ดนี้เพิ่มไม่ได้ ออเดอร์ที่ใช้ไปแล้วไม่เปลี่ยน"), ok: t("ปิดโค้ด") }))) return;
    send(`/admin/customer-codes/${k.id}/active`, { active: !k.active }, k.active ? t("ปิดโค้ด {0} แล้ว", { 0: k.code }) : t("เปิดโค้ด {0} แล้ว", { 0: k.code }));
  }
  const field = (k: keyof typeof f, label: string) => (
    <label className="field">
      {label}
      <input
        className="input"
        inputMode={k === "code" ? undefined : "numeric"}
        autoComplete="off"
        value={f[k]}
        maxLength={k === "code" ? 16 : 5}
        placeholder={k === "code" ? t("เช่น HELLO20") : k === "days" ? t("ไม่หมดเขต") : undefined}
        onChange={(e) => setF({ ...f, [k]: k === "code" ? e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "") : e.target.value.replace(/\D/g, "") })}
      />
    </label>
  );
  const state = (k: Code): [string, string] =>
    !k.active
      ? ["", t("ปิดอยู่")]
      : k.expires_at != null && k.expires_at * 1000 < Date.now()
        ? ["", t("หมดเขต")]
        : k.used >= k.max_uses
          ? ["", t("ใช้ครบแล้ว")]
          : ["ok", t("เปิดอยู่")];

  return (
    <>
      <ErrorBox message={error} />
      <section className="adm-card" aria-labelledby="give-h">
        <div>
          <h2 id="give-h">{t("ออกโค้ดแจกลูกค้า")}</h2>
          <span className="adm-help">{t("กินแถวนี้ออกส่วนลดเอง ร้านได้เงินเต็มราคา ลูกค้าใช้ได้คนละครั้ง")}</span>
        </div>
        <form
          className="adm-codes"
          onSubmit={(e) => {
            e.preventDefault();
            create();
          }}
        >
          <div className="stack" style={{ gap: 14, minWidth: 0 }}>
            <div className="adm-codegrid">
              {field("code", t("โค้ด"))}
              {field("baht", t("ลดกี่บาท"))}
              {field("min_baht", t("สั่งขั้นต่ำ (บาท)"))}
              {field("max_uses", t("ใช้ได้กี่คน"))}
              {field("days", t("หมดเขตในกี่วัน"))}
            </div>
            <div className="stack" style={{ gap: 10 }}>
              <strong className="lab">{t("ใช้ได้ที่ร้านไหน")}</strong>
              <WhichShops picked={picked} shops={shops} onChange={setPicked} />
            </div>
            <div className="adm-actions" style={{ flexWrap: "wrap" }}>
              <button className="btn primary" disabled={busy || (some && !picked!.length) || f.code.length < 4 || !baht || !Number(f.max_uses)}>
                {t("ออกโค้ด")}
              </button>
              {most > 0 && (
                <span>
                  {t("ถ้าใช้ครบทุกสิทธิ์ คุณจ่ายไม่เกิน")} <strong>{t("{0} บาท", { 0: n(most) })}</strong>
                </span>
              )}
            </div>
          </div>
          <div className="adm-codes-look">
            <span className="adm-help">{t("ตัวอย่าง")}</span>
            <div className="gift on app">
              <div className="gift-top">
                <span>{t("โค้ด {0} จากกินแถวนี้", { 0: f.code || "CODE" })}</span>
                <div className="gift-big">
                  <span>
                    {t("ลด")}
                    <strong>{n(baht)}</strong>
                    {t("บาท")}
                  </span>
                </div>
              </div>
              <p>
                {min ? t("สั่งครบ {0} บาท", { 0: n(min) }) : t("ไม่มีขั้นต่ำ")} · {some ? t("เฉพาะ {0} ร้าน", { 0: picked!.length }) : t("ทุกร้าน")} · {t("คนละครั้ง")}
              </p>
            </div>
          </div>
        </form>
      </section>
      {codes && !codes.length && <div className="empty">{t("ยังไม่มีโค้ดแจกลูกค้า")}</div>}
      {codes && codes.length > 0 && (
        <div className="adm-tbl-wrap">
          <table className="adm-tbl" style={{ minWidth: 640 }}>
            <thead>
              <tr>
                <th scope="col">{t("โค้ด")}</th>
                <th scope="col">{t("ส่วนลด")}</th>
                <th scope="col">{t("ร้านที่ใช้ได้")}</th>
                <th scope="col">{t("ใช้แล้ว")}</th>
                <th scope="col">{t("คุณจ่ายไปแล้ว")}</th>
                <th scope="col">{t("หมดเขต")}</th>
                <th scope="col">{t("สถานะ")}</th>
                <th scope="col">
                  <span className="sr-only">{t("จัดการ")}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {codes.map((k) => (
                <tr key={k.id}>
                  <td>
                    <Link className="adm-name" href={`/admin/code/${k.id}`}>
                      {k.code}
                    </Link>
                  </td>
                  <td>{k.min_order ? t("{0} บาท เมื่อครบ {1}", { 0: n(k.amount / 100), 1: n(k.min_order / 100) }) : t("{0} บาท", { 0: n(k.amount / 100) })}</td>
                  <td>
                    {!k.shops.length ? (
                      t("ทุกร้าน")
                    ) : (
                      <span title={k.shops.map((s) => s.name).join(", ")}>
                        {k.shops[0].name}
                        {k.shops.length > 1 && ` ${t("และอีก {0} ร้าน", { 0: k.shops.length - 1 })}`}
                      </span>
                    )}
                  </td>
                  <td className="nw">{t("{0} จาก {1} คน", { 0: n(k.used), 1: n(k.max_uses) })}</td>
                  <td className="nw">{t("{0} บาท", { 0: n(k.spent / 100) })}</td>
                  <td className="nw">{k.expires_at ? day(k.expires_at) : "–"}</td>
                  <td>
                    <span className={`adm-tag ${state(k)[0]}`}>{state(k)[1]}</span>
                  </td>
                  <td className="nw">
                    <button className="btn sm" disabled={busy} onClick={() => toggle(k)}>
                      {k.active ? t("ปิดโค้ด") : t("เปิดอีกครั้ง")}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

/** ทุกร้าน หรือเฉพาะร้านที่เลือก (ใช้กับโค้ดแจกลูกค้าและส่วนลดเติม Token) */
export function WhichShops({ picked, shops, onChange }: { picked: PickShop[] | null; shops: PickShop[] | null; onChange: (v: PickShop[] | null) => void }) {
  return (
    <>
      <span className="adm-seg" role="group" aria-label={t("ใช้ได้ที่ร้านไหน")} style={{ alignSelf: "flex-start" }}>
        <button type="button" className={picked ? "" : "on"} aria-pressed={!picked} onClick={() => onChange(null)}>
          {t("ทุกร้าน")}
        </button>
        <button type="button" className={picked ? "on" : ""} aria-pressed={!!picked} onClick={() => onChange(picked ?? [])}>
          {t("เฉพาะร้านที่เลือก")}
        </button>
      </span>
      {picked && <PickedShops picked={picked} shops={shops} onChange={onChange} />}
    </>
  );
}

export function PickedShops({ picked, shops, onChange }: { picked: PickShop[]; shops: PickShop[] | null; onChange: (v: PickShop[]) => void }) {
  return (
    <div className="stack an-reveal" style={{ gap: 8 }}>
      {picked.length > 0 && (
        <div className="adm-chosenlist">
          {picked.map((s) => (
            <button key={s.id} type="button" aria-label={t("เอา {0} ออก", { 0: s.name })} onClick={() => onChange(picked.filter((x) => x.id !== s.id))}>
              {s.name} <Icon name="x" size={14} />
            </button>
          ))}
        </div>
      )}
      <ShopPicker shops={shops?.filter((s) => !picked.some((x) => x.id === s.id)) ?? null} onPick={(s) => onChange([...picked, s])} />
    </div>
  );
}
