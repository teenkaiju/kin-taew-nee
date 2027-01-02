/** ตะกร้าและจ่ายบนมือถือ (M-Cart, M-CartEmpty, M-Addr) · สถานะและการสั่งอยู่ใน useCheckout (CheckoutPage) · เหมือน iOS Views/PhoneCart.swift */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { baht, METHOD_TH } from "@/lib/api.ts";
import { Link, navigate } from "@/app/router.tsx";
import { ErrorBox, Loading } from "@/components/ui.tsx";
import { MapPicker } from "@/components/MapPicker.tsx";
import { NearChips } from "@/features/customer/components/NearChips.tsx";
import { tidyNote } from "@shared/drop-note.ts";
import { LoginSheet } from "@/features/auth/LoginSheet.tsx";
import type { Checkout } from "@/features/customer/pages/CheckoutPage.tsx";
import { KeepPhone } from "@/features/customer/pages/CheckoutPage.tsx";
import { queueText, slotText } from "@/lib/queue-text.ts";
import { FoldRow, Photo, PressLabel, SoftPrice } from "@/lib/transitions.tsx";
import { t } from "@/lib/i18n.ts";
import { thumbUrl } from "@/lib/thumb.ts";
import { TABLE_LABEL_MAX } from "@shared/table.ts";
import { PhBar, PhEmpty, PhIcon, PhRow, PhSheet, type PhIconName } from "./kit.tsx";

const digits = (s: string) => s.replace(/\D/g, "").length;
const distance = (m: number) => (m < 1000 ? t("{0} ม.", { 0: Math.round(m) }) : t("{0} กม.", { 0: (m / 1000).toFixed(1) }));

const WAY_ICON = { pickup: "bag", delivery: "bike", dinein: "dine" } as const;

export function QtyPill({ qty, name, onSet, min = 0, max = 50 }: { qty: number; name: string; onSet: (n: number) => void; min?: number; max?: number }) {
  return (
    <span className="ph-qty">
      <button type="button" aria-label={t("ลด {0}", { 0: name })} disabled={qty <= min} onClick={() => onSet(qty - 1)}>
        <PhIcon name="minus" size={17} width={2} />
      </button>
      <span aria-live="polite">{qty}</span>
      <button type="button" aria-label={t("เพิ่ม {0}", { 0: name })} disabled={qty >= max} onClick={() => onSet(qty + 1)}>
        <PhIcon name="plus" size={17} width={2} />
      </button>
    </span>
  );
}

/** แถวที่เป็นช่องพิมพ์ */
const Field = ({ icon, children }: { icon: PhIconName; children: ReactNode }) => (
  <label className="ph-row field">
    <PhIcon name={icon} />
    {children}
  </label>
);

export default function PhoneCart({ f }: { f: Checkout }) {
  const { shop, shopId, quote, method, lines } = f;
  const [address, setAddress] = useState(false);
  const [slots, setSlots] = useState(false);
  const back = () => (history.length > 1 ? history.back() : navigate(`/s/${shopId}`));
  const bar = <PhBar title={t("ตะกร้า")} sub={shop?.name} back={back} />;
  if (!f.rows.length)
    return (
      <div className="phone ph">
        {bar}
        <div className="phone-body">
          <ErrorBox message={f.error} />
          <PhEmpty title={t("ตะกร้าว่าง")} sub={t("เลือกเมนูก่อน แล้วกลับมาที่นี่")}>
            <Link href={`/s/${shopId}`} className="ph-btn ink s50">
              {shop ? t("ดูเมนู{0}", { 0: shop.name }) : t("ดูเมนู")}
            </Link>
          </PhEmpty>
        </div>
      </div>
    );
  const signedIn = !!f.me?.user;
  const phoneShort = digits(f.phone) < 9;
  const addressReady = method !== "delivery" || (!!f.pin && !phoneShort);
  const noTable = method === "dinein" && !f.table.trim();
  const open = f.options.filter((o) => o.on);
  const line = shop ? queueText(shop) : undefined;
  const fee = quote ? (quote.free_delivery || !quote.delivery_fee ? t("ค่าส่งฟรี") : t("ค่าส่ง {0}", { 0: baht(quote.delivery_fee) })) : null;
  const foodSum = lines.reduce((s, l) => s + l.price * l.qty, 0);
  const slotOn = f.slotsOn && f.when === "slot" && f.slotAt != null;
  const noteField = (
    <Field icon="chat">
      <input value={f.note} onChange={(e) => f.setNote(e.target.value)} placeholder={t("หมายเหตุถึงร้าน ไม่บังคับ")} aria-label={t("หมายเหตุถึงร้าน")} />
    </Field>
  );
  const label = !signedIn
    ? t("เข้าสู่ระบบเพื่อสั่ง")
    : !addressReady
      ? f.pin
        ? t("ใส่เบอร์โทร")
        : t("ใส่ที่อยู่")
      : noTable
        ? t("ใส่เลขโต๊ะ")
        : quote?.total === 0
          ? t("สั่งเลย")
          : f.payMethod === "payshop"
            ? t("ไปจ่ายในเป๋าตัง")
            : t("ไปจ่ายเงิน");
  return (
    <div className="phone ph">
      {bar}
      <div className="phone-body">
        {f.me?.verify && (
          <div className="ph-note warn" role="status">
            <strong>{t("ร้านจะยืนยันออเดอร์ของคุณก่อนทำ")}</strong>
            {t("สั่งปกติครบ {0} ครั้ง ธงจะหายเอง", { 0: f.me.verify.need })} ({t("ปกติแล้ว {1} จาก {0} ออเดอร์", { 0: f.me.verify.need, 1: f.me.verify.clean })})
          </div>
        )}
        <div className="ph-group">
          {f.rows.map(({ item: l, key, leaving }) => (
            <FoldRow key={key} leaving={leaving}>
              <div className="ph-line">
                <span className="pic" aria-hidden="true">
                  {l.image_url ? <Photo src={thumbUrl(l.image_url)!} /> : <PhIcon name="dine" size={22} />}
                </span>
                <span className="txt">
                  <strong>{l.name}</strong>
                  {l.optText && <small>{l.optText}</small>}
                  {l.note && <small className="ask">{l.note}</small>}
                  <b>
                    <SoftPrice value={l.price * l.qty} />
                  </b>
                </span>
                <QtyPill qty={l.qty} name={l.name} onSet={(n) => f.setQty(l.key, n)} />
              </div>
            </FoldRow>
          ))}
          <Link href={`/s/${shopId}`} className="ph-row more">
            <PhIcon name="plus" size={20} width={2.2} />
            <span className="txt">{t("เพิ่มอย่างอื่น")}</span>
          </Link>
        </div>

        <section className="ph-group ph-get" aria-label={t("รับอาหารแบบไหน")}>
          <h2>{t("รับอาหารแบบไหน")}</h2>
          <div className="pick" role="tablist" aria-label={t("วิธีรับอาหาร")}>
            {open.map((o) => (
              <button key={o.id} type="button" role="tab" aria-selected={method === o.id} onClick={() => f.setMethod(o.id)}>
                <PhIcon name={WAY_ICON[o.id]} size={22} />
                {METHOD_TH[o.id]}
              </button>
            ))}
          </div>
          {method === "delivery" ? (
            <PhRow
              icon="pin"
              label={f.pin ? tidyNote(f.note) || t("จุดที่ปักหมุดไว้") : t("ปักหมุดที่ส่ง")}
              sub={
                !f.pin
                  ? t("ร้านต้องรู้ว่าส่งตรงไหน")
                  : phoneShort
                    ? t("ยังไม่ได้ใส่เบอร์โทรให้ร้านติดต่อ")
                    : quote && [quote.distance_m != null && distance(quote.distance_m), fee].filter(Boolean).join(" ")
              }
              onClick={() => setAddress(true)}
            >
              <b className="go">{!f.pin ? t("เลือก") : phoneShort ? t("ใส่เบอร์") : t("เปลี่ยน")}</b>
            </PhRow>
          ) : method === "dinein" ? (
            <>
              <Field icon="table">
                <input
                  value={f.table}
                  maxLength={TABLE_LABEL_MAX}
                  onChange={(e) => f.setTable(e.target.value)}
                  placeholder={t("เลขโต๊ะ หรือเวลาที่จะไปถึง")}
                  aria-label={t("เลขโต๊ะ หรือเวลาที่จะไปถึง")}
                />
              </Field>
              {noteField}
            </>
          ) : (
            <>
              <PhRow
                icon="clock"
                label={slotOn ? t("นัดรับ {0}", { 0: slotText(f.slotAt!) }) : t("เร็วที่สุด")}
                sub={slotOn ? undefined : line}
                onClick={f.slotsOn ? () => setSlots(true) : undefined}
              >
                {f.slotsOn ? <b className="go">{t("เปลี่ยน")}</b> : <></>}
              </PhRow>
              {noteField}
            </>
          )}
        </section>

        {f.payshopOk && quote?.total !== 0 && (
          <div className="ph-group" role="radiogroup" aria-label={t("วิธีจ่ายเงิน")}>
            {(
              [
                ["promptpay", t("พร้อมเพย์เข้าร้าน"), t("สแกน QR แล้วแนบสลิป")],
                ["payshop", t("จ่ายตรงกับร้าน (เป๋าตัง)"), t("สแกน QR ถุงเงินในแอปเป๋าตัง ใช้สิทธิรัฐได้")],
              ] as const
            ).map(([id, title, sub]) => (
              <button key={id} type="button" role="radio" aria-checked={f.payMethod === id} className="ph-row" onClick={() => f.setPayMethod(id)}>
                <span className="txt">
                  <span>{title}</span>
                  <small>{sub}</small>
                </span>
                <span className="ph-radio" />
              </button>
            ))}
          </div>
        )}

        <Codes f={f} />

        {f.dietText && (
          <div className="ph-group">
            <PhRow label={t("ส่งข้อมูลการกินให้ร้าน")} sub={f.dietText}>
              <Toggle on={f.sendDiet} label={t("ส่งข้อมูลการกินให้ร้าน")} onChange={f.setSendDiet} />
            </PhRow>
          </div>
        )}

        <section className="ph-sums" aria-label={t("สรุปยอด")}>
          <div>
            <span>{t("อาหาร {n} จาน", { n: lines.reduce((s, l) => s + l.qty, 0) })}</span>
            <SoftPrice value={quote?.subtotal ?? foodSum} />
          </div>
          {quote?.promos
            ?.filter((p) => p.amount > 0)
            .map((p) => (
              <div key={p.id}>
                <span>{t("โปร {0}", { 0: p.name })}</span>
                <span>−{baht(p.amount)}</span>
              </div>
            ))}
          {method === "delivery" && (
            <div>
              <span>{t("ค่าส่ง")}</span>
              <span>{quote ? (quote.free_delivery || !quote.delivery_fee ? t("ส่งฟรี") : baht(quote.delivery_fee)) : t("ปักหมุดก่อน")}</span>
            </div>
          )}
          {!!quote?.discount && (
            <div>
              <span>{quote.platform_discount ? t("ส่วนลดจากแอป") : t("ส่วนลดโค้ด")}</span>
              <span>−{baht(quote.discount)}</span>
            </div>
          )}
          <div className="total">
            <strong>{t("รวม")}</strong>
            <strong>
              <SoftPrice value={quote?.total ?? foodSum} />
            </strong>
          </div>
        </section>
        {quote?.next_free_at && (
          <div className="ph-note ok">
            {t("ซื้ออีก")} {baht(quote.next_free_at - quote.subtotal)} {t("ส่งฟรี")}
          </div>
        )}
        <ErrorBox message={f.quoteError} />
        <ErrorBox message={f.error} />
      </div>
      <div className="ph-foot pay">
        <button
          type="button"
          className="ph-btn primary"
          disabled={!f.busy && signedIn && addressReady && (noTable || !f.canOrder)}
          aria-busy={f.busy}
          onClick={() => (signedIn && !addressReady ? setAddress(true) : f.placeOrder())}
        >
          <PressLabel state={f.press.state} busyText={t("กำลังสร้างออเดอร์…")}>
            <span>{label}</span>
            <SoftPrice value={quote?.total ?? foodSum} />
          </PressLabel>
        </button>
      </div>
      {f.askLogin && <LoginSheet count={lines.length} next={location.pathname} onClose={() => f.setAskLogin(false)} />}
      {address && <AddressPage f={f} onClose={() => setAddress(false)} />}
      {slots && (
        <PhSheet label={t("รับเมื่อไหร่")} onClose={() => setSlots(false)}>
          {(close) => <Slots f={f} line={line} close={close} />}
        </PhSheet>
      )}
    </div>
  );
}

export function Toggle({ on, label, onChange }: { on: boolean; label: string; onChange: (on: boolean) => void }) {
  return (
    <button type="button" role="switch" className="switch acct-switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)}>
      <span className="track" aria-hidden="true">
        <span className="thumb" />
      </span>
    </button>
  );
}

/* ---------- โค้ดส่วนลด ---------- */
function Codes({ f }: { f: Checkout }) {
  const { quote, code } = f;
  // โค้ดผิด = ช่องสั่น (useCheckout เล่นให้ผ่าน codeFormRef)
  const bad = code && quote?.discount_error ? t(quote.discount_error) : null;
  // โหลดโค้ดที่ใช้ได้มาแสดงเลย ไม่ต้องกดดูก่อน
  useEffect(() => f.setShowCodes(true), []);
  const mine = f.myCodes?.filter((c) => !f.shopCodes?.some((s) => s.code === c.code)) ?? [];
  const list = [...mine.map((c) => ({ code: c.code, sub: t(c.description) })), ...(f.shopCodes ?? []).map((c) => ({ code: c.code, sub: t(c.description) }))];
  if (f.codeOk)
    return (
      <div className="ph-group">
        <PhRow icon="ticket" label={code} sub={t("ลดแล้ว {0}", { 0: baht(quote!.discount) })}>
          <button type="button" className="ph-link quiet" onClick={f.removeCode}>
            {t("เอาออก")}
          </button>
        </PhRow>
      </div>
    );
  return (
    <div className="ph-group">
      <form
        ref={f.codeFormRef}
        className="ph-row field"
        onSubmit={(e) => {
          e.preventDefault();
          f.applyCode(f.codeInput);
        }}
      >
        <PhIcon name="ticket" />
        <span className="txt">
          <input
            value={f.codeInput}
            onChange={(e) => {
              f.setCodeInput(e.target.value.toUpperCase());
              if (code) f.setCode(null);
            }}
            placeholder={t("โค้ดส่วนลด")}
            aria-label={t("โค้ดส่วนลด")}
            autoCapitalize="characters"
            autoComplete="off"
            maxLength={16}
            aria-invalid={!!bad}
          />
          {bad && (
            <small className="bad" role="alert">
              {bad}
            </small>
          )}
        </span>
        {f.codeInput.trim() && !bad && (
          <button type="submit" className="ph-link">
            {t("ใช้")}
          </button>
        )}
      </form>
      {list.map((c) => (
        <PhRow key={c.code} label={c.code} sub={c.sub} onClick={() => f.applyCode(c.code)}>
          <b className="go">{t("ใช้")}</b>
        </PhRow>
      ))}
    </div>
  );
}

/* ---------- เวลารับ ---------- */
function Slots({ f, line, close }: { f: Checkout; line?: string; close: () => void }) {
  // เปิดแผ่น = โหลดช่วงที่ว่างใหม่ (when = "slot") · ปิดโดยไม่เลือก = กลับเป็นเร็วที่สุด
  useEffect(() => {
    f.setWhen("slot");
    return () => {
      if (picked.current === null) f.setWhen("asap");
    };
  }, []);
  const picked = useRef<number | null>(f.slotAt);
  const choose = (at: number | null) => {
    picked.current = at;
    f.setSlotAt(at);
    close();
  };
  return (
    <div className="ph-slots">
      <h2>{t("รับเมื่อไหร่")}</h2>
      <button type="button" className="ph-row" aria-pressed={f.slotAt == null} onClick={() => choose(null)}>
        <PhIcon name="clock" />
        <span className="txt">
          <span>{t("เร็วที่สุด")}</span>
          <small>{line}</small>
        </span>
        {f.slotAt == null && <PhIcon name="check" width={2.4} />}
      </button>
      <h3>{t("หรือนัดเวลา")}</h3>
      {!f.slots ? (
        <Loading />
      ) : f.slots.length === 0 ? (
        <span className="ph-sub">{t("วันนี้ไม่มีช่วงนัดรับที่ว่างแล้ว")}</span>
      ) : (
        <div className="ph-chips" role="radiogroup" aria-label={t("เลือกช่วงเวลานัดรับ")}>
          {f.slots.map((s) => (
            <button key={s.at} type="button" role="radio" aria-checked={f.slotAt === s.at} disabled={s.left <= 0} onClick={() => choose(s.at)}>
              {slotText(s.at)}
              {s.left <= 0 && ` ${t("เต็ม")}`}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/* ---------- ที่อยู่: แผนที่เต็มจอ หมุดอยู่กลาง ---------- */
function AddressPage({ f, onClose }: { f: Checkout; onClose: () => void }) {
  // ย้อนกลับ = คืนค่าเดิม · "ใช้ที่อยู่นี้" = เก็บ
  const [before] = useState(() => ({ pin: f.pin, note: f.note, phone: f.phone }));
  const cancel = () => {
    f.setPin(before.pin);
    f.setNote(before.note);
    f.setPhone(before.phone);
    onClose();
  };
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    box.current?.focus();
    const scroll = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && cancel();
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = scroll;
      document.removeEventListener("keydown", onKey);
    };
  }, []);
  const { quote } = f;
  const short = digits(f.phone) < 9;
  const money = quote ? (quote.free_delivery || !quote.delivery_fee ? t("ค่าส่งฟรี") : t("ค่าส่ง {0}", { 0: baht(quote.delivery_fee) })) : "";
  return (
    <div ref={box} className="ph-addr" role="dialog" aria-modal="true" aria-label={t("ปักหมุดที่ส่ง")} tabIndex={-1}>
      <button type="button" className="ph-round solid back" aria-label={t("ย้อนกลับ")} onClick={cancel}>
        <PhIcon name="back" size={25} />
      </button>
      {/* เลือกที่อยู่ที่บันทึกไว้ = เปิดแผนที่ใหม่ที่จุดนั้น */}
      <MapPicker key={f.addrId ?? "pin"} value={f.pin} onChange={f.setPinStable} onName={f.setPlaceName} />
      <div className="panel">
        <div>
          <h2>{f.pin ? t("ส่งตรงหมุดนี้") : t("เลื่อนแผนที่ให้หมุดตรงจุดส่ง")}</h2>
          <span className="ph-sub" role="status">
            {f.quoteError
              ? t(f.quoteError)
              : quote?.distance_m != null
                ? t("{0} จาก{1} {2}", { 0: distance(quote.distance_m), 1: f.shop?.name ?? t("ร้าน"), 2: money })
                : f.pin
                  ? t("กำลังคิดค่าส่ง…")
                  : t("หรือค้นหาชื่อหอด้านบน")}
          </span>
        </div>
        {f.addresses.length > 0 && (
          <div className="ph-chips scroll" role="group" aria-label={t("ที่อยู่ที่บันทึกไว้")}>
            {f.addresses.map((a) => (
              <button key={a.id} type="button" aria-pressed={f.addrId === a.id} onClick={() => f.chooseAddr(a)}>
                {a.label}
              </button>
            ))}
          </div>
        )}
        <label className="ph-box">
          {t("ชื่อหอ ตึก หรือสถานที่")}
          <input value={f.place} maxLength={80} onChange={(e) => f.setPlace(e.target.value)} placeholder={t("ไม่มีในรายชื่อ พิมพ์เองได้")} />
        </label>
        <NearChips list={f.nearby} place={f.place} onPick={f.setPlaceName} />
        <div className="ph-two">
          <label className="ph-box">
            {t("ชั้น ห้อง จุดสังเกต")}
            <input value={f.more} maxLength={110} onChange={(e) => f.setMore(e.target.value)} placeholder={t("ไม่บังคับ")} />
          </label>
          <label className="ph-box">
            {t("เบอร์โทร")}
            <input type="tel" inputMode="tel" autoComplete="tel" value={f.phone} onChange={(e) => f.setPhone(e.target.value)} />
          </label>
        </div>
        <KeepPhone f={f} />
        <button type="button" className="ph-btn primary" disabled={!f.pin || short || !!f.quoteError} onClick={onClose}>
          {f.pin && short ? t("ใส่เบอร์โทรก่อน") : t("ใช้ที่อยู่นี้")}
        </button>
      </div>
    </div>
  );
}
