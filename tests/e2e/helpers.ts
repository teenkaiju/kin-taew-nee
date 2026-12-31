import { expect, test as base, type Browser, type BrowserContextOptions, type Page } from "@playwright/test";
import { join } from "node:path";
import { deflateSync, crc32 } from "node:zlib";
import { encode } from "uqr";
import { crc16, tlv } from "../../worker/lib/emv.ts";
import { bkkDate } from "../../shared/slip.ts";

export const BASE = "http://localhost:8787";
export type Role = "customer" | "shop" | "admin";
export const AUTH_DIR = join(import.meta.dirname, ".auth");
export const authFile = (role: Role) => join(AUTH_DIR, `${role}.json`);

export const PHONE = { width: 390, height: 844 };
export const DESK = { width: 1440, height: 900 };

/** เปิดหน้าต่างใหม่ในบทบาทนี้ · ไม่ผ่านเมื่อไรพิมพ์สิ่งที่อยู่บนจอทุกหน้าต่างลง log (อ่านได้โดยไม่ต้องโหลดภาพ) */
export type Open = (role: Role | null, options?: BrowserContextOptions) => Promise<Page>;
export const test = base.extend<{ open: Open }>({
  open: async ({ browser }: { browser: Browser }, use, info) => {
    const pages: [string, Page][] = [];
    await use(async (role, options = {}) => {
      const context = await browser.newContext({
        viewport: PHONE,
        ...(role ? { storageState: authFile(role) } : {}),
        ...options,
      });
      const page = await context.newPage();
      pages.push([role ?? "ยังไม่เข้าสู่ระบบ", page]);
      return page;
    });
    for (const [who, page] of pages) {
      if (info.status !== info.expectedStatus && !page.isClosed()) {
        const seen = await page
          .locator("body")
          .ariaSnapshot({ timeout: 5000 })
          .catch((e) => String(e));
        console.log(`--- ${info.title} · จอของ ${who} · ${page.url()}\n${seen.slice(0, 6000)}`);
      }
      await page.context().close();
    }
  },
});
export { expect };

// ---------- สลิปตัวอย่าง (QR สมมติ ไม่ใช่สลิปจริง) ----------
function png(size: number, dark: (x: number, y: number) => boolean) {
  const chunk = (type: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0);
    body.copy(out, 4);
    out.writeUInt32BE(crc32(body), body.length + 4);
    return out;
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(size, 0);
  head.writeUInt32BE(size, 4);
  head.set([8, 0, 0, 0, 0], 8); // 8 บิต ขาวดำ
  const raw = Buffer.alloc((size + 1) * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) raw[y * (size + 1) + 1 + x] = dark(x, y) ? 0 : 255;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", head), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}
let slips = 0;
/** รูปสลิปที่มี QR อ้างอิงของวันนี้ ไม่ซ้ำกันทุกครั้ง */
export function slipFile() {
  const tail = `E2E${Date.now().toString(36)}${process.pid}${slips++}`.toUpperCase().padEnd(17, "X").slice(-17);
  const ref = bkkDate(Math.floor(Date.now() / 1000)).replace(/-/g, "") + tail;
  const body = tlv("00", tlv("00", "000001") + tlv("01", "014") + tlv("02", ref)) + tlv("51", "TH") + "9104";
  const qr = encode(body + crc16(body), { ecc: "M", border: 4 });
  const cell = 10;
  return { name: "slip.png", mimeType: "image/png", buffer: png(qr.size * cell, (x, y) => qr.data[Math.floor(y / cell)]![Math.floor(x / cell)]!) };
}
/** รูปธรรมดาไว้ส่งในแชท */
export const photoFile = () => ({ name: "photo.png", mimeType: "image/png", buffer: png(64, (x, y) => (x + y) % 16 < 8) });

// ---------- ขั้นตอนที่ใช้หลายเทสต์ ----------
const SHOP_ID = "demo-shop-1";

/** ลูกค้าเลือกเมนู ใส่ตะกร้า สั่งแบบรับที่ร้าน · คืนเลขออเดอร์ */
export async function placeOrder(page: Page): Promise<{ id: string; code: string }> {
  await page.goto(`/s/${SHOP_ID}`);
  await page.getByRole("button", { name: /^เพิ่ม น้ำเก๊กฮวย/ }).click();
  await page.getByText("ดูตะกร้า").click();
  await page.getByRole("tab", { name: "รับที่ร้าน" }).click();
  await page.getByRole("button", { name: /ไปจ่ายเงิน/ }).click();
  await page.waitForURL(/\/o\/[^/]+$/);
  const id = page.url().split("/").at(-1)!;
  const res = await page.request.get(`/api/orders/${id}`);
  return { id, code: (await res.json()).order.code as string };
}

/** ลูกค้าแนบสลิปตัวอย่างในหน้าจ่ายเงิน */
export async function paySlip(page: Page) {
  await page.locator('input[type="file"]').first().setInputFiles(slipFile());
  await expect(page.getByText(/ส่งสลิปแล้ว|สลิปผ่านแล้ว/).first()).toBeVisible();
}

export async function placeAndPay(page: Page) {
  const order = await placeOrder(page);
  await paySlip(page);
  return order;
}

/** การ์ดของออเดอร์นี้บนบอร์ดร้าน */
export const orderCard = (shop: Page, code: string) => shop.getByRole("article").filter({ hasText: `#${code}` });

/** ร้านตรวจสลิปแล้วกดรับออเดอร์ */
export async function acceptOrder(shop: Page, code: string) {
  const card = orderCard(shop, code);
  const look = card.getByRole("button", { name: "ตรวจสลิป" });
  const accept = shop.getByRole("button", { name: /เริ่มทำ/ });
  await expect(card).toBeVisible();
  await expect(look.or(card.getByRole("button", { name: /เริ่มทำ/ })).first()).toBeVisible();
  if (await look.isVisible()) {
    await look.click();
    await accept.last().click();
  } else await card.getByRole("button", { name: /เริ่มทำ/ }).click();
}
