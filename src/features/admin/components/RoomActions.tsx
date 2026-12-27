import { api } from "@/lib/api.ts";
import { t } from "@/lib/i18n.ts";
import { toast } from "@/lib/motion.tsx";
import type { SupportMsg } from "@/components/SupportThread.tsx";
import { ask } from "./Ask.tsx";

/** ยกเลิกข้อความที่ทีมงานส่ง · path = ที่อยู่ของห้อง */
export async function unsend(path: string, m: SupportMsg, reload: () => unknown) {
  const ok = await ask({
    title: t("ยกเลิกข้อความนี้?"),
    body: m.kind === "image" ? t("รูปจะถูกลบ อีกฝั่งเห็นว่ายกเลิกข้อความแล้ว") : t("อีกฝั่งเห็นว่ายกเลิกข้อความแล้ว แต่อาจอ่านไปก่อนหน้านี้"),
    ok: t("ยกเลิกข้อความ"),
    danger: true,
  });
  if (!ok) return;
  try {
    await api(`${path}/messages/${m.id}`, { method: "DELETE" });
    toast(t("ยกเลิกข้อความแล้ว"));
  } catch (e: any) {
    toast(t(e.message));
  }
  reload();
}

export function DeleteChat({ path, side, caseOpen, onDone }: { path: string; side: "shop" | "customer"; caseOpen: boolean; onDone: () => void }) {
  async function run() {
    const ok = await ask({
      title: t("ลบแชทนี้?"),
      body: `${side === "shop" ? t("หายจากแอดมินทุกคน แต่ร้านยังเห็นข้อความเดิม ร้านทักมาใหม่ห้องจะกลับมา") : t("หายจากแอดมินทุกคน แต่ลูกค้ายังเห็นข้อความเดิม ลูกค้าทักมาใหม่ห้องจะกลับมา")}${caseOpen ? ` · ${t("เคสที่เปิดอยู่จะปิดด้วย")}` : ""}`,
      ok: t("ลบแชท"),
      danger: true,
    });
    if (!ok) return;
    try {
      await api(`${path}/chat`, { method: "DELETE" });
      toast(t("ลบแชทแล้ว"));
      onDone();
    } catch (e: any) {
      toast(t(e.message));
    }
  }
  return (
    <button type="button" className="btn sm danger" onClick={run}>
      {t("ลบแชท")}
    </button>
  );
}
