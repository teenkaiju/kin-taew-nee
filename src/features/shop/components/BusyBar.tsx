import { useState } from "react";
import { api } from "@/lib/api.ts";
import type { MyShop, ShopRole } from "@/features/shop/ShopApp.tsx";
import { Glyph } from "@/features/shop/icons.tsx";
import { Sheet, SheetRow } from "@/features/shop/components/Sheet.tsx";
import { toast } from "@/lib/motion.tsx";
import { navigate } from "@/app/router.tsx";
import { unlockShopSound } from "@/lib/sound.ts";
import { checkReady, newProblems, problemsOf } from "@/features/shop/ready.ts";
import { locale, t } from "@/lib/i18n.ts";
import { bkkYmd } from "@shared/closures.ts";
import { bkkClock, currentSlot, fmtMinute, type OpenState } from "@shared/hours.ts";
import { BUSY_EXTRA_OPTIONS, DELIVERY_PAUSE_OPTIONS, busyState, isBusy, type BusyAction } from "@shared/busy.ts";

/** เวลาไทย HH:MM จากวินาที */
const hhmm = (sec: number) => fmtMinute(bkkClock(sec).minute);

/** "พรุ่งนี้ 10:00" / "วันนี้ 17:00" / "จ. 28 ธ.ค. 10:00" */
function whenOpens(sec: number) {
  const days = Date.parse(bkkYmd(sec)) - Date.parse(bkkYmd(Date.now() / 1000));
  if (days <= 0) return t("วันนี้ {0}", { 0: hhmm(sec) });
  if (days <= 86400000) return t("พรุ่งนี้ {0}", { 0: hhmm(sec) });
  return `${new Date(sec * 1000).toLocaleDateString(locale(), { weekday: "short", day: "numeric", month: "short", timeZone: "Asia/Bangkok" })} ${hhmm(sec)}`;
}

/** เปิดรับ · ปิดรับชั่วคราว (ต้องกดเปิดเอง) · ปิดร้าน (ตั้งเวลาอัตโนมัติไว้ = เปิดเองวันถัดไป) */
export async function setShopOpen(open_state: OpenState, onShopChange: (s: MyShop) => void) {
  try {
    const { shop } = await api<{ shop: MyShop }>("/shop", { method: "PATCH", json: { open_state } });
    onShopChange(shop);
    toast(
      shop.open_state === "open"
        ? t("เปิดรับออเดอร์แล้ว")
        : shop.open_state === "paused"
          ? t("ปิดรับออเดอร์ชั่วคราวแล้ว กดเปิดเองเมื่อพร้อม")
          : shop.opens_at
            ? t("ร้านปิดอยู่ เปิดเอง {0}", { 0: whenOpens(shop.opens_at) })
            : t("ปิดร้านแล้ว กดเปิดเองเมื่อพร้อม")
    );
  } catch (e: any) {
    toast(e.message);
  }
}

/** ปุ่มเปิดร้าน: เช็กเครื่องก่อน · มีเรื่องที่ทำให้ออเดอร์เข้าแล้วไม่รู้ = พาไปหน้าเช็ก (เปิดร้านต่อจากหน้านั้นได้เสมอ) */
export async function openShop(onShopChange: (s: MyShop) => void) {
  unlockShopSound(); // ต้องเรียกตอนแตะปุ่ม เบราว์เซอร์จึงยอมให้มีเสียง
  await new Promise((r) => setTimeout(r, 200));
  const left = await checkReady().then(problemsOf, () => []);
  if (newProblems(left).length) return navigate("/shop/ready");
  await setShopOpen("open", onShopChange);
}

/** ข้อความสถานะเปิด/ปิดร้านแบบเต็ม */
function openLabel(shop: MyShop) {
  if (shop.open_state === "paused") return t("ปิดรับออเดอร์ชั่วคราว จนกว่าจะกดเปิดเอง");
  if (shop.open_state === "closed") return shop.opens_at ? t("ร้านปิดอยู่ เปิดเอง {0}", { 0: whenOpens(shop.opens_at) }) : t("ปิดอยู่ · ลูกค้าสั่งไม่ได้");
  const slot = shop.hours?.auto ? currentSlot(shop.hours, Date.now() / 1000) : null;
  return slot ? t("เปิดรับออเดอร์ · ถึง {0}", { 0: fmtMinute(slot[1] % 1440) }) : t("เปิดรับออเดอร์");
}

/** โหมดยุ่ง: บวกเวลาทำ 1 ชม. หรือพักร้านส่งชั่วคราว แล้วกลับปกติเอง */
function useBusy(shop: MyShop, onShopChange: (s: MyShop) => void) {
  const [saving, setSaving] = useState(false);
  const state = busyState(shop, Date.now() / 1000);
  async function send(body: BusyAction) {
    setSaving(true);
    try {
      const r = await api<{ shop: MyShop }>("/shop/busy", { method: "POST", json: body });
      onShopChange(r.shop);
      toast(body.action === "clear" ? t("กลับเป็นปกติแล้ว") : t("ลูกค้าเห็นแล้ว"));
    } catch (e: any) {
      toast(e.message);
    } finally {
      setSaving(false);
    }
  }
  return { state, on: isBusy(state), saving, send };
}

/** เปิดรับ / ปิดอยู่ / ร้านยุ่ง ในปุ่มเดียว (หัวมือถือและแถบบน) · พนักงานหน้าร้านกดได้เฉพาะโหมดยุ่ง */
export function ShopStatus({ shop, role, onShopChange }: { shop: MyShop; role: ShopRole; onShopChange: (s: MyShop) => void }) {
  const [open, setOpen] = useState(false);
  const busy = useBusy(shop, onShopChange);
  const canOpen = role === "owner";
  const canBusy = role === "owner" || role === "front";
  const st = shop.open_state;
  const label = st === "paused" ? t("ปิดชั่วคราว") : st === "closed" ? t("ปิดร้าน") : busy.on ? t("ยุ่งอยู่") : t("เปิดรับ");
  const act = (fn: () => Promise<void>) => () => {
    setOpen(false);
    void fn();
  };
  return (
    <>
      <button className="sa-cap" onClick={() => setOpen(true)} aria-haspopup="dialog" aria-label={`${openLabel(shop)} · ${t("แตะเพื่อเปลี่ยน")}`}>
        <span className={`sa-dot${st === "paused" ? " paused" : st === "closed" ? " off" : busy.on ? " busy" : ""}`} />
        <span className="lbl">{label}</span>
      </button>
      {open && (
        <Sheet title={t("สถานะร้าน")} sub={openLabel(shop)} onClose={() => setOpen(false)}>
          {canOpen && st !== "open" && (
            <SheetRow icon="check" label={st === "paused" ? t("เปิดรับออเดอร์") : t("เปิดร้าน")} onClick={act(() => openShop(onShopChange))} />
          )}
          {canOpen && st === "open" && (
            <SheetRow
              icon="clock"
              label={t("ปิดรับออเดอร์ชั่วคราว")}
              sub={t("ปิดจนกว่าคุณจะกดเปิดเอง ออเดอร์ที่รับไว้แล้วทำต่อได้")}
              onClick={act(() => setShopOpen("paused", onShopChange))}
            />
          )}
          {canOpen && st !== "closed" && (
            <SheetRow
              icon="lock"
              danger
              label={t("ปิดร้าน")}
              sub={shop.hours?.auto ? t("ปิดถึงหมดวัน แล้วเปิดเองตามเวลาที่ตั้งไว้") : t("ปิดจนกว่าคุณจะกดเปิดร้าน")}
              onClick={act(() => setShopOpen("closed", onShopChange))}
            />
          )}
          {canBusy && busy.on && <SheetRow icon="clock" label={t("กลับเป็นปกติ")} disabled={busy.saving} onClick={act(() => busy.send({ action: "clear" }))} />}
          {canBusy && !busy.on && !!shop.is_open && (
            <>
              <span className="sa-sheet-sec">{t("ร้านยุ่ง บวกเวลารอให้ลูกค้าเห็น 1 ชม.")}</span>
              <div className="sa-sheet-btns">
                {BUSY_EXTRA_OPTIONS.map((m) => (
                  <button key={m} className="sv2-btn" disabled={busy.saving} onClick={act(() => busy.send({ action: "extra", minutes: m }))}>
                    {t("+{0} นาที", { 0: m })}
                  </button>
                ))}
              </div>
              {!!shop.accept_delivery && (
                <>
                  <span className="sa-sheet-sec">{t("พักร้านส่งชั่วคราว")}</span>
                  <div className="sa-sheet-btns">
                    {DELIVERY_PAUSE_OPTIONS.map((m) => (
                      <button key={m} className="sv2-btn" disabled={busy.saving} onClick={act(() => busy.send({ action: "pause_delivery", minutes: m }))}>
                        {t("พักส่ง {0} นาที", { 0: m })}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </>
          )}
          {!canOpen && !shop.is_open && <p className="sa-note-text">{t("เจ้าของร้านเป็นคนเปิดรับออเดอร์")}</p>}
        </Sheet>
      )}
    </>
  );
}

/** เรื่องที่ต้องรู้ก่อนดูบอร์ด (ขึ้นเฉพาะตอนมี): ปิดรับอยู่ · โหมดยุ่ง */
export function ShopNotices({ shop, role, onShopChange }: { shop: MyShop; role: ShopRole; onShopChange: (s: MyShop) => void }) {
  const busy = useBusy(shop, onShopChange);
  return (
    <>
      {!shop.is_open && !shop.bill_closed && (
        <div className={`sa-note${shop.open_state === "paused" ? " bad" : ""}`} role="status">
          <Glyph name={shop.open_state === "paused" ? "clock" : "lock"} />
          <span>
            {openLabel(shop)}
            {" · "}
            {t("ออเดอร์ที่รับไว้แล้วทำต่อได้")}
          </span>
          {role === "owner" && (shop.open_state === "paused" || !shop.hours?.auto || shop.closed_until > Date.now() / 1000) && (
            <button className="sv2-btn" onClick={() => void openShop(onShopChange)}>
              {t("เปิดรับออเดอร์")}
            </button>
          )}
        </div>
      )}
      {busy.on && (
        <div className="sa-note warn" role="status">
          <Glyph name="clock" />
          <span>
            {[
              busy.state.extra_min ? t("ลูกค้าเห็นเวลารอ +{0} นาที ถึง {1}", { 0: busy.state.extra_min, 1: hhmm(busy.state.until!) }) : "",
              busy.state.delivery_paused_until ? t("พักร้านส่งถึง {0}", { 0: hhmm(busy.state.delivery_paused_until) }) : "",
            ]
              .filter(Boolean)
              .join(" · ")}
          </span>
          {role !== "help" && (
            <button className="sv2-btn" disabled={busy.saving} onClick={() => busy.send({ action: "clear" })}>
              {t("กลับเป็นปกติ")}
            </button>
          )}
        </div>
      )}
    </>
  );
}
