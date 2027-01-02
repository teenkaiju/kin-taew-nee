/** แถบปักหมุด: เปิดเมื่อจำเป็นต้องบอกลูกค้าหรือร้านทันที · ข้อความของสองแอปแยกกัน และเก็บไว้ใช้ครั้งหน้า */
import { useEffect, useState } from "react";
import { PIN_BODY_MAX, PIN_LEVELS, PIN_TITLE_MAX, type PinLevel, type PinSaved } from "@shared/home-extras.ts";
import { PinBar } from "@/components/PinBar.tsx";
import { ErrorBox } from "@/components/ui.tsx";
import { api } from "@/lib/api.ts";
import { t } from "@/lib/i18n.ts";
import { toast } from "@/lib/motion.tsx";
import { PageHead } from "../components/AdminLayout.tsx";
import { Seg } from "../components/Charts.tsx";
import { HomeTarget } from "../components/HomeTarget.tsx";
import { Loading } from "../components/Skeleton.tsx";
import type { PickShop } from "../components/ShopPicker.tsx";
import { whenTH } from "../lib/format.ts";

type Data = { customer: PinSaved; shop: PinSaved; now: number };
type App = "customer" | "shop" | "both";
type Span = "open" | "hour" | "midnight" | "set";

export default function PinPage() {
  const [d, setD] = useState<Data | null>(null);
  const [app, setApp] = useState<App>("customer");
  const [f, setF] = useState<PinSaved | null>(null);
  const [span, setSpan] = useState<Span>("open");
  const [shops, setShops] = useState<PickShop[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const fill = (r: Data, a: App) => {
    const p = a === "shop" ? r.shop : r.customer;
    const live = p.on && (p.until == null || p.until > r.now);
    setF({ ...p, on: live });
    setSpan(live && p.until ? "set" : "open");
  };
  useEffect(() => {
    api<Data>("/admin/home-extras/pin").then(
      (r) => (setD(r), fill(r, "customer")),
      (e) => setError(e.message)
    );
    api<{ shops: PickShop[] }>("/admin/shops?status=approved").then(
      (r) => setShops(r.shops),
      () => setShops([])
    );
  }, []);
  if (!d || !f) return error ? <ErrorBox message={error} /> : <Loading />;
  const set = (patch: Partial<PinSaved>) => setF({ ...f, ...patch });
  const until = () => {
    if (span === "hour") return Math.floor(Date.now() / 1000) + 3600;
    if (span === "midnight") return Math.floor(new Date().setHours(24, 0, 0, 0) / 1000);
    return span === "set" ? f.until : null;
  };
  async function save(on: boolean) {
    setBusy(true);
    setError(null);
    try {
      const r = await api<Data>("/admin/home-extras/pin", { method: "PUT", json: { ...f, on, app, until: on ? until() : null } });
      setD(r);
      fill(r, app);
      toast(on ? t("เปิดแถบแล้ว ลูกค้าเห็นภายในไม่เกิน 5 นาที") : t("ปิดแถบแล้ว"));
    } catch (e: any) {
      setError(t(e.message));
    } finally {
      setBusy(false);
    }
  }
  const say = (p: PinSaved) =>
    !p.on || (p.until != null && p.until <= d.now) ? t("ปิดอยู่") : p.until ? t("เปิดอยู่ถึง {0}", { 0: whenTH(p.until) }) : t("เปิดอยู่จนกว่าจะปิดเอง");
  const pin = {
    id: "preview",
    level: f.level,
    title: f.title || t("หัวข้อ"),
    body: f.body,
    target: app === "shop" ? "" : f.target,
    closable: f.closable,
    until: null,
  };
  return (
    <div className="hx-edit">
      <div className="hx-head">
        <PageHead title={t("แถบปักหมุด")} />
        <span className="adm-help">{t("เปิดเมื่อจำเป็นต้องบอกลูกค้าหรือร้านทันที ปิดแล้วหน้าแรกกลับเป็นปกติ")}</span>
        {f.on && (
          <button type="button" className="btn danger" disabled={busy} onClick={() => save(false)}>
            {t("ปิดแถบ")}
          </button>
        )}
        <button type="button" className="btn primary" disabled={busy} onClick={() => save(true)}>
          {f.on ? t("บันทึกที่แก้") : t("เปิดแถบ")}
        </button>
      </div>
      <ErrorBox message={error} />
      <div className="hx-cols">
        <section className="card stack">
          <div className="field">
            {t("แสดงที่")}
            <Seg
              label={t("แสดงที่")}
              value={app}
              options={[
                ["customer", "แอปลูกค้า"],
                ["shop", "แอปร้าน"],
                ["both", "ทั้งสองแอป"],
              ]}
              onChange={(a) => {
                setApp(a);
                // สลับไปดูของอีกแอป · เลือกทั้งสอง = ใช้ข้อความที่พิมพ์อยู่
                if (a !== "both") fill(d, a);
              }}
            />
            <span className="adm-help">
              {t("แอปลูกค้า")}: {say(d.customer)} · {t("แอปร้าน")}: {say(d.shop)}
            </span>
          </div>
          <div className="field">
            {t("ระดับ")}
            <Seg label={t("ระดับ")} value={f.level} options={Object.entries(PIN_LEVELS) as [PinLevel, string][]} onChange={(level) => set({ level })} />
            {f.level === "urgent" && app !== "shop" && <span className="adm-help">{t("ระหว่างเปิดระดับด่วน หน้าต่างโปรโมชันและโฆษณาจะไม่ขึ้น")}</span>}
          </div>
          <label className="field">
            <span className="hx-count">
              {t("หัวข้อ")}{" "}
              <small>
                {f.title.length}/{PIN_TITLE_MAX}
              </small>
            </span>
            <input className="input" maxLength={PIN_TITLE_MAX} value={f.title} onChange={(e) => set({ title: e.target.value })} />
          </label>
          <label className="field">
            <span className="hx-count">
              {t("ข้อความ (ไม่ใส่ก็ได้)")}{" "}
              <small>
                {f.body.length}/{PIN_BODY_MAX}
              </small>
            </span>
            <input className="input" maxLength={PIN_BODY_MAX} value={f.body} onChange={(e) => set({ body: e.target.value })} />
          </label>
          <div className="field">
            {t("เปิดไว้นานแค่ไหน")}
            <Seg
              label={t("เปิดไว้นานแค่ไหน")}
              value={span}
              options={[
                ["open", "จนกว่าจะปิดเอง"],
                ["hour", "1 ชั่วโมง"],
                ["midnight", "ถึงเที่ยงคืน"],
                ["set", "ตั้งเวลา"],
              ]}
              onChange={setSpan}
            />
            {span === "set" && (
              <input
                className="input"
                type="datetime-local"
                aria-label={t("ปิดเมื่อไร")}
                value={f.until ? new Date(f.until * 1000 - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 16) : ""}
                onChange={(e) => set({ until: e.target.value ? Math.floor(new Date(e.target.value).getTime() / 1000) : null })}
              />
            )}
          </div>
          {app !== "shop" && <HomeTarget value={f.target} onChange={(target) => set({ target })} shops={shops} none={t("ไม่ไปไหน")} />}
          {app !== "customer" && <p className="adm-help">{t("แถบในแอปร้านกดไปที่อื่นไม่ได้ · เจ้าของ พนักงาน และคนส่งเห็นเหมือนกัน")}</p>}
          <label className="hx-switch">
            <span>
              <strong>{t("ให้กดปิดเองได้")}</strong>
              <small>{f.closable ? t("ปิดแล้วไม่ขึ้นอีกจนกว่าจะแก้ข้อความ") : t("แถบอยู่จนกว่าแอดมินจะปิด")}</small>
            </span>
            <input type="checkbox" role="switch" className="toggle" checked={f.closable} onChange={(e) => set({ closable: e.target.checked })} />
          </label>
        </section>
        <aside className="hx-preview" aria-label={t("ตัวอย่าง")}>
          {(app === "both" ? (["customer", "shop"] as const) : [app]).map((a) => (
            <div key={a} className="stack" inert>
              <strong>{a === "shop" ? t("ร้านเห็นแบบนี้") : t("ลูกค้าเห็นแบบนี้")}</strong>
              <div className="hx-phone">
                <div className="bar">{a === "shop" ? t("ชื่อร้าน") : t("สั่งจาก ร้านแถวนี้")}</div>
                <PinBar pin={a === "shop" ? { ...pin, target: "" } : pin} slim={a === "shop"} preview />
                <div className="ghost search" />
                <div className="ghost big" />
              </div>
            </div>
          ))}
        </aside>
      </div>
    </div>
  );
}
