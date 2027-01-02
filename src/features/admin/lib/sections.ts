/** หมวดของเว็บแอดมิน (แคนวาส "แบบใหม่ ทุกหน้า"): แถบซ้าย 7 หมวด หน้าย่อยเป็นแท็บ · ชื่อเป็นคีย์ภาษาไทย แปลตอนวาด */
export type AdminTab = readonly [href: string, label: string];
export type AdminSection = {
  id: string;
  label: string;
  icon: string;
  tabs: readonly AdminTab[];
  /** หน้ารายละเอียดที่นับว่าอยู่หมวดนี้ */
  under?: readonly string[];
  /** อยู่บนแถบล่างของมือถือ */
  bar?: boolean;
};

export const SECTIONS: readonly AdminSection[] = [
  {
    id: "today",
    label: "วันนี้",
    icon: "today",
    bar: true,
    tabs: [
      ["/admin", "งานที่รอ"],
      ["/admin/done", "จบแล้ว"],
      ["/admin/numbers", "ผู้ใช้และร้าน"],
    ],
  },
  { id: "chat", label: "แชท", icon: "chat", bar: true, tabs: [["/admin/support", "แชท"]] },
  {
    id: "shops",
    label: "ร้านค้า",
    icon: "shop",
    bar: true,
    under: ["/admin/shop/", "/admin/help/"],
    tabs: [
      ["/admin/all-shops", "ร้านทั้งหมด"],
      ["/admin/shops", "ขอเปิดร้าน"],
      ["/admin/reviews", "รีวิว"],
    ],
  },
  {
    id: "people",
    label: "ลูกค้า",
    icon: "user",
    bar: true,
    under: ["/admin/disputes/", "/admin/problems/"],
    tabs: [
      ["/admin/users", "ลูกค้า"],
      ["/admin/orders", "ค้นหาออเดอร์"],
      ["/admin/disputes", "เรื่องร้องเรียน"],
      ["/admin/problems", "ร้านไม่ตอบ"],
    ],
  },
  {
    id: "money",
    label: "เงิน",
    icon: "money",
    under: ["/admin/token-promo", "/admin/bill/", "/admin/ad/", "/admin/code/"],
    tabs: [
      ["/admin/money", "ภาพรวม"],
      ["/admin/billing", "ค่าบริการ"],
      ["/admin/topups", "Token"],
      ["/admin/codes", "โค้ด"],
      ["/admin/invite", "ชวนเพื่อน"],
      ["/admin/banners", "โฆษณา"],
      ["/admin/payback", "โอนคืนร้าน"],
      ["/admin/slips", "ตรวจสลิป"],
    ],
  },
  {
    id: "news",
    label: "ข่าวสาร",
    icon: "news",
    under: ["/admin/posts/", "/admin/popups/", "/admin/groups/"],
    tabs: [
      ["/admin/posts", "ข่าวบนเว็บกลาง"],
      ["/admin/broadcast", "ส่งข้อความ"],
      ["/admin/popups", "หน้าต่างตอนเปิดแอป"],
      ["/admin/pin", "แถบปักหมุด"],
      ["/admin/groups", "ชุดการ์ด"],
    ],
  },
  {
    id: "settings",
    label: "ตั้งค่า",
    icon: "gear",
    tabs: [
      ["/admin/settings", "บัญชีและการคิดเงิน"],
      ["/admin/banks", "ธนาคารและกรอบ QR"],
      ["/admin/system", "ระบบ"],
      ["/admin/places", "สถานที่"],
      ["/admin/admins", "ทีมแอดมิน"],
      ["/admin/alerts", "แจ้งเตือนของฉัน"],
      ["/admin/audit", "ประวัติการทำงาน"],
    ],
  },
];

/** คำอื่นที่คนอาจพิมพ์หาหน้านี้ (ใช้ในหน้าค้นหา) */
export const PAGE_WORDS: Record<string, string> = {
  "/admin": "งาน ภาพรวม ต้องจัดการ",
  "/admin/numbers": "ตัวเลข สถิติ ออเดอร์ ออนไลน์ คนใช้งาน กราฟ",
  "/admin/support": "ซัพพอร์ต ข้อความ เคส",
  "/admin/shops": "อนุมัติร้าน สมัคร",
  "/admin/all-shops": "ซ่อน ระงับร้าน ให้ฟรี",
  "/admin/users": "ผู้ใช้ ธง ระงับบัญชี",
  "/admin/orders": "รหัสออเดอร์",
  "/admin/disputes": "ข้อพิพาท เงินคืน ไม่ได้รับเงิน รีวิว แจ้งแชท",
  "/admin/problems": "24 ชม. ร้านเงียบ",
  "/admin/billing": "บิล ค่าแพลตฟอร์ม เตือนร้าน",
  "/admin/topups": "สลิป token ส่วนลด โปร ปรับ token",
  "/admin/codes": "ส่วนลด โค้ดเปิดร้าน ใช้ฟรี",
  "/admin/invite": "แนะนำเพื่อน ร้านชวนร้าน",
  "/admin/banners": "แบนเนอร์ ราคา คนเห็น สถิติ การ์ด",
  "/admin/money": "รายได้ กราฟ csv เงินเข้า",
  "/admin/reviews": "ดาว ตอบรีวิว ลบรีวิว ซ่อน คำหยาบ",
  "/admin/payback": "คืนส่วนลด",
  "/admin/posts": "โพสต์ บทความ",
  "/admin/popups": "ป๊อปอัป โปรโมชัน โฆษณา แบนเนอร์ลอย",
  "/admin/pin": "ประกาศ ด่วน แจ้งร้าน หน้าแรก",
  "/admin/groups": "การ์ดลัด หน้าแรก ส่งฟรี ร้านเปิดใหม่ จัดหน้าแรก",
  "/admin/broadcast": "ประกาศ แจ้งเตือนทุกคน",
  "/admin/settings": "พร้อมเพย์ บัญชีรับเงิน เปิดระบบคิดเงิน ผู้ออกบิล ผ่อนผัน",
  "/admin/banks": "โลโก้ พร้อมเพย์ ชื่อธนาคาร",
  "/admin/system": "สถานะ google push ปิดปรับปรุง",
  "/admin/places": "มจพ. ตึก หอ",
  "/admin/admins": "สิทธิ์ เพิ่มแอดมิน",
  "/admin/alerts": "push แจ้งเตือน",
  "/admin/audit": "บันทึก ใครทำอะไร",
};
