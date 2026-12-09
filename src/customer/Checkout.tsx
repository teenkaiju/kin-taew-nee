import { useEffect, useMemo, useState } from "react";
import { api, baht } from "../lib/api.ts";
import { describeChoices, getLocation, parseLineKey, useCart } from "../lib/cart.ts";
import { navigate } from "../lib/router.tsx";
import { useSession } from "../lib/session.tsx";
import { BackBar, ErrorBox, Loading, PinIcon } from "../lib/ui.tsx";
import type { ShopDetail } from "./ShopPage.tsx";

type Method = "pickup" | "delivery" | "dinein";
type Quote = { subtotal: number; delivery_fee: number; total: number; distance_m: number | null; next_free_at: number | null };

export default function Checkout({ shopId }: { shopId: string }) {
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

  async function pinHere() {
    setError(null);
    try {
      setPin(await getLocation());
    } catch (e: any) {
      setError(e.message);
    }
  }

  async function placeOrder() {
    if (!me?.user) return navigate(`/login?next=${encodeURIComponent(location.pathname)}`);
    setBusy(true);
    setError(null);
    try {
      const r = await api<{ id: string }>("/orders", {
        method: "POST",
        json: { shopId, items, method, phone, note, tableLabel: table, ...(method === "delivery" ? pin : {}) },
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
        { id: "pickup", label: "รับที่ร้าน", sub: `พร้อมใน ~${shop.prep_minutes} นาที`, on: shop.methods.pickup },
        { id: "delivery", label: "ร้านส่ง", sub: shop.delivery_summary || "ร้านส่งถึงจุดที่ปักหมุด", on: shop.methods.delivery },
        { id: "dinein", label: "กินที่ร้าน", sub: "บอกเลขโต๊ะ หรือเวลาที่จะไปถึง", on: shop.methods.dinein },
      ]
    : [];
  const canOrder =
    !!quote && !!method && lines.length > 0 && (method !== "delivery" || (!!pin && phone.replace(/\D/g, "").length >= 9));

  return (
    <div className="phone">
      <BackBar href={`/s/${shopId}`} title={`ตะกร้า · ${shop?.name ?? ""}`} />
      <div className="phone-body">
        <ErrorBox message={error} />
        {lines.length === 0 ? (
          <div className="empty">ตะกร้าว่าง</div>
        ) : (
          <div className="card" style={{ padding: "4px 14px" }}>
            {lines.map((l) => (
              <div key={l.key} className="list-row">
                <div className="stack spacer" style={{ gap: 2, minWidth: 0 }}>
                  <span>{l.name}</span>
                  {(l.optText || l.note) && (
                    <span className="opt-line">
                      {[l.optText, l.note && `หมายเหตุ: ${l.note}`].filter(Boolean).join(" · ")}
                    </span>
                  )}
                  <span className="small">{baht(l.price * l.qty)}</span>
                </div>
                <div className="stepper" style={{ height: 40 }}>
                  <button aria-label={`ลด ${l.name}`} style={{ height: 38, width: 38 }} onClick={() => setQty(l.key, l.qty - 1)}>
                    −
                  </button>
                  <span aria-live="polite">{l.qty}</span>
                  <button aria-label={`เพิ่ม ${l.name}`} style={{ height: 38, width: 38 }} onClick={() => setQty(l.key, l.qty + 1)}>
                    +
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
        <div className="stack" role="radiogroup" aria-label="วิธีรับอาหาร">
          <h2>รับอาหารยังไง</h2>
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
                <span className="small muted">{o.on ? o.sub : "ร้านนี้ไม่เปิดรับ"}</span>
              </span>
            </button>
          ))}
        </div>
        {method === "delivery" && (
          <div className="stack">
            <span className="small muted">จุดส่ง</span>
            <button className="btn" style={{ justifyContent: "flex-start" }} onClick={pinHere}>
              <PinIcon />
              <span className="spacer" style={{ textAlign: "left" }}>
                {pin ? "ปักหมุดตำแหน่งปัจจุบันแล้ว" : "ปักหมุดตำแหน่งปัจจุบัน"}
              </span>
              {quote?.distance_m != null && <span className="small muted">{(quote.distance_m / 1000).toFixed(1)} กม. จากร้าน</span>}
            </button>
            <label className="field">
              รายละเอียดจุดส่ง
              <input className="input" placeholder="เช่น หน้าตึก 81 ชั้น 1 ใส่เสื้อสีแดง" value={note} onChange={(e) => setNote(e.target.value)} />
            </label>
            <label className="field">
              เบอร์โทร
              <input className="input" type="tel" inputMode="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
            </label>
          </div>
        )}
        {method === "dinein" && (
          <label className="field">
            เลขโต๊ะ (ถ้ายังไม่ถึงร้าน ใส่เวลาที่จะไปถึง)
            <input className="input" value={table} onChange={(e) => setTable(e.target.value)} placeholder="เช่น โต๊ะ 4 หรือ 12:30" />
          </label>
        )}
        {method === "pickup" && (
          <label className="field">
            หมายเหตุถึงร้าน (ถ้ามี)
            <input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="เช่น ไม่ใส่ผัก" />
          </label>
        )}
      </div>
      <div className="bottom-bar">
        {quoteError && <div className="error">{quoteError}</div>}
        {quote?.next_free_at && <div className="notice">ซื้ออีก {baht(quote.next_free_at - quote.subtotal)} ส่งฟรี</div>}
        <div className="row between small muted">
          <span>ค่าอาหาร</span>
          <span>{baht(quote?.subtotal ?? lines.reduce((s, l) => s + l.price * l.qty, 0))}</span>
        </div>
        {method === "delivery" && (
          <div className="row between small muted">
            <span>ค่าส่ง</span>
            <span>{quote ? baht(quote.delivery_fee) : "ปักหมุดก่อน"}</span>
          </div>
        )}
        <div className="row between" style={{ fontSize: 17, fontWeight: 600 }}>
          <span>รวม</span>
          <span>{quote ? baht(quote.total) : "–"}</span>
        </div>
        <button className="btn primary block" disabled={!canOrder || busy} onClick={placeOrder}>
          {busy ? "กำลังสร้างออเดอร์…" : me?.user ? "ไปจ่ายเงิน" : "เข้าสู่ระบบเพื่อสั่ง"}
        </button>
      </div>
    </div>
  );
}
