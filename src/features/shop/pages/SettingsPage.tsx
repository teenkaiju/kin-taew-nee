import { useState } from "react";
import { CUISINES } from "@shared/menu.ts";
import { api, baht, upload } from "@/lib/api.ts";
import { compressImage } from "@/lib/image.ts";
import { getLocation } from "@/lib/location.ts";
import { ErrorBox, PinIcon } from "@/components/ui.tsx";
import type { MyShop } from "@/features/shop/ShopApp.tsx";

type Tier = { up_to_km: string; fee: string };
type Rule = { type: "free_over" | "discount_over"; min_subtotal: string; discount: string };

const toBaht = (s: number) => String(s / 100);
const toSatang = (b: string) => Math.round(Number(b) * 100);

export default function SettingsPage({ shop, onSaved }: { shop: MyShop; onSaved: (s: MyShop) => void }) {
  const [info, setInfo] = useState({
    name: shop.name,
    description: shop.description,
    phone: shop.phone,
    promptpay_id: shop.promptpay_id,
    promptpay_name: shop.promptpay_name,
    prep_minutes: String(shop.prep_minutes),
    cuisine: shop.cuisine ?? "",
  });
  const [methods, setMethods] = useState({
    accept_pickup: !!shop.accept_pickup,
    accept_delivery: !!shop.accept_delivery,
    accept_dinein: !!shop.accept_dinein,
  });
  const [pin, setPin] = useState(shop.lat != null ? { lat: shop.lat, lng: shop.lng! } : null);
  const [minOrder, setMinOrder] = useState(toBaht(shop.delivery_config.min_order));
  const [tiers, setTiers] = useState<Tier[]>(
    shop.delivery_config.fee_tiers.length
      ? shop.delivery_config.fee_tiers.map((t) => ({ up_to_km: String(t.up_to_km), fee: toBaht(t.fee) }))
      : [{ up_to_km: "1", fee: "10" }]
  );
  const [rules, setRules] = useState<Rule[]>(
    shop.delivery_config.rules.map((r) => ({
      type: r.type,
      min_subtotal: toBaht(r.min_subtotal),
      discount: r.type === "discount_over" ? toBaht(r.discount) : "",
    }))
  );
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [photo, setPhoto] = useState(shop.image_url);
  const [photoBusy, setPhotoBusy] = useState(false);

  async function pickPhoto(file: File) {
    setPhotoBusy(true);
    setError(null);
    try {
      const r = await upload<{ image_url: string }>("/shop/image", await compressImage(file, 1400));
      setPhoto(r.image_url);
      onSaved({ ...shop, image_url: r.image_url });
    } catch (e: any) {
      setError(e.message);
    } finally {
      setPhotoBusy(false);
    }
  }
  const [busy, setBusy] = useState(false);

  const config = {
    min_order: toSatang(minOrder || "0"),
    fee_tiers: tiers.filter((t) => Number(t.up_to_km) > 0).map((t) => ({ up_to_km: Number(t.up_to_km), fee: toSatang(t.fee || "0") })),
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
    ...sortedTiers.map((t, i) => (i === 0 ? `ส่ง ${baht(t.fee)} ใน ${t.up_to_km} กม.` : `${baht(t.fee)} ถึง ${t.up_to_km} กม.`)),
    ...config.rules.map((r) =>
      r.type === "free_over" ? `ครบ ${baht(r.min_subtotal)} ส่งฟรี` : `ครบ ${baht(r.min_subtotal)} ลดค่าส่ง ${baht((r as any).discount)}`
    ),
    ...(config.min_order ? [`ขั้นต่ำ ${baht(config.min_order)}`] : []),
  ].join(" · ");

  async function save() {
    setBusy(true);
    setError(null);
    setSaved(false);
    try {
      if (methods.accept_delivery && !pin) throw new Error("เปิดร้านส่งต้องตั้งตำแหน่งร้านก่อน");
      if (methods.accept_delivery && !config.fee_tiers.length) throw new Error("เปิดร้านส่งต้องมีค่าส่งอย่างน้อย 1 ขั้น");
      const r = await api<{ shop: MyShop }>("/shop", {
        method: "PATCH",
        json: { ...info, prep_minutes: Number(info.prep_minutes), ...methods, ...(pin ?? {}), delivery_config: config },
      });
      onSaved(r.shop);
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

  return (
    <div className="stack" style={{ gap: 16 }}>
      <div className="row between wrap">
        <h1 style={{ fontSize: 26 }}>ตั้งค่าร้าน วิธีรับ ค่าส่ง</h1>
        <button className="btn primary" onClick={save} disabled={busy}>
          {busy ? "กำลังบันทึก…" : "บันทึก"}
        </button>
      </div>
      <ErrorBox message={error} />
      {saved && (
        <div className="badge ok" role="status">
          บันทึกแล้ว
        </div>
      )}
      <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))" }}>
        <div className="stack" style={{ gap: 16 }}>
          <section className="card stack">
            <h2>รูปหน้าร้าน</h2>
            <div className="cover" style={{ borderRadius: 12 }}>
              {photo ? (
                <img src={photo} alt="รูปหน้าร้าน" />
              ) : (
                <span className="small" style={{ fontWeight: 400 }}>
                  ยังไม่มีรูป
                </span>
              )}
            </div>
            <label className="btn img-pick">
              {photoBusy ? "กำลังอัปโหลด…" : photo ? "เปลี่ยนรูปหน้าร้าน" : "เพิ่มรูปหน้าร้าน"}
              <input type="file" accept="image/*" disabled={photoBusy} onChange={(e) => e.target.files?.[0] && pickPhoto(e.target.files[0])} />
            </label>
            <span className="small muted">รูปแนวนอนจะสวยที่สุด ลูกค้าเห็นในหน้าแรกและหน้าเมนู</span>
          </section>
          <section className="card stack">
            <h2>ข้อมูลร้าน</h2>
            {field("name", "ชื่อร้าน")}
            <label className="field">
              หมวดอาหาร (ใช้กรองในหน้าแรก)
              <select className="input" value={info.cuisine} onChange={(e) => setInfo({ ...info, cuisine: e.target.value })}>
                <option value="">ไม่ระบุ</option>
                {CUISINES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
            {field("description", "ขายอะไร")}
            {field("phone", "เบอร์โทรร้าน", { type: "tel" })}
            {field("promptpay_id", "พร้อมเพย์รับเงิน", { inputMode: "numeric" })}
            {field("promptpay_name", "ชื่อบัญชีพร้อมเพย์")}
            {field("prep_minutes", "เวลาทำโดยประมาณ (นาที)", { type: "number", min: 1 })}
            <button
              className="btn"
              style={{ justifyContent: "flex-start" }}
              onClick={() =>
                getLocation()
                  .then(setPin)
                  .catch((e) => setError(e.message))
              }
            >
              <PinIcon />
              {pin ? `ตำแหน่งร้าน ${pin.lat.toFixed(4)}, ${pin.lng.toFixed(4)} · ตั้งใหม่` : "ตั้งตำแหน่งร้าน (ใช้ตำแหน่งปัจจุบัน)"}
            </button>
          </section>
          <section className="card stack" style={{ gap: 2 }}>
            <h2 style={{ marginBottom: 6 }}>เปิดรับแบบไหนบ้าง</h2>
            {(
              [
                ["accept_pickup", "รับที่ร้าน"],
                ["accept_delivery", "ร้านส่ง"],
                ["accept_dinein", "กินที่ร้าน"],
              ] as const
            ).map(([k, label]) => (
              <label key={k} className="check">
                <input type="checkbox" checked={methods[k]} onChange={(e) => setMethods({ ...methods, [k]: e.target.checked })} />
                {label}
              </label>
            ))}
          </section>
        </div>
        <div className="stack" style={{ gap: 16 }}>
          <section className="card stack">
            <h2>ค่าส่งตามระยะ</h2>
            {tiers.map((t, i) => (
              <div key={i} className="row wrap small">
                ถึง
                <input
                  className="input sm"
                  aria-label={`ระยะขั้นที่ ${i + 1} (กม.)`}
                  type="number"
                  step="0.5"
                  min="0.5"
                  value={t.up_to_km}
                  onChange={(e) => setTiers(tiers.map((x, j) => (j === i ? { ...x, up_to_km: e.target.value } : x)))}
                />
                กม. ค่าส่ง
                <input
                  className="input sm"
                  aria-label={`ค่าส่งขั้นที่ ${i + 1} (บาท)`}
                  type="number"
                  min="0"
                  value={t.fee}
                  onChange={(e) => setTiers(tiers.map((x, j) => (j === i ? { ...x, fee: e.target.value } : x)))}
                />
                บาท
                {tiers.length > 1 && (
                  <button className="btn sm" onClick={() => setTiers(tiers.filter((_, j) => j !== i))} aria-label={`ลบขั้นที่ ${i + 1}`}>
                    ลบ
                  </button>
                )}
              </div>
            ))}
            <span className="small muted">ไกลกว่าขั้นสุดท้าย ลูกค้าเลือก "ร้านส่ง" ไม่ได้ · ระยะคิดจากเส้นตรง × 1.3</span>
            <button className="btn sm" style={{ alignSelf: "flex-start" }} onClick={() => setTiers([...tiers, { up_to_km: "", fee: "" }])}>
              + เพิ่มขั้นระยะ
            </button>
          </section>
          <section className="card stack">
            <h2>เงื่อนไขลดค่าส่ง</h2>
            {rules.map((r, i) => (
              <div key={i} className="row wrap small">
                ซื้อครบ
                <input
                  className="input sm"
                  aria-label="ยอดซื้อ (บาท)"
                  type="number"
                  min="1"
                  value={r.min_subtotal}
                  onChange={(e) => setRules(rules.map((x, j) => (j === i ? { ...x, min_subtotal: e.target.value } : x)))}
                />
                บาท
                <select
                  className="input"
                  style={{ width: "auto", height: 40 }}
                  aria-label="ประเภทส่วนลด"
                  value={r.type}
                  onChange={(e) => setRules(rules.map((x, j) => (j === i ? { ...x, type: e.target.value as Rule["type"] } : x)))}
                >
                  <option value="free_over">ส่งฟรี</option>
                  <option value="discount_over">ลดค่าส่ง</option>
                </select>
                {r.type === "discount_over" && (
                  <>
                    <input
                      className="input sm"
                      aria-label="ลดค่าส่ง (บาท)"
                      type="number"
                      min="1"
                      value={r.discount}
                      onChange={(e) => setRules(rules.map((x, j) => (j === i ? { ...x, discount: e.target.value } : x)))}
                    />
                    บาท
                  </>
                )}
                <button className="btn sm" onClick={() => setRules(rules.filter((_, j) => j !== i))}>
                  ลบ
                </button>
              </div>
            ))}
            <label className="row small">
              ยอดขั้นต่ำสำหรับร้านส่ง
              <input className="input sm" aria-label="ยอดขั้นต่ำ (บาท)" type="number" min="0" value={minOrder} onChange={(e) => setMinOrder(e.target.value)} />
              บาท
            </label>
            <button
              className="btn sm"
              style={{ alignSelf: "flex-start" }}
              onClick={() => setRules([...rules, { type: "free_over", min_subtotal: "100", discount: "" }])}
            >
              + เพิ่มเงื่อนไข
            </button>
            <span className="small muted">เข้าหลายเงื่อนไข ระบบใช้ตัวที่ถูกที่สุดตัวเดียว</span>
          </section>
          <section className="card soft stack">
            <h2>ลูกค้าจะเห็นแบบนี้</h2>
            <span className="small price">{methods.accept_delivery ? preview || "ยังไม่ได้ตั้งค่าส่ง" : "ไม่ได้เปิดร้านส่ง"}</span>
          </section>
        </div>
      </div>
    </div>
  );
}
