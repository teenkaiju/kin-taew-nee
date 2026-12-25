/**
 * เมนูกลาง: หมวดอาหารที่ลูกค้าเลือกในหน้าแรก กับคำที่ใช้จับชื่อเมนูของร้านเข้าหมวด (เทียบคำ ไม่ใช้ AI)
 * ที่เดียวใช้ทั้งหน้าแรก ค้นหา จับฉลาก และหน้าเพิ่มเมนูของร้าน · เพิ่มคำที่นี่แล้วทุกแอปได้พร้อมกัน
 * "ชื่อหลัก=คำอื่น|คำอื่น" · คำที่ยาวกว่าชนะ (ข้าวมันไก่ทอด = ข้าวมันไก่ ไม่ใช่ของทอด)
 */
const RAW = {
  ข้าวมันไก่: "ข้าวมันไก่=chicken rice|khao man gai|ข้าวมันไก่สิงคโปร์|ข้าวมันไก่ไหหลำ",
  ข้าวราด:
    "ข้าวขาหมู=ขาหมู|คากิ,ข้าวหมูแดง=หมูแดง,ข้าวหมูกรอบ,ข้าวหน้าเป็ด=เป็ดย่าง,ข้าวแกง=ข้าวราดแกง|แกงเขียวหวาน|พะแนง|มัสมั่น,ข้าวหน้าเนื้อ=กิวด้ง|gyudon,ข้าวแกงกะหรี่=curry rice|แกงกะหรี่",
  ก๋วยเตี๋ยว: "ก๋วยเตี๋ยว,ก๋วยเตี๋ยวเรือ=boat noodle,บะหมี่=เกี๊ยว|หมี่,เย็นตาโฟ,เกาเหลา,ราดหน้า,ผัดซีอิ๊ว=pad see ew,ผัดไทย=pad thai,ราเมง=ราเมน|ramen,สุกี้=suki,ก๋วยจั๊บ,ขนมจีน,มาม่า",
  ตามสั่ง:
    "กะเพรา=กระเพรา|ผัดกะเพรา|kaprao|krapao|pad krapow|basil,ข้าวผัด=fried rice,พริกแกง=ผัดพริกแกง,ไข่เจียว=omelette,กระเทียม=ทอดกระเทียม,คะน้าหมูกรอบ=คะน้า,ผัดผัก,ต้มยำ=tom yum,ต้มจืด=แกงจืด,ข้าวต้ม=โจ๊ก",
  อีสาน: "ส้มตำ=ตำไทย|ตำลาว|ตำปู|ตำแตง|ตำถั่ว|ตำซั่ว|somtam|som tum|papaya salad,ลาบ=larb,น้ำตกหมู=น้ำตกคอหมู,ไก่ย่าง=grilled chicken,คอหมูย่าง,ข้าวเหนียว=sticky rice,จิ้มจุ่ม,ต้มแซ่บ",
  "ชานม กาแฟ":
    "ชานมไข่มุก=ชาไข่มุก|bubble tea|boba,ชานม=milk tea,ชาไทย=ชาเย็น|thai tea,ชาเขียว=มัทฉะ|matcha|green tea,ชามะนาว=lemon tea,กาแฟ=coffee|ลาเต้|latte|อเมริกาโน่|americano|เอสเปรสโซ|คาปูชิโน่,โกโก้=cocoa,นมสด=นมชมพู|milk,น้ำผลไม้ปั่น=สมูทตี้|smoothie|น้ำปั่น,น้ำเปล่า=water,น้ำเก๊กฮวย=เก๊กฮวย,น้ำอัดลม=โค้ก|เป๊ปซี่|coke",
  ของหวาน: "บิงซู=bingsu,ไอศกรีม=ไอติม|ice cream,บัวลอย,เค้ก=cake,ขนมปัง=โทสต์|toast,เฉาก๊วย,ข้าวเหนียวมะม่วง=mango sticky rice,ลอดช่อง,เครป=crepe,วาฟเฟิล=waffle,โรตี=roti",
  ของทานเล่น:
    "ไก่ทอด=fried chicken,ลูกชิ้น=ลูกชิ้นทอด|ลูกชิ้นปิ้ง|meatball,เฟรนช์ฟรายส์=เฟรนฟราย|french fries,หมูปิ้ง,ไส้กรอก=sausage,กากหมู,เกี๊ยวทอด,ทาโกยากิ=takoyaki,แซนด์วิช=sandwich",
} as const;

export type FoodGroup = keyof typeof RAW;
export type Dish = { name: string; group: FoodGroup; words: string[] };
export const FOOD_GROUPS = Object.keys(RAW) as FoodGroup[];
/** หน้าแรกให้ร้านเลือกเองได้ไม่เกินนี้ */
export const GROUPS_MAX = 3;
/** ค่าที่ร้านเลือกเอง (JSON ในฐานข้อมูล หรือที่แอปส่งมา) · ไม่ได้เลือก = null */
export function pickedGroups(v: unknown): FoodGroup[] | null {
  let list = v;
  if (typeof v === "string") {
    try {
      list = JSON.parse(v);
    } catch {
      return null;
    }
  }
  if (!Array.isArray(list)) return null;
  const ok = [...new Set(list)].filter(isFoodGroup).slice(0, GROUPS_MAX);
  return ok.length ? ok : null;
}
/** หมวดของร้านที่ลูกค้าเห็น: ที่ร้านเลือกเอง ไม่ได้เลือกก็จัดจากเมนูจริง */
export const groupsOf = (s: { food_groups?: string | null; cuisine?: string | null }, menus: string[]): FoodGroup[] =>
  pickedGroups(s.food_groups) ?? shopGroups(menus, isFoodGroup(s.cuisine) ? s.cuisine : null);

export const isFoodGroup = (v: unknown): v is FoodGroup => (FOOD_GROUPS as unknown[]).includes(v);

/** คำที่หมายถึงทั้งหมวด */
export const GROUP_WORDS: Partial<Record<FoodGroup, string[]>> = {
  ก๋วยเตี๋ยว: ["เส้น", "noodle", "noodles"],
  อีสาน: ["isan", "อาหารอีสาน", "แซ่บ"],
  "ชานม กาแฟ": ["ชานม", "เครื่องดื่ม", "น้ำ", "คาเฟ่", "drinks", "tea"],
  ของหวาน: ["ขนม", "ขนมหวาน", "dessert"],
  ของทานเล่น: ["ของกินเล่น", "ของทอด", "snack", "snacks"],
  ตามสั่ง: ["อาหารตามสั่ง", "จานเดียว"],
  ข้าวราด: ["ข้าวราดแกง", "ข้าวแกง"],
};

export const DISH_LIST: Dish[] = FOOD_GROUPS.flatMap((group) =>
  RAW[group].split(",").map((x) => {
    const [name, also] = x.split("=");
    return { name, group, words: [name, ...(also ? also.split("|") : [])] };
  })
);

const flat = (s: string) => s.replace(/\s+/g, "").toLowerCase().replaceAll("กระเพรา", "กะเพรา");
const BY_LENGTH = DISH_LIST.flatMap((d) => d.words.map((w) => ({ w: flat(w), d }))).sort((a, b) => b.w.length - a.w.length);

/** ชื่อเมนูของร้าน → เมนูกลาง (null = ไม่รู้จัก ให้ร้านเลือกเอง) */
export function dishOf(menu: string): Dish | null {
  const text = flat(menu);
  return BY_LENGTH.find((x) => text.includes(x.w))?.d ?? null;
}

/**
 * หมวดของร้าน คิดจากเมนูจริง: มีเมนูในหมวดนั้นตั้งแต่ 2 รายการ หรือเกิน 1 ใน 5 ของร้าน · เรียงตามจำนวน
 * main = หมวดที่ร้านเลือกเอง (ถ้ามี) ขึ้นก่อนเสมอ · เครื่องดื่มของร้านข้าวไม่ทำให้ร้านกลายเป็นร้านชานม
 */
export function shopGroups(menus: string[], main?: FoodGroup | null): FoodGroup[] {
  const n = new Map<FoodGroup, number>();
  for (const m of menus) {
    const g = dishOf(m)?.group;
    if (g) n.set(g, (n.get(g) ?? 0) + 1);
  }
  const top = Math.max(0, ...n.values());
  const out = [...n]
    .filter(([g, k]) => (k >= 2 || k / menus.length > 0.2) && (g !== "ชานม กาแฟ" || k === top))
    .sort((a, b) => b[1] - a[1])
    .map(([g]) => g);
  return main ? [main, ...out.filter((g) => g !== main)] : out;
}
