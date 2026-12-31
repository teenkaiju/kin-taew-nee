/**
 * รูปแบบคำตอบของ API: แปลง JSON เป็นรายการ "ช่อง: ชนิด" แล้วเทียบกับที่จดไว้ใน tests/shapes/
 * แอปรุ่นเก่าในมือถือคนยังอ่านช่องเดิมอยู่ จึงเพิ่มช่องได้ แต่ห้ามลบ เปลี่ยนชื่อ หรือเปลี่ยนชนิด (docs/APP-API.md)
 *
 * ชนิด: string · int · number (มีทศนิยมได้) · bool · object · array · null · missing (บางรายการไม่มีช่องนี้)
 */
export type Shape = Record<string, string>;

const ORDER = ["string", "int", "number", "bool", "object", "array", "null", "missing"];
const typeOf = (v: unknown) => {
  if (v === null || v === undefined) return "null";
  if (Array.isArray(v)) return "array";
  if (typeof v === "number") return Number.isInteger(v) ? "int" : "number";
  return typeof v === "boolean" ? "bool" : typeof v;
};
const join = (types: Iterable<string>) => {
  const s = new Set(types);
  if (s.has("number")) s.delete("int");
  return [...s].sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b)).join("|");
};

/** ออบเจ็กต์ที่ใช้รหัสเป็นชื่อช่อง (เช่น deals[รหัสเมนู]): รวมทุกรหัสเป็น "*" */
const ID = "*";
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const sameKeys = (o: Record<string, unknown>) => (Object.keys(o).length && Object.keys(o).every((k) => UUID.test(k)) ? { [ID]: Object.values(o) } : o);

/** หลายคำตอบของคำสั่งเดียวกัน (เช่น ออเดอร์คนละสถานะ) รวมเป็นรูปแบบเดียว */
export function shapeOf(samples: unknown[]): Shape {
  const out: Shape = {};
  const walk = (values: unknown[], path: string) => {
    if (path) out[path] = join(values.map(typeOf));
    const items = values.filter(Array.isArray).flat();
    if (items.length) walk(items, `${path}[]`);
    const objects = values.filter((v): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v)).map(sameKeys);
    if (objects.length && objects.every((o) => ID in o && Object.keys(o).length === 1))
      return walk(
        objects.flatMap((o) => o[ID] as unknown[]),
        `${path}.*`
      );
    for (const key of [...new Set(objects.flatMap((o) => Object.keys(o)))].sort()) {
      const child = path ? `${path}.${key}` : key;
      walk(
        objects.filter((o) => key in o).map((o) => o[key]),
        child
      );
      if (objects.some((o) => !(key in o))) out[child] = join([...out[child]!.split("|"), "missing"]);
    }
  };
  walk(samples, "");
  return out;
}

/** สิ่งที่ทำให้แอปรุ่นเก่าพัง และช่องใหม่ที่ยังไม่ได้จด */
export function compareShape(saved: Shape, now: Shape): { broken: string[]; added: string[] } {
  const broken: string[] = [];
  const added: string[] = [];
  for (const [path, was] of Object.entries(saved)) {
    const is = now[path];
    const old = was.split("|");
    if (is === undefined) {
      if (!old.includes("missing")) broken.push(`${path}: หายไป (เดิม ${was})`);
      continue;
    }
    // เดิมว่างเสมอ (null) แล้วเริ่มมีค่า = เหมือนเพิ่มช่อง
    if (was === "null" && is !== "null") {
      added.push(path);
      continue;
    }
    const extra = is.split("|").filter((t) => !old.includes(t) && !(t === "int" && old.includes("number")));
    if (extra.length) broken.push(`${path}: เปลี่ยนชนิดจาก ${was} เป็น ${is}`);
  }
  for (const path of Object.keys(now)) if (!(path in saved)) added.push(path);
  return { broken, added };
}

/** จดช่องใหม่เพิ่ม · ของเดิมไม่แตะ จะลบหรือเปลี่ยนต้องแก้ไฟล์เองหลังเจ้าของตกลง */
export function addToShape(saved: Shape, now: Shape): Shape {
  const out = { ...saved };
  for (const p of compareShape(saved, now).added) out[p] = now[p]!;
  return Object.fromEntries(Object.entries(out).sort(([a], [b]) => (a < b ? -1 : 1)));
}
