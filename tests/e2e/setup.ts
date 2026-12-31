/** เข้าสู่ระบบครั้งเดียวต่อบทบาท แล้วเก็บไว้ใช้ทุกเทสต์ (บัญชีทดลองของหลังบ้านจำลอง รหัสเปิดเผยอยู่แล้ว) */
import { request } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
import { AUTH_DIR, authFile, BASE, type Role } from "./helpers.ts";

const ACCOUNT: Record<Role, object> = {
  customer: { as: "customer", email: "1234", password: "1234" },
  shop: { as: "shop", email: "shop1", password: "1234" },
  admin: { as: "admin", email: "1234", password: "1234" },
};

export default async function setup() {
  mkdirSync(AUTH_DIR, { recursive: true });
  for (const role of Object.keys(ACCOUNT) as Role[]) {
    const api = await request.newContext({ baseURL: BASE, extraHTTPHeaders: { Origin: BASE } });
    const res = await api.post("/api/auth/demo", { data: ACCOUNT[role] });
    if (!res.ok()) throw new Error(`เข้าเป็น ${role} ไม่ได้: ${res.status()} ${await res.text()}`);
    const state = await api.storageState();
    // เคยเห็นหน้าต้อนรับแล้ว
    state.origins = [{ origin: BASE, localStorage: [{ name: "ktn.welcome", value: "1" }] }];
    writeFileSync(authFile(role), JSON.stringify(state));
    await api.dispose();
  }
}
