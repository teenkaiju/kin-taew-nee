import { useState } from "react";
import { api } from "@/lib/api.ts";
import type { MyShop, ShopRole } from "@/features/shop/ShopApp.tsx";
import { Glyph } from "@/features/shop/icons.tsx";
import { Sheet, SheetRow } from "@/features/shop/components/Sheet.tsx";
import { toast } from "@/lib/motion.tsx";
import { t } from "@/lib/i18n.ts";
import { bkkClock, currentSlot, fmtMinute } from "@shared/hours.ts";
import { BUSY_EXTRA_OPTIONS, DELIVERY_PAUSE_OPTIONS, busyState, isBusy, type BusyAction } from "@shared/busy.ts";

/** เวลาไทย HH:MM จากวินาที */
const hhmm = (sec: number) => fmtMinute(bkkClock(sec).minute);

/** เปิด/ปิดรับออเดอร์ (เจ้าของร้านและทีมงานช่วยตั้งค่า) */
export async function toggleShopOpen(shop: MyShop, onShopChange: (s: MyShop) => void) {
  try {
    const r = await api<{ shop: MyShop }>("/shop", { method: "PATCH", json: { is_open: !shop.is_open } });
    onShopChange(r.shop);
    toast(r.shop.is_open ? t("เปิดรับออเดอร์แล้ว") : t("ปิดรับออเดอร์แล้ว ลูกค้าเห็นร้านแต่สั่งไม่ได้"));
  } catch (e: any) {
    toast(e.message);
  }
}

/** ข้อความสถานะเปิด/ปิดร้านแบบเต็ม */
function openLabel(shop: MyShop) {
  if (!shop.is_open) return shop.hours?.auto && shop.closed_until > Date.now() / 1000 ? t("ปิดชั่วคราว · ถึงหมดรอบนี้") : t("ปิดอยู่ · ลูกค้าสั่งไม่ได้");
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
  const canOpen = role === "owner" || role === "help";
  const canBusy = role === "owner" || role === "front";
  const label = !shop.is_open ? t("ปิดอยู่") : busy.on ? t("ยุ่งอยู่") : t("เปิดรับ");
  const act = (fn: () => Promise<void>) => () => {
    setOpen(false);
    void fn();
  };
  return (
    <>
      <button className="sa-cap" onClick={() => setOpen(true)} aria-haspopup="dialog" aria-label={`${openLabel(shop)} · ${t("แตะเพื่อเปลี่ยน")}`}>
        <span className={`sa-dot${!shop.is_open ? " off" : busy.on ? " busy" : ""}`} />
        <span className="lbl">{label}</span>
      </button>
      {open && (
        <Sheet title={t("สถานะร้าน")} sub={openLabel(shop)} onClose={() => setOpen(false)}>
          {canOpen && (
            <SheetRow
              icon="lock"
              danger={!!shop.is_open}
              label={shop.is_open ? t("ปิดรับออเดอร์") : t("เปิดรับออเดอร์")}
              sub={shop.is_open ? t("ลูกค้าเห็นร้านแต่สั่งไม่ได้ ออเดอร์ที่รับไว้แล้วยังทำต่อได้") : undefined}
              onClick={act(() => toggleShopOpen(shop, onShopChange))}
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
      {!shop.is_open && (
        <div className="sa-note">
          <Glyph name="lock" />
          <span>{t("ร้านปิดรับออเดอร์อยู่ ออเดอร์ที่รับไว้แล้วทำต่อได้")}</span>
          {(role === "owner" || role === "help") && (
            <button className="sv2-btn" onClick={() => toggleShopOpen(shop, onShopChange)}>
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
