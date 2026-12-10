import { useCallback, useEffect, useMemo, useState } from "react";
import { api, baht } from "@/lib/api.ts";
import { parseLineKey, useCart } from "@/lib/cart.ts";
import { MapPicker } from "@/components/MapPicker.tsx";
import { describeChoices } from "@shared/menu.ts";
import { navigate } from "@/app/router.tsx";
import { useSession } from "@/app/session.tsx";
import { BackBar, ErrorBox, Loading } from "@/components/ui.tsx";
import type { ShopDetail } from "./ShopPage.tsx";
import { t } from "@/lib/i18n.ts";
import { deliveryText, type DeliveryConfig } from "@/lib/delivery-text.ts";
import { slotText } from "@/lib/queue-text.ts";

type Method = "pickup" | "delivery" | "dinein";
type Slot = { at: number; left: number };
type Quote = { subtotal: number; delivery_fee: number; total: number; distance_m: number | null; next_free_at: number | null };

export default function CheckoutPage({ shopId }: { shopId: string }) {
  const { me } = useSession();
  const [data, setData] = useState<ShopDetail | null>(null);
  const [cart, setCart] = useCart(shopId);
  const [method, setMethod] = useState<Method | null>(null);
  const [pin, setPin] = useState<{ lat: number; lng: number } | null>(null);
  const [note, setNote] = useState("");
  const [phone, setPhone] = useState("");
  const [table, setTable] = useState("");
  const [quote, setQuote] = useState<Quote | null>(null);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [when, setWhen] = useState<"asap" | "slot">("asap");
  const [slots, setSlots] = useState<Slot[] | null>(null);
  const [slotAt, setSlotAt] = useState<number | null>(null);

  useEffect(() => {
    api<ShopDetail>(`/shops/${shopId}`)
      .then((d) => {
        setData(d);
        const m = d.shop.methods;
        setMethod(m.pickup ? "pickup" : m.delivery ? "delivery" : m.dinein ? "dinein" : null);
      })
      .catch((e) => setError(e.message));
  }, [shopId]);

  const lines = useMemo(() => {
    const byId = new Map((data?.items ?? []).map((i) => [i.id, i]));
    return Object.entries(cart).flatMap(([key, qty]) => {
      const p = parseLineKey(key);
      const it = byId.get(p.id);
      if (!it || qty <= 0) return [];
      const d = describeChoices(it.options, p.choices);
      return [{ key, id: it.id, name: it.name, price: it.price + d.extra, qty, optText: d.text, choices: p.choices, note: p.note }];
    });
  }, [data, cart]);
  const items = lines.map((l) => ({ id: l.id, qty: l.qty, choices: l.choices, note: l.note || undefined }));
  const setQty = (key: string, q: number) => setCart({ ...cart, [key]: Math.max(0, Math.min(50, q)) });
  const itemsKey = JSON.stringify(items);

  useEffect(() => {
    if (!method || !items.length) return;
    if (method === "delivery" && !pin) {
      setQuote(null);
      setQuoteError(null);
      return;
    }
    let alive = true;
    api<Quote>("/quote", { method: "POST", json: { shopId, items, method, ...(pin ?? {}) } })
      .then((q) => alive && (setQuote(q), setQuoteError(null)))
      .catch((e) => alive && (setQuote(null), setQuoteError(e.message)));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [method, pin, itemsKey, shopId]);

  // นัดเวลารับ: โหลดช่วงที่ว่างเมื่อเลือก "นัดเวลารับ" (โหลดใหม่ทุกครั้งที่เปิด เพราะที่ว่างเปลี่ยนตลอด)
  const slotsOn = method === "pickup" && !!data?.shop.pickup_slots;
  useEffect(() => {
    if (!slotsOn || when !== "slot") return;
    let alive = true;
    setSlots(null);
    api<{ slots: Slot[] }>(`/shops/${shopId}/slots`)
      .then((r) => alive && setSlots(r.slots))
      .catch(() => alive && setSlots([]));
    return () => {
      alive = false;
    };
  }, [slotsOn, when, shopId]);

  // เลื่อนแผนที่จบแต่ละครั้ง = ตั้งหมุดใหม่ (ไม่เปลี่ยนถ้าขยับไม่ถึง ~1 เมตร กันคิดราคาซ้ำ)
  const setPinStable = useCallback(
    (p: { lat: number; lng: number }) => setPin((prev) => (prev && Math.abs(prev.lat - p.lat) < 1e-5 && Math.abs(prev.lng - p.lng) < 1e-5 ? prev : p)),
    []
  );

  async function placeOrder() {
    if (!me?.user) return navigate(`/login?next=${encodeURIComponent(location.pathname)}`);
    setBusy(true);
    setError(null);
    try {
      const r = await api<{ id: string }>("/orders", {
        method: "POST",
        json: {
          shopId,
          items,
          method,
          phone,
          note,
          tableLabel: table,
          ...(method === "delivery" ? pin : {}),
          ...(slotsOn && when === "slot" && slotAt ? { pickupAt: slotAt } : {}),
        },
      });
      setCart({});
      navigate(`/o/${r.id}`, true);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  if (!data && !error) return <Loading />;
  const shop = data?.shop;
  const options: { id: Method; label: string; sub: string; on: boolean }[] = shop
    ? [
        { id: "pickup", label: t("รับที่ร้าน"), sub: t("พร้อมใน ~{0} นาที", { 0: shop.prep_minutes }), on: shop.methods.pickup },
        { id: "delivery", label: t("ร้านส่ง"), sub: deliveryText(shop.delivery) || t("ร้านส่งถึงจุดที่ปักหมุด"), on: shop.methods.delivery },
        { id: "dinein", label: t("กินที่ร้าน"), sub: t("บอกเลขโต๊ะ หรือเวลาที่จะไปถึง"), on: shop.methods.dinein },
      ]
    : [];
  const canOrder =
    !!quote &&
    !!method &&
    lines.length > 0 &&
    (method !== "delivery" || (!!pin && phone.replace(/\D/g, "").length >= 9)) &&
    (!slotsOn || when === "asap" || slotAt != null);

  return (
    <div className="phone">
      <BackBar href={`/s/${shopId}`} title={t("ตะกร้า · {0}", { 0: shop?.name ?? "" })} />
      <div className="phone-body">
        <ErrorBox message={error} />
        {lines.length === 0 ? (
          <div className="empty">{t("ตะกร้าว่าง")}</div>
        ) : (
          <div className="card" style={{ padding: "4px 14px" }}>
            {lines.map((l) => (
              <div key={l.key} className="list-row">
                <div className="stack spacer" style={{ gap: 2, minWidth: 0 }}>
                  <span>{l.name}</span>
                  {(l.optText || l.note) && (
                    <span className="opt-line">{[l.optText, l.note && t("หมายเหตุ: {0}", { 0: l.note })].filter(Boolean).join(" · ")}</span>
                  )}
                  <span className="small">{baht(l.price * l.qty)}</span>
                </div>
                <div className="stepper" style={{ height: 40 }}>
                  <button aria-label={t("ลด {0}", { 0: l.name })} style={{ height: 38, width: 38 }} onClick={() => setQty(l.key, l.qty - 1)}>
                    −
                  </button>
                  <span aria-live="polite">{l.qty}</span>
                  <button aria-label={t("เพิ่ม {0}", { 0: l.name })} style={{ height: 38, width: 38 }} onClick={() => setQty(l.key, l.qty + 1)}>
                    +
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
        <div className="stack" role="radiogroup" aria-label={t("วิธีรับอาหาร")}>
          <h2>{t("รับอาหารยังไง")}</h2>
          {options.map((o) => (
            <button
              key={o.id}
              role="radio"
              aria-checked={method === o.id}
              className={`option${method === o.id ? " on" : ""}`}
              disabled={!o.on}
              onClick={() => setMethod(o.id)}
            >
              <span className="dot" />
              <span className="stack" style={{ gap: 0 }}>
                <span style={{ fontWeight: 500 }}>{o.label}</span>
                <span className="small muted">{o.on ? o.sub : t("ร้านนี้ไม่เปิดรับ")}</span>
              </span>
            </button>
          ))}
        </div>
        {method === "delivery" && (
          <div className="stack">
            <div className="row between">
              <span className="small muted">{t("จุดส่ง")}</span>
              {quote?.distance_m != null && (
                <span className="small muted">
                  {(quote.distance_m / 1000).toFixed(1)} {t("กม. จากร้าน")}
                </span>
              )}
            </div>
            <MapPicker value={pin} onChange={setPinStable} />
            <label className="field">
              {t("รายละเอียดจุดส่ง")}
              <input className="input" placeholder={t("เช่น หน้าตึก 81 ชั้น 1 ใส่เสื้อสีแดง")} value={note} onChange={(e) => setNote(e.target.value)} />
            </label>
            <label className="field">
              {t("เบอร์โทร")}
              <input className="input" type="tel" inputMode="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
            </label>
          </div>
        )}
        {method === "dinein" && (
          <label className="field">
            {t("เลขโต๊ะ (ถ้ายังไม่ถึงร้าน ใส่เวลาที่จะไปถึง)")}
            <input className="input" value={table} onChange={(e) => setTable(e.target.value)} placeholder={t("เช่น โต๊ะ 4 หรือ 12:30")} />
          </label>
        )}
        {slotsOn && (
          <div className="stack">
            <h2>{t("รับเมื่อไหร่")}</h2>
            <div className="seg-tabs" role="tablist" aria-label={t("รับเมื่อไหร่")}>
              <button role="tab" aria-selected={when === "asap"} className={when === "asap" ? "on" : ""} onClick={() => setWhen("asap")}>
                {t("รับเร็วที่สุด")}
              </button>
              <button role="tab" aria-selected={when === "slot"} className={when === "slot" ? "on" : ""} onClick={() => setWhen("slot")}>
                {t("นัดเวลารับ")}
              </button>
            </div>
            {when === "slot" &&
              (!slots ? (
                <Loading />
              ) : slots.length === 0 ? (
                <div className="small muted">{t("วันนี้ไม่มีช่วงนัดรับที่ว่างแล้ว")}</div>
              ) : (
                <div className="slot-grid" role="radiogroup" aria-label={t("เลือกช่วงเวลานัดรับ")}>
                  {slots.map((sl) => (
                    <button
                      key={sl.at}
                      role="radio"
                      aria-checked={slotAt === sl.at}
                      className={`slot-btn${slotAt === sl.at ? " on" : ""}`}
                      disabled={sl.left <= 0}
                      onClick={() => setSlotAt(sl.at)}
                    >
                      <span>{slotText(sl.at)}</span>
                      <span className="small">{sl.left <= 0 ? t("เต็มแล้ว") : t("เหลือ {n} ที่", { n: sl.left })}</span>
                    </button>
                  ))}
                </div>
              ))}
          </div>
        )}
        {method === "pickup" && (
          <label className="field">
            {t("หมายเหตุถึงร้าน (ถ้ามี)")}
            <input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder={t("เช่น ไม่ใส่ผัก")} />
          </label>
        )}
      </div>
      <div className="bottom-bar">
        {quoteError && <div className="error">{quoteError}</div>}
        {quote?.next_free_at && (
          <div className="notice">
            {t("ซื้ออีก")} {baht(quote.next_free_at - quote.subtotal)} {t("ส่งฟรี")}
          </div>
        )}
        <div className="row between small muted">
          <span>{t("ค่าอาหาร")}</span>
          <span>{baht(quote?.subtotal ?? lines.reduce((s, l) => s + l.price * l.qty, 0))}</span>
        </div>
        {method === "delivery" && (
          <div className="row between small muted">
            <span>{t("ค่าส่ง")}</span>
            <span>{quote ? baht(quote.delivery_fee) : t("ปักหมุดก่อน")}</span>
          </div>
        )}
        <div className="row between" style={{ fontSize: 17, fontWeight: 600 }}>
          <span>{t("รวม")}</span>
          <span>{quote ? baht(quote.total) : "–"}</span>
        </div>
        <button className="btn primary block" disabled={!canOrder || busy} onClick={placeOrder}>
          {busy ? t("กำลังสร้างออเดอร์…") : me?.user ? t("ไปจ่ายเงิน") : t("เข้าสู่ระบบเพื่อสั่ง")}
        </button>
      </div>
    </div>
  );
}
