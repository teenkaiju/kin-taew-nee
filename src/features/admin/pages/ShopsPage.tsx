import { giftText } from "@/features/shop/components/SignupCard.tsx";
import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api.ts";
import { ErrorBox } from "@/components/ui.tsx";
import { Loading } from "../components/Skeleton.tsx";
import { MapView } from "@/components/MapPicker.tsx";
import { useNarrow } from "@/lib/use-narrow.ts";
import { t } from "@/lib/i18n.ts";
import { reducedMotion, toast } from "@/lib/motion.tsx";
import { Blank } from "../components/Blank.tsx";
import { PageHead } from "../components/AdminLayout.tsx";
import { whenTH } from "../lib/format.ts";

type PendingShop = {
  id: string;
  name: string;
  description: string;
  phone: string;
  lat: number | null;
  lng: number | null;
  owner_email: string;
  owner_name: string;
  menu_count: number;
  accept_pickup?: number;
  accept_delivery?: number;
  accept_dinein?: number;
  image_url?: string | null;
  created_at: number;
  signup_code?: string | null;
  code_months?: number | null;
  code_tokens?: number | null;
};

/** สามข้อที่ต้องดูเองก่อนอนุมัติ (ระบบเช็กให้ไม่ได้) · พร้อมเพย์แอดมินไม่เห็น จึงถามร้านเรื่องชื่อบัญชี */
const CHECKS = [
  ["real", "ร้านมีอยู่จริงตามรูปและแผนที่"],
  ["owner", "ถามร้านแล้ว ชื่อพร้อมเพย์ตรงกับเจ้าของ"],
  ["menu", "เมนูและราคาไม่ผิดปกติ"],
] as const;

/**
 * อนุมัติร้าน (แคนวาส Admin-Shops): รายการร้านรอทางซ้าย · รายละเอียดร้านที่เลือกทางขวา
 * ไม่แสดงพร้อมเพย์ของร้าน — ข้อมูลเงินของร้านแอดมินไม่เห็น (SECURITY.md)
 */
export default function ShopsPage({ only, onDone }: { only?: string; onDone?: () => void }) {
  const [shops, setShops] = useState<PendingShop[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [note, setNote] = useState<Record<string, string>>({});
  const [ticks, setTicks] = useState<Record<string, string[]>>({});
  const [month, setMonth] = useState<number>();
  const [error, setError] = useState<string | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [busy, setBusy] = useState(false);
  const narrow = useNarrow();

  const load = useCallback(async () => {
    try {
      const r = await api<{ shops: PendingShop[]; approved_month?: number }>("/admin/shops?status=pending");
      setShops(r.shops);
      setMonth(r.approved_month);
      setOpen((cur) => only ?? (cur && r.shops.some((s) => s.id === cur) ? cur : (r.shops[0]?.id ?? null)));
    } catch (e: any) {
      setError(e.message);
    }
  }, [only]);
  useEffect(() => {
    load();
  }, [load]);

  async function decide(s: PendingShop, decision: "approve" | "changes" | "reject") {
    setBusy(true);
    setError(null);
    try {
      await api(`/admin/shops/${s.id}/decision`, { method: "POST", json: { decision, note: note[s.id] ?? "" } });
      // การ์ดเลื่อนออกทางขวา 200ms แล้วขึ้นข้อความยืนยัน
      setLeaving(true);
      await new Promise((r) => setTimeout(r, reducedMotion() ? 120 : 200));
      setLeaving(false);
      if (!onDone) await load();
      onDone?.();
      toast(
        decision === "approve"
          ? t("อนุมัติร้าน {0} แล้ว", { 0: s.name })
          : decision === "changes"
            ? t("ส่งคำขอแก้ไขถึงร้าน {0} แล้ว", { 0: s.name })
            : t("ไม่อนุมัติร้าน {0} แล้ว", { 0: s.name })
      );
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  const cur = shops?.find((s) => s.id === open) ?? null;
  const detail = (s: PendingShop) => {
    const done = ticks[s.id] ?? [];
    const methods = [s.accept_pickup ? t("รับที่ร้าน") : "", s.accept_delivery ? t("ร้านส่ง") : "", s.accept_dinein ? t("กินที่ร้าน") : ""].filter(Boolean);
    return (
      <section className={`adm-card${leaving ? " an-out-right" : ""}`} aria-labelledby="shop-h">
        <h2 id="shop-h" style={{ fontSize: 18 }}>
          {s.name}
        </h2>
        <div className="adm-facts">
          <div>
            <div className="k">{t("เจ้าของร้าน")}</div>
            <div className="v">{s.owner_name || "–"}</div>
          </div>
          <div>
            <div className="k">{t("อีเมล")}</div>
            <div className="v">{s.owner_email}</div>
          </div>
          <div>
            <div className="k">{t("เบอร์โทร")}</div>
            <div className="v">{s.phone || "–"}</div>
          </div>
          <div>
            <div className="k">{t("วิธีรับที่เปิด")}</div>
            <div className="v">{methods.length ? methods.join(" · ") : "–"}</div>
          </div>
          <div>
            <div className="k">{t("เมนูที่ลงไว้")}</div>
            <div className="v">{t("{n} รายการ", { n: s.menu_count })}</div>
          </div>
          <div>
            <div className="k">{t("สมัครเมื่อ")}</div>
            <div className="v">{whenTH(s.created_at)}</div>
          </div>
          {s.signup_code && (
            <div>
              <div className="k">{t("โค้ดที่ใส่ตอนสมัคร")}</div>
              <div className="v">
                {s.signup_code}
                {s.code_months || s.code_tokens ? ` · ${giftText({ kind: "free", months: s.code_months ?? 0, tokens: s.code_tokens ?? 0 })}` : ""}
              </div>
            </div>
          )}
        </div>
        {s.description && (
          <p className="adm-text" style={{ margin: 0 }}>
            {s.description}
          </p>
        )}
        <div className="adm-pics">
          <div className="adm-pic">{s.image_url ? <img src={s.image_url} alt={t("รูปหน้าร้าน {0}", { 0: s.name })} /> : t("ยังไม่มีรูปหน้าร้าน")}</div>
          <div className="stack" style={{ gap: 4 }}>
            <div className="adm-pic">
              {s.lat != null && s.lng != null ? <MapView point={{ lat: s.lat, lng: s.lng }} height={120} /> : t("ยังไม่ได้ปักตำแหน่งร้าน")}
            </div>
            {s.lat != null && (
              <a className="small" href={`https://www.google.com/maps?q=${s.lat},${s.lng}`} target="_blank" rel="noreferrer">
                {t("เปิดใน Google Maps")}
              </a>
            )}
          </div>
        </div>
        <fieldset className="adm-ticks">
          <legend>{t("เช็กก่อนอนุมัติ")}</legend>
          {CHECKS.map(([k, label]) => (
            <label key={k}>
              <input
                type="checkbox"
                checked={done.includes(k)}
                onChange={(e) => setTicks({ ...ticks, [s.id]: e.target.checked ? [...done, k] : done.filter((x) => x !== k) })}
              />
              {t(label)}
            </label>
          ))}
        </fieldset>
        <label className="field">
          {t("หมายเหตุถึงร้าน (ถ้าขอแก้ไข)")}
          <input className="input" value={note[s.id] ?? ""} maxLength={300} onChange={(e) => setNote({ ...note, [s.id]: e.target.value })} />
        </label>
        <div className="adm-actions">
          <button className="btn primary" disabled={busy || done.length < CHECKS.length} aria-describedby="ticks-n" onClick={() => decide(s, "approve")}>
            {t("อนุมัติร้าน")}
          </button>
          <button className="btn" disabled={busy} onClick={() => decide(s, "changes")}>
            {t("ขอให้แก้ไข")}
          </button>
          <button className="btn danger" disabled={busy} onClick={() => decide(s, "reject")}>
            {t("ไม่อนุมัติ")}
          </button>
          <span id="ticks-n" className="adm-help">
            {t("เช็กแล้ว {0} จาก {1}", { 0: done.length, 1: CHECKS.length })}
          </span>
        </div>
      </section>
    );
  };

  // ในหน้าวันนี้: เฉพาะร้านที่เลือก
  if (only)
    return (
      <>
        <ErrorBox message={error} />
        {!shops ? <Loading /> : cur ? detail(cur) : <div className="empty">{t("เรื่องนี้จัดการไปแล้ว")}</div>}
      </>
    );
  return (
    <>
      <PageHead title={shops?.length ? t("อนุมัติร้าน · รอ {0}", { 0: shops.length }) : t("อนุมัติร้าน")} />
      <ErrorBox message={error} />
      {!shops ? (
        <Loading />
      ) : shops.length === 0 ? (
        <Blank icon="tick" title={t("ไม่มีร้านรออนุมัติ")} sub={t("ร้านใหม่สมัครเข้ามาจะขึ้นที่นี่")} />
      ) : (
        <div className="adm-split">
          <div className="stack" style={{ gap: 8, minWidth: 0 }}>
            <ul className="adm-picks" aria-label={t("ร้านรออนุมัติ")}>
              {shops.map((s) => (
                <li key={s.id}>
                  <button className={`adm-pick${open === s.id ? " on" : ""}`} aria-current={open === s.id ? "true" : undefined} onClick={() => setOpen(s.id)}>
                    <span className="name">{s.name}</span>
                    <span className="meta">{t("สมัคร {0}", { 0: whenTH(s.created_at) })}</span>
                  </button>
                  {narrow && open === s.id && <div className="adm-inline">{detail(s)}</div>}
                </li>
              ))}
            </ul>
            {!!month && <span className="adm-help">{t("เดือนนี้อนุมัติแล้ว {0} ร้าน", { 0: month })}</span>}
          </div>
          {!narrow && cur && detail(cur)}
        </div>
      )}
    </>
  );
}
