/** ตั้งร้านให้ครบ (หน้าออเดอร์ · เจ้าของร้านเท่านั้น): บอกว่าเหลืออะไร แตะแล้วไปหน้านั้น · ครบหรือกดซ่อนแล้วหายไป */
import { useEffect, useState } from "react";
import { Link } from "@/app/router.tsx";
import { api } from "@/lib/api.ts";
import { t } from "@/lib/i18n.ts";
import type { Setup } from "@/features/shop/components/GroupPicker.tsx";
import { Glyph } from "@/features/shop/icons.tsx";

const KEY = "ktn_setup_hidden";
const hidden = (shopId: string) => {
  try {
    return localStorage.getItem(KEY) === shopId;
  } catch {
    return false;
  }
};

/** 5 เรื่องของร้านที่ตั้งครบแล้ว (หน้าช่วยตั้งค่าของแอดมินใช้รายการเดียวกัน · own = ร้านต้องเลือกเอง) */
export function setupRows(data: Setup) {
  const s = data.steps;
  const rows: { done: boolean; label: string; why: string; href: string; own?: boolean }[] = [
    { done: s.menu, label: t("เพิ่มเมนูแรก"), why: t("ลูกค้าสั่งได้เมื่อมีเมนู"), href: "/shop/menu" },
    { done: s.cover, label: t("ใส่รูปหน้าร้าน"), why: t("ขึ้นในหน้าแรกของลูกค้า"), href: "/shop/settings" },
    { done: s.photos, label: t("ใส่รูปเมนูอย่างน้อยครึ่งหนึ่ง"), why: t("มีรูปแล้ว {0} จาก {1} เมนู", { 0: data.photos, 1: data.menus }), href: "/shop/menu" },
    { done: s.hours, label: t("ตั้งเวลาเปิด-ปิด"), why: t("ร้านเปิดและปิดเองตามเวลา"), href: "/shop/settings?s=hours" },
    { done: s.groups, label: t("เลือกหมวดอาหาร"), why: t("ลูกค้าแตะหมวดแล้วเจอร้านนี้"), href: "/shop/settings", own: true },
  ];
  return rows;
}

export function SetupCard({ shopId }: { shopId: string }) {
  const [data, setData] = useState<Setup | null>(null);
  const [off, setOff] = useState(() => hidden(shopId));
  useEffect(() => {
    if (off) return;
    api<Setup>("/shop/setup").then(setData, () => {});
  }, [off]);
  if (off || !data) return null;
  const rows = setupRows(data);
  const done = rows.filter((r) => r.done).length;
  if (done === rows.length) return null;
  const hide = () => {
    try {
      localStorage.setItem(KEY, shopId);
    } catch {}
    setOff(true);
  };
  return (
    <section className="sa-setup" aria-labelledby="setup-h">
      <div className="head">
        <h2 id="setup-h">{t("ตั้งร้านให้ครบ")}</h2>
        <span>{t("{0} จาก {1}", { 0: done, 1: rows.length })}</span>
        <button type="button" onClick={hide}>
          {t("ซ่อน")}
        </button>
      </div>
      <div className="track" aria-hidden="true">
        <i style={{ width: `${(done / rows.length) * 100}%` }} />
      </div>
      {rows
        .filter((r) => !r.done)
        .map((r) => (
          <Link key={r.label} href={r.href} className="step">
            <span className="txt">
              <strong>{r.label}</strong>
              <span>{r.why}</span>
            </span>
            <Glyph name="chev-r" size={18} />
          </Link>
        ))}
    </section>
  );
}
