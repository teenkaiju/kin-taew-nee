/** ปุ่ม ⋯ ในห้องแชทลูกค้า: แจ้งทีมงานและลบแชท (เจ้าของและหน้าร้าน) · บล็อก (เจ้าของร้าน) */
import { useState } from "react";
import { api } from "@/lib/api.ts";
import { kcIcon } from "@/components/ChatPanel.tsx";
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
  chat,
  onDeleted,
  onPhotos,
}: {
  path: string;
  report: string;
  block: string;
  name: string;
  owner: boolean;
  /** ที่อยู่ API สำหรับลบแชทห้องนี้ (DELETE) */
  chat: string;
  onDeleted: () => void;
  /** ดูรูปทั้งหมดในห้อง */
  onPhotos?: () => void;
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
  async function remove() {
    setOpen(false);
    const r = await shopAsk({
      title: t("ลบแชทกับ {name}?", { name }),
      body: t("ข้อความจะหายจากร้านทุกเครื่องและเอากลับมาไม่ได้ ลูกค้ายังเห็นข้อความเดิม ถ้าลูกค้าทักมาใหม่ แชทจะกลับมา"),
      ok: t("ลบแชท"),
      danger: true,
    });
    if (!r) return;
    try {
      await api(chat, { method: "DELETE" });
      toast(t("ลบแชทแล้ว"));
      onDeleted();
    } catch (e: any) {
      toast(t(e.message));
    }
  }
  return (
    <>
      <button type="button" className="kc-icon-btn" aria-label={t("ตัวเลือกแชท")} title={t("ตัวเลือกแชท")} onClick={() => setOpen(true)}>
        {kcIcon("more", 22)}
      </button>
      {open && (
        <Sheet title={name} onClose={() => setOpen(false)}>
          <div className="sa-group">
            {onPhotos && <SheetRow icon="camera" label={t("รูปในแชท")} onClick={() => (setOpen(false), onPhotos())} />}
            <SheetRow icon="warn" label={t("แจ้งทีมงาน")} sub={t("ข้อความหยาบคาย สั่งแล้วไม่มารับ หรือหลอกลวง")} onClick={report} />
            <SheetRow icon="trash" label={t("ลบแชท")} sub={t("หายจากฝั่งร้านเท่านั้น")} danger onClick={remove} />
            {owner && <SheetRow icon="lock" label={t("บล็อกลูกค้า")} sub={t("สั่งร้านนี้ใหม่ไม่ได้")} danger onClick={block} />}
          </div>
        </Sheet>
      )}
    </>
  );
}
