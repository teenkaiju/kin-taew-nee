import { PayWaysSettings } from "@/features/shop/components/PayWaysSettings.tsx";
import { Fragment, useState, type ReactNode } from "react";
import { GroupPicker } from "@/features/shop/components/GroupPicker.tsx";
import { api, baht, upload } from "@/lib/api.ts";
import { compressImage, makeThumb } from "@/lib/image.ts";
import { PinPlace } from "@/features/shop/components/PinPlace.tsx";
import { DeliveryRadiusMap, MapPicker } from "@/components/MapPicker.tsx";
import { IMAGE_SPECS, ImageTips, useImageCrop } from "@/components/ImageCrop.tsx";
import { InfoIcon } from "@/features/shop/icons.tsx";
import { ErrorBox } from "@/components/ui.tsx";
import { Link } from "@/app/router.tsx";
import { HoursEditor } from "@/features/shop/components/HoursEditor.tsx";
import { PayShopSettings } from "@/features/shop/components/PayShopSettings.tsx";
import { EMPTY_HOURS, type Hours } from "@shared/hours.ts";
import { SlipBankSettings } from "@/features/shop/components/SlipBankSettings.tsx";
import { PayoutHistory } from "@/features/shop/components/PayoutHistory.tsx";
import { shopAsk } from "@/features/shop/components/ShopAsk.tsx";
import type { MyShop } from "@/features/shop/ShopApp.tsx";
import { t } from "@/lib/i18n.ts";

type Tier = { up_to_km: string; fee: string };
type Rule = { type: "free_over" | "discount_over"; min_subtotal: string; discount: string };

const toBaht = (s: number) => String(s / 100);
const toSatang = (b: string) => Math.round(Number(b) * 100);

type Section = "info" | "hours" | "methods" | "pay";
const SECTIONS: { id: Section; label: string }[] = [
  { id: "info", label: "ข้อมูลร้าน" },
  { id: "hours", label: "เวลาและคิว" },
  { id: "methods", label: "วิธีรับและค่าส่ง" },
  { id: "pay", label: "รับเงิน" },
];

/** แยกเป็นส่วน ค่าที่แก้ค้างไว้ยังอยู่เมื่อสลับส่วน กดบันทึกครั้งเดียวได้ทั้งหมด · help = แอดมินในโหมดช่วยแก้: แก้ได้เฉพาะรูป คำอธิบาย แผนที่ เวลาเปิด-ปิด ค่าส่ง (พร้อมเพย์/เป๋าตังซ่อนหมด) */
export default function SettingsPage({ shop, onSaved, help = false }: { shop: MyShop; onSaved: (s: MyShop) => void; help?: boolean }) {
  const [info, setInfo] = useState({
    name: shop.name,
    description: shop.description,
    phone: shop.phone,
    promptpay_id: shop.promptpay_id,
    promptpay_name: shop.promptpay_name,
    prep_minutes: String(shop.prep_minutes),
    queue_minutes: String(shop.queue_minutes ?? 3),
    slot_capacity: String(shop.slot_capacity ?? 0),
    cuisine: shop.cuisine ?? "",
  });
  const [groups, setGroups] = useState<string[] | null>(shop.food_groups ?? null);
  const [methods, setMethods] = useState({
    accept_pickup: !!shop.accept_pickup,
    accept_delivery: !!shop.accept_delivery,
    accept_dinein: !!shop.accept_dinein,
  });
  const savedPin = shop.lat != null ? { lat: shop.lat, lng: shop.lng! } : null;
  const [pin, setPin] = useState(savedPin);
  /** กดกลับที่เดิมกี่ครั้ง */
  const [backs, setBacks] = useState(0);
  const [minOrder, setMinOrder] = useState(toBaht(shop.delivery_config.min_order));
  const [tiers, setTiers] = useState<Tier[]>(
    shop.delivery_config.fee_tiers.length
      ? shop.delivery_config.fee_tiers.map((x) => ({ up_to_km: String(x.up_to_km), fee: toBaht(x.fee) }))
      : [{ up_to_km: "1", fee: "10" }]
  );
  const [rules, setRules] = useState<Rule[]>(
    shop.delivery_config.rules.map((r) => ({
      type: r.type,
      min_subtotal: toBaht(r.min_subtotal),
      discount: r.type === "discount_over" ? toBaht(r.discount) : "",
    }))
  );
  const [hours, setHours] = useState<Hours>(shop.hours ?? EMPTY_HOURS);
  const [queueAuto, setQueueAuto] = useState(shop.queue_auto !== 0);
  const [error, setError] = useState<string | null>(null);
  const [section, setSection] = useState<Section>(() => SECTIONS.find((x) => x.id === new URLSearchParams(location.search).get("s"))?.id ?? "info");
  const [saved, setSaved] = useState(false);
  const [photo, setPhoto] = useState(shop.image_url);
  const [photoBusy, setPhotoBusy] = useState(false);

  async function pickPhoto(file: File) {
    setPhotoBusy(true);
    setError(null);
    try {
      const full = await compressImage(file, 1400);
      const r = await upload<{ image_url: string }>("/shop/image", full, await makeThumb(full, "shop"));
      setPhoto(r.image_url);
      onSaved({ ...shop, image_url: r.image_url });
    } catch (e: any) {
      setError(e.message);
    } finally {
      setPhotoBusy(false);
    }
  }
  const crop = useImageCrop("shop", pickPhoto);
  const [busy, setBusy] = useState(false);
  const [editPP, setEditPP] = useState(false);

  const config = {
    min_order: toSatang(minOrder || "0"),
    fee_tiers: tiers.filter((x) => Number(x.up_to_km) > 0).map((x) => ({ up_to_km: Number(x.up_to_km), fee: toSatang(x.fee || "0") })),
    rules: rules
      .filter((r) => Number(r.min_subtotal) > 0)
      .map((r) =>
        r.type === "free_over"
          ? { type: r.type, min_subtotal: toSatang(r.min_subtotal) }
          : { type: r.type, min_subtotal: toSatang(r.min_subtotal), discount: toSatang(r.discount || "0") }
      ),
  };
  const sortedTiers = [...config.fee_tiers].sort((a, b) => a.up_to_km - b.up_to_km);
  const preview = [
    ...sortedTiers.map((x, i) =>
      i === 0 ? t("ส่ง {0} ใน {1} กม.", { 0: baht(x.fee), 1: x.up_to_km }) : t("{0} ถึง {1} กม.", { 0: baht(x.fee), 1: x.up_to_km })
    ),
    ...config.rules.map((r) =>
      r.type === "free_over"
        ? t("ครบ {0} ส่งฟรี", { 0: baht(r.min_subtotal) })
        : t("ครบ {0} ลดค่าส่ง {1}", { 0: baht(r.min_subtotal), 1: baht((r as any).discount) })
    ),
    ...(config.min_order ? [t("ขั้นต่ำ {0}", { 0: baht(config.min_order) })] : []),
  ].join(" · ");

  async function save() {
    // บัญชีรับเงินเปลี่ยน: ให้ดูเลขเดิมกับเลขใหม่แล้วกดยืนยันอีกครั้ง (เจ้าของสั่ง 26 ธ.ค. 2569)
    const digits = (v: string) => v.replace(/\D/g, "");
    if (!help && (digits(info.promptpay_id) !== digits(shop.promptpay_id) || info.promptpay_name.trim() !== shop.promptpay_name.trim())) {
      const r = await shopAsk({
        title: t("เปลี่ยนบัญชีรับเงินของร้าน?"),
        body: (
          <span className="stack" style={{ gap: 4 }}>
            <span>{t("เดิม {0}", { 0: `${shop.promptpay_name || "—"} ${shop.promptpay_id}` })}</span>
            <strong>{t("ใหม่ {0}", { 0: `${info.promptpay_name || "—"} ${info.promptpay_id}` })}</strong>
            <span>{t("ลูกค้าจะโอนเข้าบัญชีใหม่ทันที ระบบเก็บประวัติและแจ้งเตือนทุกเครื่องของคุณ")}</span>
          </span>
        ),
        ok: t("ยืนยันเปลี่ยนบัญชี"),
        cancel: t("กลับไปตรวจ"),
      });
      if (!r) return;
    }
    setBusy(true);
    setError(null);
    setSaved(false);
    try {
      if (methods.accept_delivery && !pin) throw new Error(t("เปิดร้านส่งต้องตั้งตำแหน่งร้านในข้อมูลร้านก่อน"));
      if (methods.accept_delivery && !config.fee_tiers.length) throw new Error(t("เปิดร้านส่งต้องมีค่าส่งอย่างน้อย 1 ขั้น"));
      const r = await api<{ shop: MyShop }>("/shop", {
        method: "PATCH",
        json: help
          ? { description: info.description, ...(pin ?? {}), delivery_config: config, hours }
          : {
              ...info,
              food_groups: groups,
              prep_minutes: Number(info.prep_minutes),
              queue_minutes: Number(info.queue_minutes),
              slot_capacity: Number(info.slot_capacity),
              queue_auto: queueAuto,
              ...methods,
              ...(pin ?? {}),
              delivery_config: config,
              hours,
            },
      });
      onSaved(r.shop);
      setEditPP(false);
      setSaved(true);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  const field = (k: keyof typeof info, label: string, extra: object = {}) => (
    <label className="field">
      {label}
      <input className="input" value={info[k]} onChange={(e) => setInfo({ ...info, [k]: e.target.value })} {...extra} />
    </label>
  );

  const maskPP = (v: string) => (v ? `xxx-xxx-${v.replace(/\D/g, "").slice(-4)}` : t("ยังไม่ได้ตั้ง"));
  const maxKm = sortedTiers.length ? sortedTiers[sortedTiers.length - 1].up_to_km : 0;
  const sw = (checked: boolean, onChange: (v: boolean) => void, label: string, sub?: ReactNode) => (
    <label className="shop-switch">
      <span className="txt">
        <span className="lbl">{label}</span>
        {sub ? <span className="small muted">{sub}</span> : null}
      </span>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="sw" aria-hidden="true" />
    </label>
  );

  return (
    <div className="stack shop-settings" style={{ gap: 16 }}>
      <div className="row between wrap shop-head">
        <h1 style={{ fontSize: 26 }}>{t("ตั้งค่าร้าน")}</h1>
        <button className="btn primary" onClick={save} disabled={busy}>
          {busy ? t("กำลังบันทึก…") : t("บันทึก")}
        </button>
      </div>
      <ErrorBox message={error} />
      {saved && (
        <div className="badge ok" role="status">
          {t("บันทึกแล้ว")}
        </div>
      )}
      <nav className="sa-chips" aria-label={t("ส่วนของการตั้งค่า")}>
        {SECTIONS.filter((x) => !help || x.id !== "pay").map((x) => (
          <button
            key={x.id}
            type="button"
            className={`chip${section === x.id ? " on" : ""}`}
            aria-current={section === x.id ? "page" : undefined}
            onClick={() => setSection(x.id)}
          >
            {t(x.label)}
          </button>
        ))}
      </nav>
      {section === "info" && (
        <div className="grid shop-settings-grid">
          <div className="stack" style={{ gap: 16 }}>
            {help ? (
              <section className="card stack">
                <h2>{t("ข้อมูลร้าน")}</h2>
                {field("description", t("ขายอะไร"))}
                <div className="notice">{t("พร้อมเพย์ สลิป และยอดเงินของร้านถูกล็อก ทีมงานไม่เห็นและแก้ไม่ได้ แม้อยู่ในโหมดช่วยแก้")}</div>
              </section>
            ) : (
              <section className="card stack">
                <h2>{t("ข้อมูลร้าน")}</h2>
                {field("name", t("ชื่อร้าน"))}
                <GroupPicker value={groups} onChange={setGroups} />
                {field("description", t("ขายอะไร"))}
                <label className="field">
                  {t("เบอร์โทรร้าน")}
                  <input className="input" type="tel" value={info.phone} onChange={(e) => setInfo({ ...info, phone: e.target.value })} />
                  <span className="small muted">{t("ลูกค้าเห็นเมื่อเลือกร้านส่ง")}</span>
                </label>
              </section>
            )}
            <section className="card stack">
              <h2>{t("ตำแหน่งร้าน")}</h2>
              <span className="small muted">{t("ใช้คิดระยะส่งและปุ่มนำทาง (ปุ่มนำทางของลูกค้าเปิด Google Maps)")}</span>
              <MapPicker value={pin} onChange={setPin} home={savedPin} round={backs} />
              <PinPlace point={pin} saved={savedPin} onBack={() => setBacks((n) => n + 1)} />
            </section>
          </div>
          <div className="stack" style={{ gap: 16 }}>
            <section className="card stack" id="shop-photo">
              <h2 className="row" style={{ gap: 8 }}>
                {t("รูปหน้าร้าน")} <ImageTips kind="shop" />
              </h2>
              {crop.dialog}
              <div className="cover" style={{ borderRadius: 10, aspectRatio: "16 / 9", height: "auto" }}>
                {photo ? (
                  <img src={photo} alt={t("รูปหน้าร้าน")} />
                ) : (
                  <span className="small" style={{ fontWeight: 400 }}>
                    {t("ยังไม่มีรูป")}
                  </span>
                )}
              </div>
              <label className="btn img-pick">
                {photoBusy ? t("กำลังอัปโหลด…") : photo ? t("เปลี่ยนรูปหน้าร้าน") : t("เพิ่มรูปหน้าร้าน")}
                <input
                  type="file"
                  accept="image/*"
                  disabled={photoBusy}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = "";
                    if (f) crop.pick(f);
                  }}
                />
              </label>
              <span className="small muted">{t("เลือกรูปแล้วปรับกรอบ 16:9 ได้ก่อนบันทึก · ลูกค้าเห็นในหน้าแรกและหน้าเมนู")}</span>
              <h2 style={{ paddingTop: 8 }}>{t("ขนาดรูปที่ใช้ในแอป")}</h2>
              <div className="shop-sizes">
                {Object.values(IMAGE_SPECS).map((x) => (
                  <Fragment key={x.label}>
                    <span>{t(x.label)}</span>
                    <span>
                      {x.ratio} · {x.w} × {x.h}
                    </span>
                  </Fragment>
                ))}
              </div>
            </section>
          </div>
        </div>
      )}
      {section === "hours" && (
        <div className="grid shop-settings-grid">
          <div className="stack" style={{ gap: 16 }}>
            <div id="shop-hours">
              <HoursEditor value={hours} onChange={setHours} />
            </div>
          </div>
          <div className="stack" style={{ gap: 16 }}>
            {!help && (
              <section className="card stack">
                <h2>{t("คิวและนัดเวลารับ")}</h2>
                <label className="field">
                  {t("เวลาทำโดยประมาณ (นาที)")}
                  <input
                    className="input"
                    type="number"
                    min={1}
                    value={info.prep_minutes}
                    onChange={(e) => setInfo({ ...info, prep_minutes: e.target.value })}
                  />
                  <span className="small muted">{t("ตัวจับเวลาในออเดอร์เป็นสีแดงเมื่อเกินนี้")}</span>
                </label>
                <label className="row" style={{ gap: 8, alignItems: "flex-start" }}>
                  <input type="checkbox" checked={queueAuto} onChange={(e) => setQueueAuto(e.target.checked)} style={{ marginTop: 4 }} />
                  <span className="stack" style={{ gap: 0 }}>
                    <span>{t("คำนวณนาทีต่อออเดอร์อัตโนมัติ")}</span>
                    <span className="small muted">
                      {shop.queue_minutes_auto
                        ? t("จากเวลาที่ร้านทำจริง 7 วันล่าสุด: {0} นาทีต่อออเดอร์", { 0: shop.queue_minutes_auto })
                        : t("ยังมีข้อมูลไม่พอ (ต้องมีออเดอร์ที่พร้อมต่อเนื่องอย่างน้อย 20 ครั้งใน 7 วัน) ระหว่างนี้ใช้ค่าที่ตั้งเอง")}
                    </span>
                  </span>
                </label>
                {field("queue_minutes", t("นาทีต่อออเดอร์ (ใช้ประมาณเวลารอคิว)"), { type: "number", min: 1, max: 30 })}
                <span className="small muted">{queueAuto ? t("ใช้เมื่อปิดอัตโนมัติ หรือข้อมูลยังไม่พอ") : t("ลูกค้าเห็นเวลารอ = เวลาทำ + จำนวนคิวก่อนหน้า × นาทีต่อออเดอร์")}</span>
                {field("slot_capacity", t("รับนัดได้กี่ออเดอร์ต่อช่วง 15 นาที (0 = ไม่เปิดให้นัด)"), { type: "number", min: 0, max: 50 })}
                <span className="small muted">{t("ใช้กับรับที่ร้านเท่านั้น · ลูกค้านัดได้เฉพาะวันนี้ในเวลาเปิดร้าน")}</span>
              </section>
            )}
          </div>
        </div>
      )}
      {section === "methods" && (
        <div className="grid shop-settings-grid">
          <div className="stack" style={{ gap: 16 }}>
            {!help && (
              <section className="card stack">
                <h2>{t("วิธีรับ")}</h2>
                <div className="shop-switches">
                  {sw(methods.accept_pickup, (v) => setMethods({ ...methods, accept_pickup: v }), t("รับที่ร้าน"), t("ลูกค้าบอกรหัสรับ"))}
                  {sw(
                    methods.accept_delivery,
                    (v) => setMethods({ ...methods, accept_delivery: v }),
                    t("ร้านส่งเอง"),
                    maxKm ? t("ส่งไกลสุด {0} กม. · ตั้งค่าส่งด้านล่าง", { 0: maxKm }) : t("ตั้งค่าส่งด้านล่าง")
                  )}
                  {sw(methods.accept_dinein, (v) => setMethods({ ...methods, accept_dinein: v }), t("กินที่ร้าน"), t("พิมพ์ QR ติดโต๊ะได้"))}
                </div>
                {/* ปุ่มขึ้นเมื่อร้านเปิดกินที่ร้านแล้ว (บันทึกแล้ว) และร้านอนุมัติแล้ว */}
                {methods.accept_dinein && !!shop.accept_dinein && shop.status === "approved" && (
                  <div>
                    <Link href="/shop/tables" className="btn">
                      {t("พิมพ์ QR โต๊ะ")}
                    </Link>
                  </div>
                )}
              </section>
            )}
            <section className="card stack">
              <h2>{t("ค่าส่งตามระยะ")}</h2>
              {tiers.map((tier, i) => (
                <div key={i} className="row wrap small">
                  {t("ถึง")}
                  <input
                    className="input sm"
                    aria-label={t("ระยะขั้นที่ {0} (กม.)", { 0: i + 1 })}
                    type="number"
                    step="0.5"
                    min="0.5"
                    value={tier.up_to_km}
                    onChange={(e) => setTiers(tiers.map((x, j) => (j === i ? { ...x, up_to_km: e.target.value } : x)))}
                  />

                  {t("กม. ค่าส่ง")}
                  <input
                    className="input sm"
                    aria-label={t("ค่าส่งขั้นที่ {0} (บาท)", { 0: i + 1 })}
                    type="number"
                    min="0"
                    value={tier.fee}
                    onChange={(e) => setTiers(tiers.map((x, j) => (j === i ? { ...x, fee: e.target.value } : x)))}
                  />

                  {t("บาท")}
                  {tiers.length > 1 && (
                    <button className="btn sm" onClick={() => setTiers(tiers.filter((_, j) => j !== i))} aria-label={t("ลบขั้นที่ {0}", { 0: i + 1 })}>
                      {t("ลบ")}
                    </button>
                  )}
                </div>
              ))}
              <span className="small muted">{t('ไกลกว่าขั้นสุดท้าย ลูกค้าเลือก "ร้านส่ง" ไม่ได้ · ระยะคิดจากเส้นตรง × 1.3')}</span>
              <button className="btn sm" style={{ alignSelf: "flex-start" }} onClick={() => setTiers([...tiers, { up_to_km: "", fee: "" }])}>
                {t("+ เพิ่มขั้นระยะ")}
              </button>
            </section>
          </div>
          <div className="stack" style={{ gap: 16 }}>
            {methods.accept_delivery && (
              <section className="card stack">
                <h2>{t("พื้นที่ส่งบนแผนที่")}</h2>
                {pin && sortedTiers.length ? (
                  <>
                    <DeliveryRadiusMap
                      center={pin}
                      tiers={sortedTiers.map((x) => ({ up_to_km: x.up_to_km, label: t("{0} กม. · {1}", { 0: x.up_to_km, 1: baht(x.fee) }) }))}
                    />
                    <p className="small muted" style={{ margin: 0 }}>
                      {t('วงบนแผนที่ = ระยะเส้นตรง ÷ 1.3 (ระบบคิดระยะถนนประมาณเส้นตรง × 1.3) · นอกวงนอกสุด ลูกค้าเลือก "ร้านส่ง" ไม่ได้')}
                    </p>
                  </>
                ) : (
                  <span className="small muted">{t("ตั้งตำแหน่งร้านและค่าส่งอย่างน้อย 1 ขั้น แล้ววงระยะส่งจะแสดงที่นี่")}</span>
                )}
              </section>
            )}
            <section className="card stack">
              <h2>{t("เงื่อนไขลดค่าส่ง")}</h2>
              {rules.map((r, i) => (
                <div key={i} className="row wrap small">
                  {t("ซื้อครบ")}
                  <input
                    className="input sm"
                    aria-label={t("ยอดซื้อ (บาท)")}
                    type="number"
                    min="1"
                    value={r.min_subtotal}
                    onChange={(e) => setRules(rules.map((x, j) => (j === i ? { ...x, min_subtotal: e.target.value } : x)))}
                  />

                  {t("บาท")}
                  <select
                    className="input"
                    style={{ width: "auto", height: 40 }}
                    aria-label={t("ประเภทส่วนลด")}
                    value={r.type}
                    onChange={(e) => setRules(rules.map((x, j) => (j === i ? { ...x, type: e.target.value as Rule["type"] } : x)))}
                  >
                    <option value="free_over">{t("ส่งฟรี")}</option>
                    <option value="discount_over">{t("ลดค่าส่ง")}</option>
                  </select>
                  {r.type === "discount_over" && (
                    <>
                      <input
                        className="input sm"
                        aria-label={t("ลดค่าส่ง (บาท)")}
                        type="number"
                        min="1"
                        value={r.discount}
                        onChange={(e) => setRules(rules.map((x, j) => (j === i ? { ...x, discount: e.target.value } : x)))}
                      />

                      {t("บาท")}
                    </>
                  )}
                  <button className="btn sm" onClick={() => setRules(rules.filter((_, j) => j !== i))}>
                    {t("ลบ")}
                  </button>
                </div>
              ))}
              <label className="row small">
                {t("ยอดขั้นต่ำสำหรับร้านส่ง")}
                <input
                  className="input sm"
                  aria-label={t("ยอดขั้นต่ำ (บาท)")}
                  type="number"
                  min="0"
                  value={minOrder}
                  onChange={(e) => setMinOrder(e.target.value)}
                />

                {t("บาท")}
              </label>
              <button
                className="btn sm"
                style={{ alignSelf: "flex-start" }}
                onClick={() => setRules([...rules, { type: "free_over", min_subtotal: "100", discount: "" }])}
              >
                {t("+ เพิ่มเงื่อนไข")}
              </button>
              <span className="small muted">{t("เข้าหลายเงื่อนไข ระบบใช้ตัวที่ถูกที่สุดตัวเดียว")}</span>
            </section>
            <section className="card soft stack">
              <h2>{t("ลูกค้าจะเห็นแบบนี้")}</h2>
              <span className="small price">{methods.accept_delivery ? preview || t("ยังไม่ได้ตั้งค่าส่ง") : t("ไม่ได้เปิดร้านส่ง")}</span>
            </section>
          </div>
        </div>
      )}
      {section === "pay" && (
        <div className="grid shop-settings-grid">
          <div className="stack" style={{ gap: 16 }}>
            {!help && <PayWaysSettings shop={shop} onSaved={onSaved} />}
            {!help && (
              <section className="card stack">
                <h2>{t("รับเงินพร้อมเพย์")}</h2>
                {editPP ? (
                  <>
                    {field("promptpay_id", t("พร้อมเพย์รับเงิน"), { inputMode: "numeric" })}
                    {field("promptpay_name", t("ชื่อบัญชีพร้อมเพย์"))}
                    <span className="small muted">{t("กดบันทึกด้านบนเพื่อใช้เลขใหม่")}</span>
                  </>
                ) : (
                  <>
                    <div className="shop-kv">
                      <span className="small muted">{t("พร้อมเพย์")}</span>
                      <span>{maskPP(shop.promptpay_id)}</span>
                    </div>
                    <div className="shop-kv">
                      <span className="small muted">{t("ชื่อบัญชี")}</span>
                      <span>{shop.promptpay_name || "—"}</span>
                    </div>
                  </>
                )}
                <div className="shop-info-box">
                  <InfoIcon />
                  <span>{t("เข้ารหัสไว้ แอดมินและพนักงานไม่เห็น")}</span>
                </div>
                {!editPP && <PayoutHistory key={`${shop.promptpay_id}${shop.promptpay_name}${shop.bank_account}`} />}
                {!editPP && (
                  <div>
                    <button type="button" className="btn" onClick={() => setEditPP(true)}>
                      {t("เปลี่ยนพร้อมเพย์")}
                    </button>
                  </div>
                )}
              </section>
            )}
          </div>
          <div className="stack" style={{ gap: 16 }}>
            {!help && <SlipBankSettings />}
            {!help && <PayShopSettings shop={shop} onSaved={onSaved} />}
          </div>
        </div>
      )}
    </div>
  );
}
