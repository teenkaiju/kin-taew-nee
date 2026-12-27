/**
 * หน้าต่างช่วยตั้งค่าร้าน: เว็บร้านค้าตัวจริงเปิดในกรอบของหน้าแอดมิน (/admin/window/<ร้าน>/…)
 * อยู่ในเว็บแอดมินเอง จึงใช้การเข้าสู่ระบบของแอดมิน · เซิร์ฟเวอร์ตรวจสิทธิ์จากหัวข้อคำขอ X-Help-Shop ทุกครั้ง
 */
const RE = /^\/admin\/window\/([^/]+)(\/.*)?$/;

/** รหัสร้านของหน้าต่างนี้ · null = หน้าเว็บปกติ */
export const windowShop = (path: string): string | null => {
  const id = RE.exec(path)?.[1];
  return id ? decodeURIComponent(id) : null;
};
export const windowBase = (shopId: string) => `/admin/window/${encodeURIComponent(shopId)}`;

/** /admin/window/s1/menu → /shop/menu (ที่อยู่ที่โค้ดเว็บร้านเข้าใจ) */
export function fromWindow(path: string): string {
  const m = RE.exec(path);
  return m ? `/shop${m[2] && m[2] !== "/" ? m[2] : ""}` : path;
}

/** /shop/menu?x=1 → /admin/window/s1/menu?x=1 · null = ไม่ใช่หน้าของร้าน (เปิดแท็บใหม่) */
export function toWindow(shopId: string, to: string): string | null {
  const m = /^\/shop(?=$|[/?#])(.*)$/.exec(to);
  return m ? windowBase(shopId) + m[1] : null;
}
