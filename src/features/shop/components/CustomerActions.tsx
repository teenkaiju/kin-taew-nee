/** ปุ่มธงในห้องแชทลูกค้า: แจ้งทีมงาน (เจ้าของและหน้าร้าน) · บล็อก (เจ้าของร้าน) */
import { useState } from "react";
import { api } from "@/lib/api.ts";
import { Sheet, SheetRow } from "@/features/shop/components/Sheet.tsx";
import { shopAsk } from "@/features/shop/components/ShopAsk.tsx";
import { t } from "@/lib/i18n.ts";
import { toast } from "@/lib/motion.tsx";

const REASONS = ["ข้อความหยาบคายหรือคุกคาม", "สั่งแล้วไม่จ่ายหรือไม่มารับ", "สลิปปลอมหรือหลอกลวง", "สแปมหรือโฆษณา"];

export function CustomerActions({
  path,
  report: reportTo,
  block: blockTo,
  name,
  owner,
}: {
  path: string;
  report: string;
  block: string;
  name: string;
  owner: boolean;
}) {
  const [open, setOpen] = useState(false);
  const send = async (to: string, json: object, done: string) => {
    try {
      await api(`${path}/${to}`, { method: "POST", json });
      toast(done);
    } catch (e: any) {
      toast(e.message);
    }
  };
  async function report() {
    setOpen(false);
    const r = await shopAsk({
      title: t("แจ้งทีมงานเรื่อง {0}", { 0: name }),
      body: t("ทีมงานจะเห็นเหตุผลและแชท 20 ข้อความล่าสุดของห้องนี้ ลูกค้าไม่รู้ว่าร้านแจ้ง"),
      ok: t("ส่งให้ทีมงาน"),
      reason: { label: t("เหตุผล"), required: true, presets: REASONS.map((x) => t(x)) },
    });
    if (r) await send(reportTo, { reason: r.reason }, t("ส่งแล้ว ทีมงานจะตรวจ"));
  }
  async function block() {
    setOpen(false);
    const r = await shopAsk({
      title: t("บล็อก {name}?", { name }),
      body: t("สั่งร้านนี้ใหม่ไม่ได้ ออเดอร์ที่ค้างอยู่ยังทำต่อตามปกติ เลิกบล็อกได้ในเพิ่มเติม"),
      ok: t("บล็อกลูกค้า"),
      danger: true,
    });
    if (r) await send(blockTo, {}, t("บล็อก {0} แล้ว", { 0: name }));
  }
  return (
    <>
      <button type="button" className="kc-icon-btn" aria-label={t("แจ้งหรือบล็อกลูกค้า")} title={t("แจ้งหรือบล็อกลูกค้า")} onClick={() => setOpen(true)}>
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M5 21V4M5 4h13l-2.5 4.5L18 13H5" />
        </svg>
      </button>
      {open && (
        <Sheet title={name} onClose={() => setOpen(false)}>
          <div className="sa-group">
            <SheetRow icon="warn" label={t("แจ้งทีมงาน")} sub={t("ข้อความหยาบคาย สั่งแล้วไม่มารับ หรือหลอกลวง")} onClick={report} />
            {owner && <SheetRow icon="lock" label={t("บล็อกลูกค้า")} sub={t("สั่งร้านนี้ใหม่ไม่ได้")} danger onClick={block} />}
          </div>
        </Sheet>
      )}
    </>
  );
}
