/**
 * ตัวเลือกเมนูและหมวดอาหาร — ใช้ร่วมกันทั้งฝั่งเซิร์ฟเวอร์ (worker) และแอป (src)
 * ราคาเป็นสตางค์เสมอ
 */

/** หมวดอาหารของร้าน ใช้กรองในหน้าแรก */
export const CUISINES = ["ข้าวมันไก่", "ก๋วยเตี๋ยว", "ตามสั่ง", "ชานม กาแฟ", "ของหวาน", "ของทานเล่น", "อื่นๆ"] as const;
export type Cuisine = (typeof CUISINES)[number];
export const isCuisine = (v: unknown): v is Cuisine => (CUISINES as readonly unknown[]).includes(v);

export type OptChoice = { id: string; name: string; price: number };
/** กลุ่มตัวเลือก เช่น "ขนาด" (min 1, max 1) หรือ "เพิ่มเติม" (min 0, max 3) */
export type OptGroup = { id: string; name: string; min: number; max: number; choices: OptChoice[] };

/** ตัวเลือกที่ลูกค้าเลือก เขียนเป็น "groupId:choiceId" */
export const choiceKey = (groupId: string, choiceId: string) => `${groupId}:${choiceId}`;

/** ราคาเพิ่มรวม + ชื่อตัวเลือกที่เลือก (ไม่ตรวจกฎ ใช้แสดงผล) */
export function describeChoices(groups: OptGroup[] = [], selected: string[]) {
  let extra = 0;
  const names: string[] = [];
  for (const g of groups)
    for (const c of g.choices)
      if (selected.includes(choiceKey(g.id, c.id))) {
        extra += c.price;
        names.push(c.name);
      }
  return { extra, text: names.join(", ") };
}

/** ตรวจกฎการเลือก (บังคับ/สูงสุด) แล้วคิดราคา — ฝั่งเซิร์ฟเวอร์ใช้ตัวนี้เป็นตัวจริง */
export function priceSelection(groups: OptGroup[], selected: string[] = []) {
  const picks = new Map<string, Set<string>>();
  for (const s of selected) {
    const [g, ch] = String(s).split(":");
    if (!picks.has(g)) picks.set(g, new Set());
    picks.get(g)!.add(ch);
  }
  for (const g of picks.keys()) if (!groups.some((x) => x.id === g)) return { error: "ตัวเลือกไม่ถูกต้อง" } as const;
  for (const g of groups) {
    const chosen = picks.get(g.id) ?? new Set<string>();
    for (const ch of chosen) if (!g.choices.some((c) => c.id === ch)) return { error: "ตัวเลือกไม่ถูกต้อง" } as const;
    if (chosen.size < g.min) return { error: `กรุณาเลือก${g.name}` } as const;
    if (chosen.size > g.max) return { error: `${g.name} เลือกได้ไม่เกิน ${g.max}` } as const;
  }
  const { extra, text } = describeChoices(groups, selected);
  return { extra, text: text || null } as const;
}
