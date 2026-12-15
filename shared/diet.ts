/** ข้อมูลการกินของลูกค้า (หน้า "ข้อมูลการกิน") · ลูกค้าเลือกเองทุกออเดอร์ว่าจะส่งให้ร้านไหม */

export const ALLERGIES = ["ถั่วลิสง", "อาหารทะเล", "นมวัว", "ไข่", "แป้งสาลี"] as const;
export const SPICE = ["none", "mild", "normal", "hot"] as const;
export const DIETS = ["มังสวิรัติ", "เจ", "ไม่ทานหมู", "ไม่ใส่ผักชี"] as const;

export const SPICE_TEXT: Record<Spice, string> = { none: "ไม่เผ็ด", mild: "เผ็ดน้อย", normal: "เผ็ดปกติ", hot: "เผ็ดมาก" };

export type Spice = (typeof SPICE)[number];
export type Diet = {
  /** แพ้อาหาร: จากรายการ + ที่พิมพ์เอง */
  allergies: string[];
  spice: Spice | null;
  diets: string[];
  /** หมายเหตุอื่น ๆ */
  note: string;
};

export const EMPTY_DIET: Diet = { allergies: [], spice: null, diets: [], note: "" };

const cleanList = (v: unknown, max: number) =>
  Array.isArray(v)
    ? [
        ...new Set(
          v
            .filter((x): x is string => typeof x === "string")
            .map((x) => x.replace(/\s+/g, " ").trim().slice(0, 30))
            .filter(Boolean)
        ),
      ].slice(0, max)
    : [];

/** รับค่าจากแอป/เว็บ → ค่าที่เก็บ */
export function cleanDiet(input: unknown): Diet {
  const o = input && typeof input === "object" ? (input as Record<string, unknown>) : {};
  return {
    allergies: cleanList(o.allergies, 12),
    spice: SPICE.includes(o.spice as Spice) ? (o.spice as Spice) : null,
    diets: cleanList(o.diets, 8),
    note: typeof o.note === "string" ? o.note.replace(/\s+/g, " ").trim().slice(0, 120) : "",
  };
}

export function parseDiet(json: string | null | undefined): Diet {
  if (!json) return { ...EMPTY_DIET };
  try {
    return cleanDiet(JSON.parse(json));
  } catch {
    return { ...EMPTY_DIET };
  }
}

/** ข้อความสั้นที่ร้านเห็นในออเดอร์ · ไม่มีอะไรตั้งไว้ = null */
export function dietNote(d: Diet): string | null {
  const parts: string[] = [];
  if (d.allergies.length) parts.push(`แพ้: ${d.allergies.join(", ")}`);
  if (d.spice) parts.push(SPICE_TEXT[d.spice]);
  if (d.diets.length) parts.push(d.diets.join(", "));
  if (d.note) parts.push(d.note);
  return parts.length ? parts.join(" · ").slice(0, 300) : null;
}
