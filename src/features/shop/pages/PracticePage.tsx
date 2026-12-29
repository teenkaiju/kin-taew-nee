/** ซ้อมรับออเดอร์: การ์ดและปุ่มตัวจริง แต่อยู่ในเครื่องนี้อย่างเดียว ไม่ส่งอะไรไปเซิร์ฟเวอร์ ไม่นับยอด */
import { useEffect, useMemo, useState } from "react";
import { Link } from "@/app/router.tsx";
import { baht } from "@/lib/api.ts";
import { playSound, unlockShopSound } from "@/lib/sound.ts";
import { t } from "@/lib/i18n.ts";
import { OrderCard, useNow, type ShopOrder } from "@/features/shop/components/OrderCard.tsx";
import { Glyph } from "@/features/shop/icons.tsx";

const TOTAL = 5000;
const STATUS = ["slip_review", "slip_review", "preparing", "ready"] as const;

export default function PracticePage({ open }: { open: boolean }) {
  /** 0 ออเดอร์เข้า · 1 เช็กเงิน · 2 ทำอาหาร · 3 ส่งให้ลูกค้า · 4 ครบแล้ว */
  const [step, setStep] = useState(0);
  const [at, setAt] = useState(() => Math.floor(Date.now() / 1000));
  const nowS = useNow(5000);
  const steps = [
    { title: t("ออเดอร์ใหม่เข้า"), sub: t("ออเดอร์จริงมีเสียงเตือน แล้วการ์ดแบบนี้จะขึ้น แตะตรวจสลิป") },
    { title: t("เช็กเงินเข้า"), sub: t("เปิดแอปธนาคารดูว่ายอดตรง แล้วกดรับออเดอร์") },
    { title: t("ทำอาหาร"), sub: t("ทำเสร็จแล้วกดเรียกลูกค้า มือถือลูกค้าจะเตือนเอง") },
    { title: t("ส่งให้ลูกค้า"), sub: t("ดูรหัสบนมือถือลูกค้าให้ตรงกับการ์ด แล้วกดรับแล้ว") },
  ];
  const done = step >= steps.length;

  useEffect(() => {
    scrollTo(0, 0);
    setAt(Math.floor(Date.now() / 1000));
    playSound(step === 0 ? "shop-new-order" : "shop-done");
  }, [step]);

  const order = useMemo<ShopOrder>(
    () => ({
      id: "practice",
      code: t("ซ้อม1"),
      method: "pickup",
      status: STATUS[Math.min(step, STATUS.length - 1)],
      total: TOTAL,
      delivery_note: null,
      table_label: null,
      phone: null,
      distance_m: null,
      pickup_code: "4821",
      has_slip: true,
      slip_check: null,
      slip_uploaded_at: at,
      qr_expires_at: at + 900,
      created_at: at,
      updated_at: at,
      customer_name: t("ลูกค้าซ้อม"),
      customer_flagged: false,
      paid_at: at,
      chat_unread: 0,
      queue_no: 1,
      items: [{ name: t("ข้าวมันไก่ผสม"), qty: 1, price: TOTAL, note: t("ไม่เอาแตงกวา") }],
    }),
    [step, at]
  );
  const next = () => {
    unlockShopSound();
    setStep((n) => n + 1);
  };
  const slip = (
    <div className="sa-fakeslip">
      <span className="ok">
        <Glyph name="check" size={16} />
      </span>
      <span>{t("โอนเงินสำเร็จ · ตัวอย่าง")}</span>
      <strong>{baht(TOTAL)}</strong>
    </div>
  );

  return (
    <div className="sa-page sa-practice">
      {!done && (
        <div className="sa-note info" role="status">
          <Glyph name="orders" />
          <span>{t("กำลังซ้อม · ลูกค้าไม่เห็น ไม่นับยอด")}</span>
          <Link href="/shop" className="sv2-btn">
            {t("เลิกซ้อม")}
          </Link>
        </div>
      )}
      <div className="sa-steps" aria-hidden="true">
        {steps.map((s, i) => (
          <i key={s.title} className={i <= step ? "on" : ""} />
        ))}
      </div>
      {done ? (
        <>
          <section className="sa-card sa-ready-sum" role="status">
            <span className="ic ok">
              <Glyph name="check" size={24} />
            </span>
            <span className="txt">
              <strong>{t("ซ้อมครบแล้ว")}</strong>
              <span>{t("ออเดอร์จริงหน้าตาและปุ่มเหมือนกันทุกอย่าง")}</span>
            </span>
          </section>
          <div className="sa-ready-go">
            <Link href={open ? "/shop" : "/shop/ready"} className="sa-go">
              {open ? t("ไปหน้าออเดอร์") : t("เช็กเครื่องแล้วเปิดร้าน")}
            </Link>
            <button type="button" className="sv2-btn" onClick={() => setStep(0)}>
              {t("ซ้อมอีกครั้ง")}
            </button>
          </div>
        </>
      ) : (
        <>
          <div>
            <h1>{t("ขั้น {0} จาก {1} · {2}", { 0: step + 1, 1: steps.length, 2: steps[step].title })}</h1>
            <p className="muted">{steps[step].sub}</p>
          </div>
          <OrderCard
            key={step < 2 ? "new" : step}
            o={order}
            nowS={Math.max(nowS, at)}
            prepMinutes={15}
            slipOpen={step === 1}
            onSlip={(on) => setStep(on ? 1 : 0)}
            act={next}
            anim={step ? "entered" : "flash"}
            practice={slip}
          />
          <div className="sa-ready-go two">
            <button type="button" className="sv2-btn" disabled={!step} onClick={() => setStep(step - 1)}>
              {t("ย้อนกลับ")}
            </button>
            <button type="button" className="sv2-btn" onClick={next}>
              {t("ข้ามขั้นนี้")}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
