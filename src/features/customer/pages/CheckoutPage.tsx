import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api, baht } from "@/lib/api.ts";
import { useWide } from "@/lib/use-wide.ts";
import { useCart } from "@/lib/cart.ts";
import { MapPicker, MapView } from "@/components/MapPicker.tsx";
import { cartLines } from "@/features/customer/promo-view.tsx";
import { navigate } from "@/app/router.tsx";
import { useSession } from "@/app/session.tsx";
import { getTable, seatTable } from "@/lib/table.ts";
import { TABLE_LABEL_MAX, normalizeTableLabel } from "@shared/table.ts";
import { BackBar, ErrorBox, Loading } from "@/components/ui.tsx";
import type { PublicCode, ShopDetail } from "./ShopPage.tsx";
import { t } from "@/lib/i18n.ts";
import { deliveryText, type DeliveryConfig } from "@/lib/delivery-text.ts";
import { slotText, waitMinutes } from "@/lib/queue-text.ts";
import { replay } from "@/lib/motion.tsx";
import { FoldRow, PressLabel, SlideMark, SoftPrice, usePress, useRows } from "@/lib/transitions.tsx";
import { LoginSheet } from "@/features/auth/LoginSheet.tsx";
import { Icon } from "@/features/customer/components/kit.tsx";
import { cameFromAd, clearFromAd } from "@/lib/ad-source.ts";
import { SPICE_TEXT, type Diet } from "@shared/diet.ts";
import { customerSound } from "@/lib/sound.ts";
import PhoneCart from "@/features/customer/phone/PhoneCart.tsx";

type Method = "pickup" | "delivery" | "dinein";
/** ที่อยู่ที่บันทึกไว้ในบัญชี (GET /account/addresses) */
type SavedAddr = { id: string; label: string; note: string | null; lat: number; lng: number; is_default: boolean };
type Slot = { at: number; left: number };
type PayMethod = "promptpay" | "payshop";
type Quote = {
  subtotal: number;
  delivery_fee: number;
  discount: number;
  discount_code: string | null;
  discount_error: string | null;
  total: number;
  distance_m: number | null;
  next_free_at: number | null;
  promo_discount: number;
  promos: { id: string; name: string; amount: number }[];
  free_delivery: boolean;
  /** ส่วนลดจากโค้ดของแอป (รหัสชวนเพื่อน/โค้ดรางวัล) · 0 = โค้ดร้านหรือไม่มีโค้ด */
  platform_discount?: number;
};
/** โค้ดในกระเป๋า (GET /account/codes) */
type MyCode = {
  id: string;
  code: string;
  source: "invite" | "platform" | "shop";
  shop_id: string | null;
  description: string;
  state: "available" | "used" | "expired";
};

/** บรรทัดสรุปข้อมูลการกิน (เหมือนตัวอย่างในหน้าข้อมูลการกิน) · ไม่มีอะไรตั้งไว้ = "" */
function dietSummary(d: Diet): string {
  const parts: string[] = [];
  if (d.allergies.length) parts.push(t("แพ้{0}", { 0: d.allergies.map((a) => t(a)).join(", ") }));
  if (d.spice) parts.push(t(SPICE_TEXT[d.spice]));
  if (d.diets.length) parts.push(d.diets.map((x) => t(x)).join(", "));
  if (d.note?.trim()) parts.push(d.note.trim());
  return parts.join(" · ");
}

/** สถานะและงานทั้งหมดของหน้ายืนยัน (คิดราคา โค้ด ที่อยู่ เวลารับ สั่ง) · หน้าตามือถืออยู่ phone/PhoneCart.tsx จอกว้างอยู่ด้านล่าง */
function useCheckout(shopId: string) {
  const { me, reload } = useSession();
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
  const press = usePress();
  const busy = press.state !== "idle";
  const [when, setWhen] = useState<"asap" | "slot">("asap");
  const [slots, setSlots] = useState<Slot[] | null>(null);
  const [slotAt, setSlotAt] = useState<number | null>(null);
  const [payMethod, setPayMethod] = useState<PayMethod>("promptpay");
  const [codeInput, setCodeInput] = useState("");
  const [code, setCode] = useState<string | null>(null);
  const [shopCodes, setShopCodes] = useState<PublicCode[] | null>(null);
  const [showCodes, setShowCodes] = useState(false);
  const [askLogin, setAskLogin] = useState(false);
  // ข้อมูลการกินที่ตั้งไว้ในบัญชี: ส่งให้ร้านเฉพาะเมื่อลูกค้าเปิดเองในออเดอร์นี้ (ค่าเริ่มต้นปิด)
  const [dietText, setDietText] = useState("");
  const [sendDiet, setSendDiet] = useState(false);
  const [myCodes, setMyCodes] = useState<MyCode[] | null>(null);
  const userId = me?.user && !me.user.is_demo ? me.user.id : null;
  useEffect(() => {
    if (!userId) return;
    api<{ diet: Diet }>("/account/diet")
      .then((r) => setDietText(dietSummary(r.diet)))
      .catch(() => {});
  }, [userId]);
  // ที่อยู่ที่บันทึกไว้ (/account/addresses) · ร้านส่ง: เลือกที่อยู่ค่าเริ่มต้นให้ก่อน เปลี่ยนเป็นที่อื่นหรือปักหมุดเองได้
  const [addresses, setAddresses] = useState<SavedAddr[]>([]);
  const [addrId, setAddrId] = useState<string | null>(null);
  const addrPicked = useRef(false);
  useEffect(() => {
    if (!userId) return setAddresses([]);
    api<{ addresses: SavedAddr[] }>("/account/addresses")
      .then((r) => setAddresses(r.addresses))
      .catch(() => {});
  }, [userId]);
  const chooseAddr = useCallback((a: SavedAddr | null) => {
    addrPicked.current = true;
    setAddrId(a?.id ?? null);
    if (!a) return;
    setPin({ lat: a.lat, lng: a.lng });
    setNote([a.label, a.note ?? ""].filter(Boolean).join(" · "));
  }, []);
  useEffect(() => {
    if (method !== "delivery" || addrPicked.current || pin || !addresses.length) return;
    chooseAddr(addresses.find((a) => a.is_default) ?? addresses[0]);
  }, [method, addresses, pin, chooseAddr]);
  const savedAddr = addresses.find((a) => a.id === addrId) ?? null;

  // ให้ร้านส่ง: ใช้ "ที่ส่งประจำ" ในบัญชีเป็นค่าเริ่มต้น (แก้ได้)
  const homeNote = me?.user?.home_note ?? "";
  useEffect(() => {
    if (method === "delivery" && homeNote) setNote((n) => n || homeNote);
  }, [method, homeNote]);

  useEffect(() => {
    api<ShopDetail>(`/shops/${shopId}`)
      .then((d) => {
        setData(d);
        const m = d.shop.methods;
        // นั่งโต๊ะอยู่แล้ว (สั่งเพิ่มรอบถัดไป) → เลือกกินที่ร้านและเลขโต๊ะเดิมให้
        const seated = m.dinein ? getTable(shopId) : null;
        if (seated) setTable(seated.label);
        setMethod(seated ? "dinein" : m.pickup ? "pickup" : m.delivery ? "delivery" : m.dinein ? "dinein" : null);
      })
      .catch((e) => setError(e.message));
  }, [shopId]);

  const lines = useMemo(() => cartLines(data, cart), [data, cart]);
  const items = lines.map((l) => ({ id: l.id, qty: l.qty, choices: l.choices, note: l.note || undefined }));
  const setQty = (key: string, q: number) => setCart({ ...cart, [key]: Math.max(0, Math.min(50, q)) });
  const itemsKey = JSON.stringify(items);
  const rows = useRows(lines, (l) => l.key);

  useEffect(() => {
    if (!method || !items.length) return;
    if (method === "delivery" && !pin) {
      setQuote(null);
      setQuoteError(null);
      return;
    }
    let alive = true;
    api<Quote>("/quote", { method: "POST", json: { shopId, items, method, payMethod, discountCode: code ?? undefined, ...(pin ?? {}) } })
      .then((q) => alive && (setQuote(q), setQuoteError(null)))
      .catch((e) => alive && (setQuote(null), setQuoteError(e.message)));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [method, pin, itemsKey, shopId, payMethod, code]);

  // จ่ายตรงกับร้านใช้ได้เฉพาะวิธีรับที่ร้านเปิดไว้ (ไม่มีร้านส่ง) — เปลี่ยนวิธีรับแล้วใช้ไม่ได้ กลับเป็นพร้อมเพย์
  const payshopOk = !!method && method !== "delivery" && !!data?.shop.payshop?.[method];
  useEffect(() => {
    if (!payshopOk && payMethod === "payshop") setPayMethod("promptpay");
  }, [payshopOk, payMethod]);

  useEffect(() => {
    if (!showCodes || shopCodes) return;
    api<{ codes: PublicCode[] }>(`/shops/${shopId}/codes`)
      .then((r) => setShopCodes(r.codes))
      .catch(() => setShopCodes([]));
  }, [showCodes, shopCodes, shopId]);
  // โค้ดของฉัน (รหัสชวนเพื่อน โค้ดรางวัล โค้ดร้านที่เก็บไว้) · ใช้ได้ = ยังไม่ใช้ ไม่หมดอายุ และเป็นโค้ดของแอปหรือของร้านนี้
  useEffect(() => {
    if (!showCodes || myCodes || !userId) return;
    api<{ codes: MyCode[] }>("/account/codes")
      .then((r) => setMyCodes(r.codes.filter((c) => c.state === "available" && (c.source !== "shop" || c.shop_id === shopId))))
      .catch(() => setMyCodes([]));
  }, [showCodes, myCodes, userId, shopId]);

  function applyCode(raw: string) {
    const v = raw.trim().toUpperCase();
    if (!v) return;
    setCodeInput(v);
    setCode(v);
    setShowCodes(false);
  }
  function removeCode() {
    setCode(null);
    setCodeInput("");
  }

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
    if (!me?.user) return setAskLogin(true);
    if (busy) return;
    setError(null);
    try {
      const order = () =>
        api<{ id: string }>("/orders", {
          method: "POST",
          json: {
            shopId,
            items,
            method,
            phone,
            note,
            tableLabel: table,
            tableSession: method === "dinein" ? seatTable(shopId, normalizeTableLabel(table) ?? "").sid : undefined,
            payMethod,
            ...(code ? { discountCode: code } : {}),
            ...(sendDiet && dietText ? { sendDiet: true } : {}),
            ...(method === "delivery" ? pin : {}),
            ...(slotsOn && when === "slot" && slotAt ? { pickupAt: slotAt } : {}),
            ...(cameFromAd(shopId) ? { fromAd: true } : {}),
          },
        });
      const r = await press.run(order);
      if (!r) return;
      if (cameFromAd(shopId)) clearFromAd();
      setCart({});
      navigate(`/o/${r.id}`, true);
    } catch (e: any) {
      // ยังไม่ได้ยอมรับข้อกำหนด/กรอกชื่อเล่น → โหลดบัญชีใหม่ แล้วหน้านั้นจะขึ้นให้ทำ (ตะกร้ายังอยู่)
      if (e.data?.needs) await reload();
      else {
        setError(e.message);
        customerSound("error");
      }
    }
  }

  // อนิเมชันโค้ด: โค้ดผิดให้ช่องสั่น · ยอดรวมเปลี่ยนตัวเลขแบบนุ่ม (SoftPrice)
  const codeFormRef = useRef<HTMLFormElement>(null);
  const codeErrKey = code && quote?.discount_error ? `${code}:${quote.discount_error}` : null;
  useEffect(() => {
    if (codeErrKey) replay(codeFormRef.current, "an-shake");
  }, [codeErrKey]);

  const shop = data?.shop;
  const options: { id: Method; label: string; sub: string; on: boolean }[] = shop
    ? [
        {
          id: "pickup",
          label: t("รับที่ร้าน"),
          // รวมคิวที่รออยู่ ให้ตรงกับที่หน้าร้านบอก
          sub: shop.queue_count
            ? t("พร้อมใน ~{0} นาที · รวมคิวก่อนหน้า {1} คิว", { 0: waitMinutes(shop.queue_count, shop.prep_minutes, shop.queue_minutes), 1: shop.queue_count })
            : t("พร้อมใน ~{0} นาที", { 0: shop.prep_minutes }),
          on: shop.methods.pickup,
        },
        { id: "delivery", label: t("ร้านส่ง"), sub: deliveryText(shop.delivery) || t("ร้านส่งถึงจุดที่ปักหมุด"), on: shop.methods.delivery },
        { id: "dinein", label: t("กินที่ร้าน"), sub: t("บอกเลขโต๊ะ หรือเวลาที่จะไปถึง"), on: shop.methods.dinein },
      ]
    : [];
  const canOrder =
    !!quote &&
    !!method &&
    lines.length > 0 &&
    (method !== "delivery" || (!!pin && phone.replace(/\D/g, "").length >= 9)) &&
    (!slotsOn || when === "asap" || slotAt != null) &&
    !quote.discount_error;
  const codeOk = !!code && !!quote && !quote.discount_error && quote.discount_code === code;
  return {
    shopId,
    me,
    data,
    shop,
    error,
    lines,
    rows,
    setQty,
    method,
    setMethod,
    options,
    pin,
    setPin,
    setPinStable,
    note,
    setNote,
    phone,
    setPhone,
    table,
    setTable,
    addresses,
    addrId,
    chooseAddr,
    savedAddr,
    quote,
    quoteError,
    slotsOn,
    when,
    setWhen,
    slots,
    slotAt,
    setSlotAt,
    payMethod,
    setPayMethod,
    payshopOk,
    codeInput,
    setCodeInput,
    code,
    setCode,
    codeOk,
    codeErrKey,
    codeFormRef,
    shopCodes,
    myCodes,
    showCodes,
    setShowCodes,
    applyCode,
    removeCode,
    dietText,
    sendDiet,
    setSendDiet,
    userId,
    canOrder,
    press,
    busy,
    placeOrder,
    askLogin,
    setAskLogin,
  };
}
export type Checkout = ReturnType<typeof useCheckout>;

export default function CheckoutPage({ shopId }: { shopId: string }) {
  const wide = useWide();
  const f = useCheckout(shopId);
  if (!f.data && !f.error) return <Loading />;
  return wide ? <WideCheckout f={f} /> : <PhoneCart f={f} />;
}

function WideCheckout({ f }: { f: Checkout }) {
  const {
    shopId,
    me,
    shop,
    error,
    lines,
    rows,
    setQty,
    method,
    setMethod,
    options,
    pin,
    setPinStable,
    note,
    setNote,
    phone,
    setPhone,
    table,
    setTable,
    addresses,
    addrId,
    chooseAddr,
    savedAddr,
    quote,
    quoteError,
    slotsOn,
    when,
    setWhen,
    slots,
    slotAt,
    setSlotAt,
    payMethod,
    setPayMethod,
    payshopOk,
    codeInput,
    setCodeInput,
    code,
    setCode,
    codeOk,
    codeErrKey,
    codeFormRef,
    shopCodes,
    myCodes,
    showCodes,
    setShowCodes,
    applyCode,
    removeCode,
    dietText,
    sendDiet,
    setSendDiet,
    userId,
    canOrder,
    press,
    busy,
    placeOrder,
    askLogin,
    setAskLogin,
  } = f;

  const alerts = (
    <>
      <ErrorBox message={error} />
      {me?.verify && lines.length > 0 && (
        <section className="stack" style={{ gap: 10 }} aria-label={t("ร้านจะยืนยันออเดอร์ของคุณก่อนทำ")}>
          <div className="flag-card">
            <div className="row" style={{ gap: 8 }}>
              <Icon name="flag" />
              <strong>{t("ร้านจะยืนยันออเดอร์ของคุณก่อนทำ")}</strong>
            </div>
            <span>{t("มีร้านแจ้งว่าไม่ได้รับเงินจากออเดอร์ก่อนหน้า ทีมงานกำลังตรวจสอบ ระหว่างนี้สั่งได้ตามปกติ แต่ร้านจะเช็กสลิปเองก่อนเริ่มทำ")}</span>
          </div>
          <h2>{t("สั่งปกติครบ {0} ครั้ง ธงจะหายเอง", { 0: me.verify.need })}</h2>
          <div
            className="flag-progress"
            role="progressbar"
            aria-valuenow={me.verify.clean}
            aria-valuemin={0}
            aria-valuemax={me.verify.need}
            aria-label={t("ออเดอร์ปกติ {0} จาก {1}", { 0: me.verify.clean, 1: me.verify.need })}
            style={{ gridTemplateColumns: `repeat(${Math.max(1, me.verify.need)}, minmax(0, 1fr))` }}
          >
            {Array.from({ length: me.verify.need }, (_, i) => (
              <span key={i} className={i < me.verify!.clean ? "on" : ""} />
            ))}
          </div>
          <span className="small muted">{t("ปกติแล้ว {1} จาก {0} ออเดอร์", { 0: me.verify.need, 1: me.verify.clean })}</span>
        </section>
      )}
    </>
  );
  const cartPart = (
    <>
      {rows.length === 0 ? (
        <div className="empty">{t("ตะกร้าว่าง")}</div>
      ) : (
        <div className="card" style={{ padding: "4px 14px" }}>
          {rows.map(({ item: l, key, leaving }) => (
            <FoldRow key={key} leaving={leaving}>
              <div className="list-row">
                <div className="stack spacer" style={{ gap: 2, minWidth: 0 }}>
                  <span>{l.name}</span>
                  {(l.optText || l.note) && (
                    <span className="opt-line">{[l.optText, l.note && t("หมายเหตุ: {0}", { 0: l.note })].filter(Boolean).join(" · ")}</span>
                  )}
                  <span className="small">
                    <SoftPrice value={l.price * l.qty} />
                  </span>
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
            </FoldRow>
          ))}
        </div>
      )}
    </>
  );
  const howPart = (
    <>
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
          {addresses.length > 0 && (
            <div className="addr-chips" role="group" aria-label={t("ที่อยู่ที่บันทึกไว้")}>
              {addresses.map((a) => (
                <button key={a.id} type="button" className="addr-chip" aria-pressed={addrId === a.id} onClick={() => chooseAddr(a)}>
                  {a.label}
                </button>
              ))}
              <button type="button" className="addr-chip" aria-pressed={addrId === null} onClick={() => chooseAddr(null)}>
                {t("ปักหมุดเอง")}
              </button>
            </div>
          )}
          {savedAddr ? (
            <MapView key={savedAddr.id} point={{ lat: savedAddr.lat, lng: savedAddr.lng }} height={200} label={t("แผนที่จุดส่ง {0}", { 0: savedAddr.label })} />
          ) : (
            <MapPicker value={pin} onChange={setPinStable} />
          )}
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
          <input
            className="input"
            value={table}
            maxLength={TABLE_LABEL_MAX}
            onChange={(e) => setTable(e.target.value)}
            placeholder={t("เช่น โต๊ะ 4 หรือ 12:30")}
          />
        </label>
      )}
      {slotsOn && (
        <div className="stack">
          <h2>{t("รับเมื่อไหร่")}</h2>
          <div className="seg-tabs slide" role="tablist" aria-label={t("รับเมื่อไหร่")}>
            <SlideMark on={when} />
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
      {shop?.payshop && (
        <div className="stack" role="radiogroup" aria-label={t("วิธีจ่ายเงิน")}>
          <h2>{t("จ่ายเงินยังไง")}</h2>
          <button
            role="radio"
            aria-checked={payMethod === "promptpay"}
            className={`option${payMethod === "promptpay" ? " on" : ""}`}
            onClick={() => setPayMethod("promptpay")}
          >
            <span className="dot" />
            <span className="stack" style={{ gap: 0 }}>
              <span style={{ fontWeight: 500 }}>{t("โอนพร้อมเพย์ + แนบสลิป")}</span>
              <span className="small muted">{t("โอนเข้าบัญชีร้านโดยตรง")}</span>
            </span>
          </button>
          <button
            role="radio"
            aria-checked={payMethod === "payshop"}
            className={`option${payMethod === "payshop" ? " on" : ""}`}
            disabled={!payshopOk}
            onClick={() => setPayMethod("payshop")}
          >
            <span className="dot" />
            <span className="stack" style={{ gap: 0 }}>
              <span style={{ fontWeight: 500 }}>{t("จ่ายตรงกับร้าน (เป๋าตัง/สิทธิรัฐ)")}</span>
              <span className="small muted">{payshopOk ? t("สแกน QR ถุงเงินของร้าน ใช้สิทธิ 60/40 ได้") : t("ใช้ได้เฉพาะรับที่ร้านและกินที่ร้าน")}</span>
            </span>
          </button>
        </div>
      )}
      {lines.length > 0 && dietText && (
        <label className="acd-diet-toggle">
          <input type="checkbox" checked={sendDiet} onChange={(e) => setSendDiet(e.target.checked)} />
          <span className="acd-check" aria-hidden="true">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
              <path d="m5 12.5 4.5 4.5L19 7.5" />
            </svg>
          </span>
          <span className="stack" style={{ gap: 0, minWidth: 0 }}>
            <span className="acd-preview-title">{t("ส่งข้อมูลการกินให้ร้าน")}</span>
            <span className="acd-hint">{dietText}</span>
          </span>
        </label>
      )}
    </>
  );
  const codePart = (
    <>
      {lines.length > 0 && (
        <div className="stack" style={{ gap: 8 }}>
          <h2>{t("โค้ดส่วนลด")}</h2>
          <form
            ref={codeFormRef}
            className="row"
            style={{ gap: 8 }}
            onSubmit={(e) => {
              e.preventDefault();
              applyCode(codeInput);
            }}
          >
            <label className="spacer" style={{ minWidth: 0 }}>
              <span className="sr-only">{t("โค้ดส่วนลด")}</span>
              <input
                className="input code-input"
                value={codeInput}
                onChange={(e) => {
                  setCodeInput(e.target.value.toUpperCase());
                  if (code) setCode(null);
                }}
                placeholder={t("ใส่โค้ดจากร้าน เช่น KMUTNB10")}
                autoCapitalize="characters"
                autoComplete="off"
                maxLength={16}
                aria-invalid={!!quote?.discount_error}
                aria-describedby="code-msg"
              />
            </label>
            <button className="btn" type="submit" disabled={!codeInput.trim() || codeOk}>
              {t("ใช้")}
            </button>
          </form>
          <div id="code-msg" aria-live="polite">
            {codeOk ? (
              <div className="code-msg ok an-pop" role="status">
                <span className="spacer">{t("✓ ใช้โค้ด {0} แล้ว ลด {1}", { 0: code ?? "", 1: baht(quote!.discount) })}</span>
                <button type="button" className="code-remove" onClick={removeCode}>
                  {t("เอาออก")}
                </button>
              </div>
            ) : code && quote?.discount_error ? (
              <div key={codeErrKey} className={`code-msg ${/ครบ|ขั้นต่ำ/.test(quote.discount_error) ? "warn" : "bad"} an-up`}>
                {t(quote.discount_error)}
              </div>
            ) : null}
          </div>
          <span className="muted" style={{ fontSize: 12, lineHeight: 1.55 }}>
            {t("ใช้ได้ 1 โค้ดต่อออเดอร์ ลดหลังคิดโปรอื่นแล้ว")} ·{" "}
            <button type="button" className="link-btn" aria-expanded={showCodes} onClick={() => setShowCodes(!showCodes)}>
              {t("ดูโค้ดของร้านนี้")}
            </button>
          </span>
          {showCodes && userId && myCodes && myCodes.length > 0 && (
            <div className="stack" style={{ gap: 6 }}>
              <span className="small muted">{t("โค้ดของฉัน")}</span>
              {myCodes
                .filter((c) => !shopCodes?.some((s) => s.code === c.code))
                .map((c) => (
                  <div key={c.id} className="row between card" style={{ padding: "8px 12px" }}>
                    <span className="stack" style={{ gap: 0 }}>
                      <strong>{c.code}</strong>
                      <span className="small muted">{t(c.description)}</span>
                    </span>
                    <button className="btn" onClick={() => applyCode(c.code)}>
                      {t("ใช้")}
                    </button>
                  </div>
                ))}
            </div>
          )}
          {showCodes &&
            (!shopCodes ? (
              <Loading />
            ) : shopCodes.length === 0 ? (
              <div className="small muted">{t("ร้านนี้ยังไม่มีโค้ดที่แจกอยู่")}</div>
            ) : (
              <div className="stack" style={{ gap: 6 }}>
                {shopCodes.map((c) => (
                  <div key={c.code} className="row between card" style={{ padding: "8px 12px" }}>
                    <span className="stack" style={{ gap: 0 }}>
                      <strong>{c.code}</strong>
                      <span className="small muted">
                        {t(c.description)}
                        {c.audience === "new" ? ` · ${t("ลูกค้าใหม่ของร้าน")}` : ""}
                      </span>
                    </span>
                    <button className="btn" onClick={() => applyCode(c.code)}>
                      {t("ใช้")}
                    </button>
                  </div>
                ))}
              </div>
            ))}
        </div>
      )}
    </>
  );
  const payBar = (
    <div className="bottom-bar">
      {quoteError && <div className="error">{quoteError}</div>}
      {quote?.next_free_at && (
        <div className="notice">
          {t("ซื้ออีก")} {baht(quote.next_free_at - quote.subtotal)} {t("ส่งฟรี")}
        </div>
      )}
      <div className="row between small muted">
        <span>{t("ค่าอาหาร")}</span>
        <SoftPrice value={quote?.subtotal ?? lines.reduce((s, l) => s + l.price * l.qty, 0)} />
      </div>
      {method === "delivery" && (
        <div className="row between small muted">
          <span>{quote?.distance_m != null ? t("ค่าส่ง ({0} กม.)", { 0: (quote.distance_m / 1000).toFixed(1) }) : t("ค่าส่ง")}</span>
          <span>{quote ? (quote.free_delivery ? t("ส่งฟรี") : baht(quote.delivery_fee)) : t("ปักหมุดก่อน")}</span>
        </div>
      )}
      {quote?.promos
        ?.filter((p) => p.amount > 0)
        .map((p) => (
          <div key={p.id} className="row between small" style={{ color: "var(--ok)" }}>
            <span>{t("โปร {0}", { 0: p.name })}</span>
            <span>−{baht(p.amount)}</span>
          </div>
        ))}
      {!!quote?.discount && (
        <div key={quote.discount_code ?? ""} className="row between small an-down" style={{ color: "var(--ok)" }}>
          <span>
            {quote.platform_discount
              ? `${t("ส่วนลดจากแอป")}${quote.discount_code ? ` · ${quote.discount_code}` : ""}`
              : t("ส่วนลดโค้ด {0}", { 0: quote.discount_code ?? "" })}
          </span>
          <span>−{baht(quote.discount)}</span>
        </div>
      )}
      <div className="row between" style={{ fontSize: 17, fontWeight: 600 }}>
        <span>{t("รวม")}</span>
        <span>{quote ? <SoftPrice value={quote.total} /> : "–"}</span>
      </div>
      <button className="btn primary block" disabled={!busy && (me?.user ? !canOrder : lines.length === 0)} aria-busy={busy} onClick={placeOrder}>
        <PressLabel state={press.state} busyText={t("กำลังสร้างออเดอร์…")}>
          {!me?.user ? t("เข้าสู่ระบบเพื่อสั่ง") : payMethod === "payshop" ? t("ไปจ่ายในเป๋าตัง") : t("ไปจ่ายเงิน")}
        </PressLabel>
      </button>
      {askLogin && <LoginSheet count={lines.length} next={location.pathname} onClose={() => setAskLogin(false)} />}
    </div>
  );

  // จอกว้าง: ซ้ายเลือกวิธีรับและจ่าย ขวารายการ โค้ด ยอดรวม และปุ่มจ่าย (แบบเดียวกับแอป iPad / แท็บเล็ต)
  if (rows.length > 0)
    return (
      <div className="phone checkout-page">
        <BackBar href={`/s/${shopId}`} title={t("ตะกร้า · {0}", { 0: shop?.name ?? "" })} />
        <div className="co-wide">
          <div className="phone-body">
            {alerts}
            {howPart}
          </div>
          <div className="co-side">
            <div className="phone-body">
              {cartPart}
              {codePart}
            </div>
            {payBar}
          </div>
        </div>
      </div>
    );
  return (
    <div className="phone checkout-page">
      <BackBar href={`/s/${shopId}`} title={t("ตะกร้า · {0}", { 0: shop?.name ?? "" })} />
      <div className="phone-body">
        {alerts}
        {cartPart}
        {howPart}
        {codePart}
      </div>
      {payBar}
    </div>
  );
}
