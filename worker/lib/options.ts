/** ตัวเลือกเมนู: กลุ่ม (เช่น ขนาด, เพิ่มเติม) แต่ละกลุ่มมีตัวเลือก + ราคาเพิ่ม (สตางค์) */
export type OptChoice = { id: string; name: string; price: number };
export type OptGroup = { id: string; name: string; min: number; max: number; choices: OptChoice[] };

export const CUISINES = ["ข้าวมันไก่", "ก๋วยเตี๋ยว", "ตามสั่ง", "ชานม กาแฟ", "ของหวาน", "ของทานเล่น", "อื่นๆ"] as const;

const sid = (v: unknown) => (typeof v === "string" && /^[A-Za-z0-9_-]{1,24}$/.test(v) ? v : null);
const name = (v: unknown, n = 40) => (typeof v === "string" ? v.trim().slice(0, n) : "");

/** ตรวจ/ทำความสะอาดตัวเลือกที่ร้านส่งมา; คืน null ถ้าไม่ถูกต้อง */
export function cleanOptions(raw: unknown): OptGroup[] | null {
  if (raw == null) return [];
  if (!Array.isArray(raw) || raw.length > 8) return null;
  const out: OptGroup[] = [];
  const seen = new Set<string>();
  for (const g of raw as Record<string, unknown>[]) {
    const id = sid(g?.id);
    const gname = name(g?.name);
    if (!id || !gname || seen.has(id) || !Array.isArray(g.choices) || !g.choices.length || g.choices.length > 20) return null;
    seen.add(id);
    const choices: OptChoice[] = [];
    const cseen = new Set<string>();
    for (const ch of g.choices as Record<string, unknown>[]) {
      const cid = sid(ch?.id);
      const cname = name(ch?.name);
      const price = Math.round(Number(ch?.price ?? 0));
      if (!cid || !cname || cseen.has(cid) || !Number.isInteger(price) || price < 0 || price > 1_000_000) return null;
      cseen.add(cid);
      choices.push({ id: cid, name: cname, price });
    }
    const min = Math.max(0, Math.min(Math.round(Number(g.min ?? 0)) || 0, choices.length));
    const max = Math.max(min || 1, Math.min(Math.round(Number(g.max ?? 1)) || 1, choices.length));
    out.push({ id, name: gname, min, max, choices });
  }
  return out;
}

export function parseOptions(json: string | null | undefined): OptGroup[] {
  try {
    return cleanOptions(JSON.parse(json || "[]")) ?? [];
  } catch {
    return [];
  }
}

/** คิดราคาเพิ่มจากตัวเลือก; selected = รายการ "groupId:choiceId" */
export function priceSelection(groups: OptGroup[], selected: string[] = []) {
  const picks = new Map<string, Set<string>>();
  for (const s of selected) {
    const [g, ch] = String(s).split(":");
    if (!picks.has(g)) picks.set(g, new Set());
    picks.get(g)!.add(ch);
  }
  for (const g of picks.keys()) if (!groups.some((x) => x.id === g)) return { error: "ตัวเลือกไม่ถูกต้อง" } as const;
  let extra = 0;
  const parts: string[] = [];
  for (const g of groups) {
    const chosen = picks.get(g.id) ?? new Set<string>();
    for (const ch of chosen) if (!g.choices.some((c) => c.id === ch)) return { error: "ตัวเลือกไม่ถูกต้อง" } as const;
    if (chosen.size < g.min) return { error: `กรุณาเลือก${g.name}` } as const;
    if (chosen.size > g.max) return { error: `${g.name} เลือกได้ไม่เกิน ${g.max}` } as const;
    for (const c of g.choices) if (chosen.has(c.id)) (extra += c.price), parts.push(c.name);
  }
  return { extra, text: parts.join(", ") || null } as const;
}
