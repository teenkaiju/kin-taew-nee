/** หน้าล่าสุดก่อนเปิดฟอร์มแจ้งปัญหา (จำในแท็บนี้เท่านั้น) · รหัสในที่อยู่ถูกตัดออก เหลือชื่อหน้า */
const SKIP = /^\/(account|report|chat\/team|shop\/(support|chat|more))(\/|$)/;
let page = "/";
export const pageName = (path: string) =>
  path
    .split("/")
    .map((s) => (/\d|[A-Z]/.test(s) || s.length > 16 ? "…" : s))
    .join("/") || "/";
export const notePage = (path: string) => {
  if (!SKIP.test(path)) page = pageName(path);
};
export const lastPage = () => page;
