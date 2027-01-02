/** แตะเมนูที่มีในตะกร้าแล้ว (เจ้าของสั่ง 2 ม.ค. 2570) · คู่กับ iOS Views/InCart.swift
 * เมนูธรรมดา = ตัวปรับจำนวนเดียว · เมนูที่ปรับแต่งได้ = ทุกแบบที่เลือกไว้ พร้อม "ปรับแต่งใหม่" · 0 = เอาออก · ปิดกล่อง = ไม่เปลี่ยน */
import { useState } from "react";
import { baht } from "@/lib/api.ts";
import { parseLineKey, type Cart } from "@/lib/cart.ts";
import { t } from "@/lib/i18n.ts";
import { SoftPrice } from "@/lib/transitions.tsx";
import type { MenuItem } from "@/features/customer/pages/ShopPage.tsx";
import { describeChoices } from "@shared/menu.ts";
import { PhIcon, PhSheet } from "./kit.tsx";
import { QtyPill } from "./PhoneCart.tsx";

/** แบบของเมนูนี้ในตะกร้า ตามลำดับที่ใส่ */
export function linesOf(item: MenuItem, cart: Cart) {
  const groups = item.options ?? [];
  const live = new Set(groups.flatMap((g) => g.choices.filter((c) => !c.sold_out).map((c) => `${g.id}:${c.id}`)));
  return Object.entries(cart).flatMap(([key, qty]) => {
    const l = parseLineKey(key);
    if (l.id !== item.id || qty <= 0) return [];
    const { text, extra } = describeChoices(groups, l.choices);
    return [{ key, qty, note: l.note, text, price: item.price + extra, gone: !l.choices.every((c) => live.has(c)) }];
  });
}

export function InCartSheet({
  item,
  cart,
  onSave,
  onNew,
  onClose,
}: {
  item: MenuItem;
  cart: Cart;
  onSave: (next: Cart) => void;
  onNew: () => void;
  onClose: () => void;
}) {
  const [lines] = useState(() => linesOf(item, cart));
  const [qtys, setQtys] = useState<Cart>(() => Object.fromEntries(lines.map((l) => [l.key, l.qty])));
  const plain = !item.options?.length && lines.length === 1 && !lines[0].note;
  const had = lines.reduce((s, l) => s + l.qty, 0);
  const left = lines.reduce((s, l) => s + qtys[l.key], 0);
  const total = lines.reduce((s, l) => s + qtys[l.key] * l.price, 0);
  const changed = lines.some((l) => qtys[l.key] !== l.qty);
  return (
    <PhSheet label={t("ปรับจำนวน {0}", { 0: item.name })} className="ph-incart" onClose={onClose}>
      {(close) => (
        <>
          <header>
            <div>
              <h2>{item.name}</h2>
              <p className="ph-sub">
                {t("มีในตะกร้าแล้ว {n}", { n: had })}
                {lines.length > 1 && ` · ${t("{n} แบบ", { n: lines.length })}`}
              </p>
            </div>
            <button type="button" className="ph-round solid" aria-label={t("ปิด ไม่เปลี่ยนตะกร้า")} onClick={close}>
              <PhIcon name="close" size={20} width={2.2} />
            </button>
          </header>
          <div className="ph-group">
            {lines.map((l, i) => (
              <div key={l.key} className="ph-row">
                <span className="txt">
                  <strong>{plain ? t("จำนวน") : `${lines.length > 1 ? t("แบบที่ {n}", { n: i + 1 }) : t("แบบเดิม")} · ${baht(l.price)}`}</strong>
                  <small>{plain ? t("ราคา {0}", { 0: baht(l.price) }) : l.text || t("ธรรมดา")}</small>
                  {!plain && l.note && <small>“{l.note}”</small>}
                  {l.gone && <small className="bad">{t("ตัวเลือกนี้หมดแล้ว เพิ่มไม่ได้")}</small>}
                </span>
                <QtyPill qty={qtys[l.key]} name={item.name} max={l.gone ? l.qty : 50} onSet={(n) => setQtys({ ...qtys, [l.key]: n })} />
              </div>
            ))}
          </div>
          {!plain && (
            <button type="button" className="ph-group ph-row again" onClick={onNew}>
              <span className="txt">
                <strong>{t("ปรับแต่งใหม่")}</strong>
                <small>{t("เลือกตัวเลือกอีกแบบ แยกเป็นอีกรายการ")}</small>
              </span>
              <PhIcon name="next" size={18} width={2.2} />
            </button>
          )}
          <button
            type="button"
            className={`save${left ? "" : " gone"}`}
            disabled={!changed}
            onClick={() => {
              onSave({ ...cart, ...qtys });
              close();
            }}
          >
            <span>{changed && !left ? t("เอาออกจากตะกร้า") : t("อัปเดตตะกร้า")}</span>
            {left > 0 && <SoftPrice value={total} />}
          </button>
        </>
      )}
    </PhSheet>
  );
}
