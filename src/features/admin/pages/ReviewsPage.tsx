/** รีวิวทุกร้าน (แคนวาส AD-Reviews): ตอบในนามทีมงาน ซ่อน ลบ และกติการีวิว */
import { useState } from "react";
import { api } from "@/lib/api.ts";
import { locale, t } from "@/lib/i18n.ts";
import { toast } from "@/lib/motion.tsx";
import { PageHead } from "../components/AdminLayout.tsx";
import { Num } from "../components/Charts.tsx";
import { ReviewList, type Rules, type Summary } from "../components/ReviewList.tsx";

const n = (v: number | null) => (v ?? 0).toLocaleString(locale());
const RULES: [keyof Rules, string, string][] = [
  ["auto_hide", "ซ่อนรีวิวที่มีคำหยาบไว้ก่อน", "คุณดูแล้วค่อยแสดงในหน้าร้าน"],
  ["shop_reply", "ให้ร้านตอบรีวิวเองได้", "ปิดแล้วมีแต่ทีมงานที่ตอบได้"],
  ["low_alert", "แจ้งร้านเมื่อได้ 1 ถึง 2 ดาว", "ส่งเข้าแชทแอดมินของร้าน"],
  ["report_alert", "แจ้งคุณเมื่อมีคนแจ้งรีวิว", "เด้งแจ้งเตือนถึงแอดมิน"],
];

export default function ReviewsPage() {
  const [s, setS] = useState<Summary | null>(null);
  const [rules, setRules] = useState<Rules | null>(null);
  async function flip(key: keyof Rules) {
    const on = !rules![key];
    setRules({ ...rules!, [key]: on });
    try {
      setRules((await api<{ rules: Rules }>("/admin/review-rules", { method: "PUT", json: { key, on } })).rules);
    } catch (e: any) {
      setRules((r) => ({ ...r!, [key]: !on }));
      toast(t(e.message));
    }
  }
  return (
    <>
      <PageHead title={t("รีวิว")} />
      <div className="adm-stats">
        <Num v={s?.avg} label={t("คะแนนเฉลี่ยทุกร้าน")} sub={s ? t("จาก {0} รีวิว", { 0: n(s.total) }) : undefined} />
        <Num v={s?.week ?? (s ? 0 : null)} label={t("รีวิวใหม่ 7 วัน")} sub={s ? t("{0} วันก่อนหน้า {1}", { 0: 7, 1: n(s.week_before) }) : undefined} />
        <Num
          v={s ? (s.week ? `${Math.round(((s.answered ?? 0) / s.week) * 100)}%` : "–") : null}
          label={t("ตอบกลับแล้ว")}
          sub={s ? t("{0} จาก {1} รีวิว", { 0: n(s.answered), 1: n(s.week) }) : undefined}
        />
        <Num v={s?.reported ?? (s ? 0 : null)} label={t("ถูกรายงาน")} sub={s?.reported ? t("รอคุณดู") : undefined} />
      </div>
      <ReviewList onSummary={(a, r) => (setS(a), setRules(r))} />
      {rules && (
        <section className="adm-sheet" aria-labelledby="rules-h">
          <h2 id="rules-h">{t("ตั้งค่ารีวิว")}</h2>
          <div className="adm-switches">
            {RULES.map(([k, label, sub]) => (
              <div key={k}>
                <span id={`rule-${k}`}>
                  <strong>{t(label)}</strong>
                  <span className="adm-muted">{t(sub)}</span>
                </span>
                <button type="button" className="switch" role="switch" aria-checked={rules[k]} aria-labelledby={`rule-${k}`} onClick={() => flip(k)}>
                  <span className="track">
                    <span className="thumb" />
                  </span>
                </button>
              </div>
            ))}
          </div>
          <span className="adm-help">{t("ลูกค้ารีวิวได้ภายใน 7 วันหลังได้รับอาหาร ทุกครั้งที่ตอบ ซ่อน หรือลบ จดในประวัติการทำงาน")}</span>
        </section>
      )}
    </>
  );
}
