import { useState } from "react";
import { api } from "@/lib/api.ts";
import type { MyShop } from "@/features/shop/ShopApp.tsx";
import { Glyph } from "@/features/shop/icons.tsx";
import { toast } from "@/lib/motion.tsx";
import { t } from "@/lib/i18n.ts";
import { bkkClock, fmtMinute } from "@shared/hours.ts";
import { BUSY_EXTRA_OPTIONS, DELIVERY_PAUSE_OPTIONS, busyState, isBusy, type BusyAction } from "@shared/busy.ts";

/** เวลาไทย HH:MM จากวินาที */
const hhmm = (sec: number) => fmtMinute(bkkClock(sec).minute);

/**
 * โหมดยุ่ง (หน้าออเดอร์ · เจ้าของ + พนักงานหน้าร้าน): บวกเวลาทำ 1 ชม. หรือพักร้านส่งชั่วคราว แล้วกลับปกติเอง
 * ปุ่มเปิดอยู่บนหัวหน้า (busyButton) · แถบสถานะ/ตัวเลือกอยู่ใต้หัว (BusyBar)
 */
export function useBusy(shop: MyShop, onShopChange: (s: MyShop) => void, nowS: number) {
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const state = busyState(shop, nowS);
  const on = isBusy(state);

  async function send(body: BusyAction) {
    setSaving(true);
    try {
      const r = await api<{ shop: MyShop }>("/shop/busy", { method: "POST", json: body });
      onShopChange(r.shop);
      setOpen(false);
      toast(body.action === "clear" ? t("กลับเป็นปกติแล้ว") : t("ลูกค้าเห็นแล้ว"));
    } catch (e: any) {
      toast(e.message);
    } finally {
      setSaving(false);
    }
  }

  const button =
    !on && shop.is_open ? (
      <button className="sv2-btn" aria-expanded={open} onClick={() => setOpen(!open)}>
        <Glyph name="bowl" size={18} />
        {t("ร้านยุ่ง")}
      </button>
    ) : null;

  const bar =
    on || (open && shop.is_open) ? (
      <div className="sv2-note warn an-down" role={on ? "status" : undefined}>
        <Glyph name="clock" />
        {on ? (
          <>
            <span>
              <strong>{t("โหมดยุ่ง")}</strong>
              {state.extra_min ? ` · ${t("ลูกค้าเห็นเวลารอ +{0} นาที ถึง {1}", { 0: state.extra_min, 1: hhmm(state.until!) })}` : ""}
              {state.delivery_paused_until ? ` · ${t("พักร้านส่งถึง {0}", { 0: hhmm(state.delivery_paused_until) })}` : ""}
            </span>
            <button className="sv2-btn primary" disabled={saving} onClick={() => send({ action: "clear" })}>
              {t("กลับเป็นปกติ")}
            </button>
          </>
        ) : (
          <>
            <span>{t("บวกเวลารอให้ลูกค้าเห็น 1 ชม. หรือพักร้านส่งชั่วคราว แล้วกลับปกติเอง")}</span>
            {BUSY_EXTRA_OPTIONS.map((m) => (
              <button key={m} className="sv2-btn" disabled={saving} onClick={() => send({ action: "extra", minutes: m })}>
                {t("+{0} นาที", { 0: m })}
              </button>
            ))}
            {!!shop.accept_delivery &&
              DELIVERY_PAUSE_OPTIONS.map((m) => (
                <button key={`d${m}`} className="sv2-btn" disabled={saving} onClick={() => send({ action: "pause_delivery", minutes: m })}>
                  {t("พักส่ง {0} นาที", { 0: m })}
                </button>
              ))}
          </>
        )}
      </div>
    ) : null;

  return { button, bar };
}
