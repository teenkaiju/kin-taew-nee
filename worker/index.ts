import { Hono } from "hono";
import type { AppEnv } from "./types.ts";
import { loadUser } from "./services/auth.ts";
import authRoutes from "./routes/auth.ts";
import customerRoutes from "./routes/customer.ts";
import shopRoutes from "./routes/shop.ts";
import adminRoutes from "./routes/admin.ts";
import adminBillingRoutes from "./routes/admin-billing.ts";
import shopBillingRoutes from "./routes/shop-billing.ts";
import adsRoutes from "./routes/ads.ts";
import { runDailyBilling } from "./services/billing.ts";
import type { Env } from "./types.ts";

const app = new Hono<AppEnv>().basePath("/api");

app.use("*", loadUser);

// กัน CSRF แบบง่าย: คำขอที่เปลี่ยนข้อมูลต้องมาจาก origin เดียวกัน
app.use("*", async (c, next) => {
  if (!["GET", "HEAD", "OPTIONS"].includes(c.req.method)) {
    const origin = c.req.header("Origin");
    if (origin && origin !== new URL(c.req.url).origin) return c.json({ error: "origin ไม่ถูกต้อง" }, 403);
  }
  await next();
});

app.get("/me", async (c) => {
  const user = c.var.user;
  if (!user) return c.json({ user: null, shop: null });
  const shop = await c.env.DB.prepare("SELECT id, name, status, is_open FROM shops WHERE owner_id = ? LIMIT 1").bind(user.id).first();
  return c.json({
    user: { id: user.id, email: user.email, name: user.name, avatar_url: user.avatar_url, role: user.role },
    shop,
  });
});

app.route("/auth", authRoutes);
app.route("/", customerRoutes);
app.route("/", adsRoutes);
app.route("/shop", shopRoutes);
app.route("/shop", shopBillingRoutes);
app.route("/admin", adminRoutes);
app.route("/admin", adminBillingRoutes);

app.notFound((c) => c.json({ error: "ไม่พบ API" }, 404));
app.onError((err, c) => {
  console.error(err);
  return c.json({ error: "ระบบขัดข้อง ลองใหม่อีกครั้ง" }, 500);
});

export default {
  fetch: app.fetch,
  /** cron รายวัน (ดู wrangler.jsonc): ออกบิลค่าแพลตฟอร์มเดือนก่อน + เก็บเงินบิลค้าง */
  async scheduled(_event: ScheduledController, env: Env, ctx: ExecutionContext) {
    ctx.waitUntil(runDailyBilling(env).then((r) => console.log("billing", JSON.stringify(r))));
  },
} satisfies ExportedHandler<Env>;
