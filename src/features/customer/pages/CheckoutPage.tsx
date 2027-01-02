import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api, baht, isOffline } from "@/lib/api.ts";
import { useWide } from "@/lib/use-wide.ts";
import { pickCode, pickedCode, useCart } from "@/lib/cart.ts";
import { MapPicker, MapView } from "@/components/MapPicker.tsx";
import { cartLines } from "@/features/customer/promo-view.tsx";
import { navigate } from "@/app/router.tsx";
import { useSession } from "@/app/session.tsx";
import { getTable, seatTable } from "@/lib/table.ts";
import { TABLE_LABEL_MAX, normalizeTableLabel } from "@shared/table.ts";
import { Loading } from "@/components/ui.tsx";
import type { PublicCode, ShopDetail } from "./ShopPage.tsx";
import { t } from "@/lib/i18n.ts";
import { deliveryText } from "@/lib/delivery-text.ts";
import { queueText, slotText } from "@/lib/queue-text.ts";
import { replay } from "@/lib/motion.tsx";
import { SlideMark, usePress, useRows } from "@/lib/transitions.tsx";
import { cameFromAd, clearFromAd } from "@/lib/ad-source.ts";
import { SPICE_TEXT, type Diet } from "@shared/diet.ts";
import { customerSound } from "@/lib/sound.ts";
import { haversineKm } from "@shared/geo.ts";
import { joinNote, splitNote, tidyNote, savedNote } from "@shared/drop-note.ts";
import { NearChips, type NearPlace } from "@/features/customer/components/NearChips.tsx";
import PhoneCart from "@/features/customer/phone/PhoneCart.tsx";
import WideCart from "@/features/customer/wide/WideCart.tsx";

type Method = "pickup" | "delivery" | "dinein";
/** ที่อยู่ที่บันทึกไว้ในบัญชี (GET /account/addresses) */
type SavedAddr = { id: string; label: string; place: string | null; note: string | null; lat: number; lng: number; is_default: boolean };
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

/** สถานะและงานทั้งหมดของหน้ายืนยัน (คิดราคา โค้ด ที่อยู่ เวลารับ สั่ง) · หน้าตามือถืออยู่ phone/PhoneCart.tsx จอกว้างอยู่ wide/WideCart.tsx */
function useCheckout(shopId: string) {
  const { me, reload } = useSession();
  const [data, setData] = useState<ShopDetail | null>(null);
  const [cart, setCart] = useCart(shopId);
  const [method, setMethod] = useState<Method | null>(null);
  const [pin, setPin] = useState<{ lat: number; lng: number } | null>(null);
  const [note, setNote] = useState("");
  const [phone, setPhone] = useState("");
  /** เบอร์ที่จำไว้ในบัญชี · แก้เบอร์ในช่องแล้ว ช่องติ๊ก "จำเบอร์นี้" ขึ้นอีกครั้ง */
  const [savedPhone, setSavedPhone] = useState<string | null>(null);
  const [keepPhone, setKeepPhone] = useState(false);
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
  // โค้ดที่กด "ใช้" มาจากหน้าร้าน · เอาออกหรือเปลี่ยนที่นี่ หน้าร้านเปลี่ยนตาม
  const [code, setCode] = useState<string | null>(() => pickedCode(shopId));
  const [codeInput, setCodeInput] = useState(code ?? "");
  useEffect(() => pickCode(shopId, code), [shopId, code]);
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
  useEffect(() => {
    if (!userId) return;
    api<{ phone: string | null }>("/account/phone")
      .then((r) => {
        setSavedPhone(r.phone);
        if (r.phone) setPhone((p) => p || r.phone!);
      })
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
    setNote(savedNote(a));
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
    let timer = 0;
    // เน็ตสะดุด: ลองใหม่เองจนกว่าจะได้ ปุ่มไปจ่ายเงินจะไม่ค้างเทา
    const ask = (wait: number) =>
      api<Quote>("/quote", { method: "POST", json: { shopId, items, method, payMethod, discountCode: code ?? undefined, ...(pin ?? {}) } })
        .then((q) => alive && (setQuote(q), setQuoteError(null)))
        .catch((e) => {
          if (!alive) return;
          setQuote(null);
          setQuoteError(e.message);
          if (isOffline(e)) timer = window.setTimeout(() => ask(Math.min(wait * 2, 15000)), wait);
        });
    ask(2000);
    return () => {
      alive = false;
      clearTimeout(timer);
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

  // ชื่อจุดส่งกับรายละเอียด (ชั้น ห้อง) เก็บในข้อความเดียว แต่แยกช่องพิมพ์
  const { place, more } = splitNote(note);
  /** ชื่อตอนนี้มาจากไหน · at = จุดของชื่อที่เลือกจากช่องค้นหา */
  const placeBy = useRef<{ by: "typed" | "search" | "near"; at?: { lat: number; lng: number } } | null>(null);
  const setPlace = useCallback((name: string) => {
    placeBy.current = name ? { by: "typed" } : null;
    setNote((n) => joinNote(name, splitNote(n).more));
  }, []);
  const setMore = useCallback((v: string) => setNote((n) => joinNote(splitNote(n).place, v)), []);
  /** เลือกจากช่องค้นหา (at) หรือใช้ชื่อที่พิมพ์ค้นแล้วไม่เจอ (ไม่มี at) */
  const setPlaceName = useCallback((name: string, at?: { lat: number; lng: number }) => {
    placeBy.current = at ? { by: "search", at } : { by: "typed" };
    setNote((n) => joinNote(name, splitNote(n).more));
  }, []);
  // ลากหมุดไปตรงไหน → ชื่อตรงนั้น · ไม่ทับชื่อที่ลูกค้าพิมพ์เอง
  const [nearby, setNearby] = useState<NearPlace[]>([]);
  const placeNow = useRef(place);
  placeNow.current = place;
  useEffect(() => {
    if (method !== "delivery" || !pin || addrId) return setNearby([]);
    const stop = new AbortController();
    const timer = setTimeout(() => {
      api<{ auto: string | null; list: NearPlace[] }>("/places/near", { method: "POST", json: pin, signal: stop.signal })
        .then((r) => {
          if (stop.signal.aborted) return;
          setNearby(r.list);
          const now = placeBy.current;
          const far = now?.by === "search" && now.at && haversineKm(now.at.lat, now.at.lng, pin.lat, pin.lng) > 0.1;
          if (placeNow.current.trim() && now?.by !== "near" && !far) return;
          placeBy.current = r.auto ? { by: "near" } : null;
          setNote((n) => joinNote(r.auto ?? "", splitNote(n).more));
        })
        .catch(() => {});
    }, 450);
    return () => {
      clearTimeout(timer);
      stop.abort();
    };
  }, [method, pin, addrId]);

  /** ถามว่าจะจำไหม: เบอร์มือถือครบ 10 หลัก และไม่ใช่เบอร์ที่จำไว้แล้ว */
  const canKeepPhone = !!userId && /^0[689]\d{8}$/.test(phone.replace(/\D/g, "")) && phone.replace(/\D/g, "") !== savedPhone;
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
            ...(method === "delivery" && keepPhone && canKeepPhone ? { savePhone: true } : {}),
            note: method === "delivery" ? tidyNote(note) : note,
            ...(method === "delivery" && !savedAddr && place.trim() ? { placeBy: placeBy.current?.by ?? "typed" } : {}),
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
      pickCode(shopId, null);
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
          sub: queueText(shop),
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
    setPlaceName,
    place,
    setPlace,
    more,
    setMore,
    nearby,
    note,
    setNote,
    phone,
    setPhone,
    canKeepPhone,
    keepPhone,
    setKeepPhone,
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
  return wide ? <WideCart f={f} /> : <PhoneCart f={f} />;
}

/** จำเบอร์ไว้ใช้ครั้งหน้า: ไม่ติ๊กไว้ก่อน ลูกค้าติ๊กเอง (เจ้าของสั่ง 2 ม.ค. 2570) */
export function KeepPhone({ f }: { f: Checkout }) {
  if (!f.canKeepPhone) return null;
  return (
    <label className="keep-phone">
      <input type="checkbox" checked={f.keepPhone} onChange={(e) => f.setKeepPhone(e.target.checked)} />
      <span>
        {t("จำเบอร์นี้ไว้ใช้ครั้งหน้า")}
        <small>{t("แก้หรือลบได้ในหน้าบัญชี")}</small>
      </span>
    </label>
  );
}

/** ส่วนของฟอร์มสั่งในแผ่นบนจอกว้าง (WideCart): how = วิธีรับ จุดส่ง เวลา วิธีจ่าย · code = โค้ดส่วนลด */
export function CheckoutForm({ f, only }: { f: Checkout; only: "how" | "code" }) {
  const {
    shop,
    lines,
    method,
    setMethod,
    options,
    pin,
    setPinStable,
    setPlaceName,
    place,
    setPlace,
    more,
    setMore,
    nearby,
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
  } = f;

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
            <MapPicker value={pin} onChange={setPinStable} onName={setPlaceName} />
          )}
          <label className="field">
            {t("ชื่อหอ ตึก หรือสถานที่")}
            <input className="input" placeholder={t("ไม่มีในรายชื่อ พิมพ์เองได้")} maxLength={80} value={place} onChange={(e) => setPlace(e.target.value)} />
          </label>
          <NearChips list={nearby} place={place} onPick={setPlaceName} />
          <label className="field">
            {t("ชั้น ห้อง หรือจุดสังเกต")}
            <input className="input" placeholder={t("เช่น ชั้น 1 ใส่เสื้อสีแดง")} maxLength={110} value={more} onChange={(e) => setMore(e.target.value)} />
          </label>
          <label className="field">
            {t("เบอร์โทร")}
            <input className="input" type="tel" inputMode="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
          </label>
          <KeepPhone f={f} />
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
  return only === "how" ? howPart : codePart;
}
