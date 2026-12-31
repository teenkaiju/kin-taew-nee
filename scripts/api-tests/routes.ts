// รายการคำสั่ง API ที่แก้ข้อมูล (POST PUT PATCH DELETE) อ่านจาก worker/index.ts และ worker/routes/ ตามลำดับที่ต่อไว้จริง
import { readFileSync } from "node:fs";

const ROOT = new URL("../../", import.meta.url);
/** ที่จดการเรียกของเทสต์รอบล่าสุด (ไม่อยู่ใน git) */
export const TRACE_DIR = new URL("node_modules/.cache/api-tests/", ROOT);
const read = (p: string) => readFileSync(new URL(p, ROOT), "utf8");

type Found = { method: string; path: string };
const commandsIn = (src: string, name: string): Found[] =>
  [...src.matchAll(new RegExp(`^${name}\\.(post|put|patch|delete)\\(\\s*"([^"]+)"`, "gm"))].map((m) => ({ method: m[1].toUpperCase(), path: m[2] }));

/** ที่อยู่แบบ Hono → regex · รองรับ :id และ :step{a|b} */
const toRegex = (path: string) =>
  new RegExp(
    "^" +
      path
        .split("/")
        .map((s) => /^:\w+(?:\{(.+)\})?$/.exec(s))
        .map((m, i) => (m ? `(?:${m[1] ?? "[^/]+"})` : path.split("/")[i].replace(/[.*+?^${}()|[\]\\]/g, "\\$&")))
        .join("/") +
      "$"
  );

export function listCommands() {
  const index = read("worker/index.ts");
  const from = new Map<string, { file: string; name: string | null }>();
  for (const [, names, file] of index.matchAll(/^import (.+?) from "\.\/(routes\/[\w-]+\.ts)";/gm)) {
    const named = /\{(.+)\}/.exec(names)?.[1] ?? "";
    const main = names
      .replace(/\{.+\}/, "")
      .replace(/,/g, "")
      .trim();
    if (main) from.set(main, { file, name: null });
    for (const n of named.split(",").map((x) => x.trim())) if (n) from.set(n, { file, name: n });
  }
  const out: (Found & { file: string })[] = commandsIn(index, "app").map((r) => ({ ...r, file: "index.ts" }));
  for (const [, prefix, v] of index.matchAll(/^app\.route\("([^"]+)", (\w+)\);/gm)) {
    const at = from.get(v);
    if (!at) throw new Error(`หาไฟล์ของ ${v} ใน worker/index.ts ไม่เจอ`);
    const src = read(`worker/${at.file}`);
    const name = at.name ?? /^export default (\w+);/m.exec(src)?.[1];
    if (!name) throw new Error(`worker/${at.file} ไม่มี export default แบบที่อ่านได้`);
    for (const r of commandsIn(src, name))
      out.push({ method: r.method, path: (prefix === "/" ? "" : prefix) + (r.path === "/" ? "" : r.path), file: at.file.slice("routes/".length) });
  }
  const files = new Set([...from.values()].map((x) => x.file));
  const written = [index, ...[...files].map((f) => read(`worker/${f}`))].join("\n").match(/^\w+\.(?:post|put|patch|delete)\(/gm)?.length ?? 0;
  if (written !== out.length) throw new Error(`อ่านคำสั่ง API ได้ ${out.length} จาก ${written} คำสั่ง: ตรวจ scripts/api-tests/routes.ts`);
  return out.map((r) => ({ ...r, key: `${r.method} ${r.path}`, re: toRegex("/api" + r.path) }));
}
