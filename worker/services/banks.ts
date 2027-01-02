import type { Env } from "../types.ts";
import { BANKS, PAY_MARKS, type PayMark } from "../../shared/banks.ts";
import { imageUrl } from "./shops.ts";

type Edit = { code: string; name: string | null; logo_key: string | null; updated_at: number };
export const bankEdits = async (env: Env) => new Map((await env.DB.prepare("SELECT * FROM bank_edits").all<Edit>()).results.map((r) => [r.code, r]));

/** รายชื่อธนาคาร ลิงก์โลโก้ และเครื่องหมายบนกรอบ QR · แอปจำไว้ในเครื่อง ใช้ได้ตอนเน็ตช้า */
export async function bankList(env: Env) {
  const edits = await bankEdits(env);
  const logo = (code: string) => imageUrl(edits.get(code)?.logo_key);
  return {
    banks: BANKS.map((b) => ({ ...b, name: edits.get(b.code)?.name || b.name, logo_url: logo(b.code) })),
    marks: Object.fromEntries(Object.keys(PAY_MARKS).map((k) => [k, logo(k)])) as Record<PayMark, string | null>,
    updated_at: Math.max(0, ...[...edits.values()].map((e) => e.updated_at)),
  };
}
