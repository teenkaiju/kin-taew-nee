import { useMemo, useState } from "react";
import { encode } from "uqr";
import { Link } from "@/app/router.tsx";
import { t } from "@/lib/i18n.ts";
import { customerOriginFrom, parseTableList, tableQrUrl, TABLE_PRINT_MAX } from "@shared/table.ts";
import type { MyShop } from "@/features/shop/ShopApp.tsx";

/** คิวอาร์เป็น SVG (วาดเองจากตาราง ไม่ใช้ innerHTML) */
function QrSvg({ value, label }: { value: string; label: string }) {
  const qr = useMemo(() => encode(value, { ecc: "M", border: 2 }), [value]);
  const d = useMemo(() => {
    let p = "";
    qr.data.forEach((row, y) => row.forEach((on, x) => on && (p += `M${x} ${y}h1v1h-1z`)));
    return p;
  }, [qr]);
  return (
    <svg className="tq-qr" viewBox={`0 0 ${qr.data.length} ${qr.data.length}`} role="img" aria-label={label} shapeRendering="crispEdges">
      <rect width={qr.data.length} height={qr.data.length} fill="#fff" />
      <path d={d} fill="#000" />
    </svg>
  );
}

/** ข้อความบนการ์ดเป็นภาษาไทยเสมอ (ติดที่โต๊ะให้ลูกค้าอ่าน) · ชื่อที่ขึ้นต้นด้วย "โต๊ะ" อยู่แล้วไม่เติมซ้ำ */
const cardTitle = (label: string) => (/^(โต๊ะ|table)/i.test(label) ? label : `โต๊ะ ${label}`);

/** พิมพ์ QR ติดโต๊ะ (กินที่ร้าน): ใส่จำนวนหรือรายชื่อโต๊ะ → การ์ด QR → window.print() (A4 หลายใบต่อหน้า) */
export default function TableQrPage({ shop }: { shop: MyShop }) {
  const [input, setInput] = useState("10");
  const tables = useMemo(() => parseTableList(input), [input]);
  const origin = customerOriginFrom(location.origin);
  const dinein = !!shop.accept_dinein;

  return (
    <div className="stack tq-page" style={{ gap: 16 }}>
      <div className="tq-controls stack" style={{ gap: 16 }}>
        <div className="row between wrap" style={{ gap: 10 }}>
          <h1 style={{ fontSize: 26 }}>{t("พิมพ์ QR โต๊ะ")}</h1>
          <Link href="/shop/settings?s=methods" className="btn">
            {t("กลับไปตั้งค่าร้าน")}
          </Link>
        </div>
        {!dinein ? (
          <div className="notice">{t('เปิด "กินที่ร้าน" ในตั้งค่าร้านก่อน ลูกค้าจึงจะสแกน QR โต๊ะแล้วสั่งได้')}</div>
        ) : (
          <section className="card stack">
            <label className="stack" style={{ gap: 6 }}>
              <span>{t("โต๊ะที่จะพิมพ์")}</span>
              <textarea className="input" rows={2} value={input} onChange={(e) => setInput(e.target.value)} />
              <span className="small muted">
                {t("ใส่จำนวนโต๊ะ เช่น 10 (โต๊ะ 1–10) หรือชื่อคั่นด้วยจุลภาค เช่น A1, A2, VIP หรือช่วง A1-A5 · ครั้งละไม่เกิน {0} โต๊ะ", {
                  0: TABLE_PRINT_MAX,
                })}
              </span>
            </label>
            <div className="row between wrap" style={{ gap: 10 }}>
              <span className="small muted">{t("{0} โต๊ะ · กระดาษ A4 หน้าละ 6 ใบ", { 0: tables.length })}</span>
              <button type="button" className="btn primary" disabled={!tables.length} onClick={() => window.print()}>
                {t("พิมพ์")}
              </button>
            </div>
            <span className="small muted">{t("ลูกค้าสแกนแล้วเปิดหน้าร้าน เลือกกินที่ร้านและใส่ชื่อโต๊ะให้อัตโนมัติ")}</span>
          </section>
        )}
      </div>
      {dinein && tables.length > 0 && (
        <div className="tq-grid">
          {tables.map((label) => (
            <div key={label} className="tq-card">
              <span className="tq-shop">{shop.name}</span>
              <QrSvg value={tableQrUrl(origin, shop.id, label)} label={t("QR โต๊ะ {0}", { 0: label })} />
              <strong className="tq-table">{cardTitle(label)}</strong>
              <span className="tq-hint">สแกนเพื่อสั่งอาหาร กินที่ร้าน</span>
              <span className="tq-hint-en">Scan to order · Dine in</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
