import { Hono } from "hono";
import type { AppEnv } from "../types.ts";
import { now, requireAdmin, requireUser } from "../services/auth.ts";
import { bankEdits, bankList } from "../services/banks.ts";
import { deleteImage, putSlip, readImageUpload } from "../services/storage.ts";
import { BANKS, isBank, PAY_MARKS } from "../../shared/banks.ts";

/** แอดมิน: ชื่อและโลโก้ธนาคาร กับเครื่องหมายบนกรอบ QR · ทุกแอปเห็นโดยไม่ต้องอัปเดตแอป */
const admin = new Hono<AppEnv>();
admin.use("/banks", requireUser, requireAdmin);
admin.use("/banks/*", requireUser, requireAdmin);

const known = (code: string) => isBank(code) || code in PAY_MARKS;
const nameOf = (code: string) => BANKS.find((b) => b.code === code)?.name ?? PAY_MARKS[code as keyof typeof PAY_MARKS] ?? code;

admin.get("/banks", async (c) => {
  const edits = await bankEdits(c.env);
  return c.json({ ...(await bankList(c.env)), renamed: [...edits.values()].filter((e) => e.name).map((e) => e.code) });
});

admin.put("/banks/:code", async (c) => {
  const code = c.req.param("code");
  if (!isBank(code)) return c.json({ error: "ไม่พบธนาคารนี้" }, 404);
  const b = await c.req.json<{ name?: unknown }>().catch(() => ({ name: null }));
  const name = typeof b.name === "string" ? b.name.replace(/\s+/g, " ").trim().slice(0, 60) : "";
  // ว่างหรือเหมือนเดิม = กลับไปใช้ชื่อตั้งต้น
  const own = name && name !== nameOf(code) ? name : null;
  await c.env.DB.prepare("INSERT INTO bank_edits (code, name, updated_at) VALUES (?1, ?2, ?3) ON CONFLICT(code) DO UPDATE SET name = ?2, updated_at = ?3")
    .bind(code, own, now())
    .run();
  c.set("audit", { target_type: "other", target_id: code, detail: `แก้ชื่อธนาคาร ${nameOf(code)} เป็น ${own ?? "ชื่อตั้งต้น"}` });
  return c.json(await bankList(c.env));
});

async function setLogo(c: { env: AppEnv["Bindings"] }, code: string, key: string | null) {
  const old = (await bankEdits(c.env)).get(code)?.logo_key;
  await c.env.DB.prepare(
    "INSERT INTO bank_edits (code, logo_key, updated_at) VALUES (?1, ?2, ?3) ON CONFLICT(code) DO UPDATE SET logo_key = ?2, updated_at = ?3"
  )
    .bind(code, key, now())
    .run();
  if (old && old !== key) await deleteImage(c.env, old);
}

admin.post("/banks/:code/logo", async (c) => {
  const code = c.req.param("code");
  if (!known(code)) return c.json({ error: "ไม่พบธนาคารนี้" }, 404);
  const img = await readImageUpload(c, 512 * 1024);
  if ("error" in img) return c.json({ error: img.error === "รูปใหญ่เกินไป" ? "โลโก้ต้องไม่เกิน 512 KB" : img.error }, 400);
  const key = `images/banks/${code}-${img.hash.slice(0, 16)}.${img.type.split("/")[1]}`;
  await putSlip(c.env, key, img.buf, img.type);
  await setLogo(c, code, key);
  c.set("audit", { target_type: "other", target_id: code, detail: `เปลี่ยนโลโก้ ${nameOf(code)}` });
  return c.json(await bankList(c.env));
});

admin.delete("/banks/:code/logo", async (c) => {
  const code = c.req.param("code");
  if (!known(code)) return c.json({ error: "ไม่พบธนาคารนี้" }, 404);
  await setLogo(c, code, null);
  c.set("audit", { target_type: "other", target_id: code, detail: `เอาโลโก้ ${nameOf(code)} ออก` });
  return c.json(await bankList(c.env));
});

export default admin;
