/**
 * ตั้งค่าที่อยู่เว็บ — ย้ายไปโดเมนของตัวเองแก้แค่ไฟล์นี้ (ขั้นตอนเต็มใน docs/RUNBOOK.md หัวข้อ "ย้ายไปโดเมนของตัวเอง")
 * ใช้ทั้งหน้าเว็บ (Vite) และ worker จึงเป็นค่าคงที่ในโค้ด ไม่ใช่ env (ไม่ใช่ความลับ)
 */
export const SITE_CONFIG = {
  /** ที่อยู่ปัจจุบันบน Cloudflare (workers.dev) — ใช้ได้ตลอด แม้ย้ายโดเมนแล้ว */
  workersDev: {
    customer: "https://kin-taew-nee.kintaewnee.workers.dev",
    shop: "https://kin-taew-nee-shop.kintaewnee.workers.dev",
    admin: "https://kin-taew-nee-admin.kintaewnee.workers.dev",
  },
  /**
   * โดเมนของตัวเอง เช่น "kintaewnee.com" → ลูกค้า kintaewnee.com · ร้าน shop. · แอดมิน admin. · แอป api.
   * "" = ยังไม่มี (ทำงานบน workers.dev แบบเดิมทุกอย่าง)
   */
  customDomain: "",
  /** มีโดเมนแล้ว: เว็บลูกค้ากับร้านค้าใช้ล็อกอินร่วมกัน (คุกกี้ของโดเมนหลัก) · แอดมินแยกคุกกี้ของตัวเองเสมอ */
  shareLogin: true,
  /** มีโดเมนแล้วและใช้งานได้จริง: เปิดที่อยู่ workers.dev เดิม = ส่งไปโดเมนใหม่ (API ไม่ส่ง แอปเก่ายังเรียกได้) */
  redirectWorkersDev: false,
};
