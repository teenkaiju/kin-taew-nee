/** แชทชุดใหม่ (#210–#216 #229) ทุกขนาดจอ: กดจริงทั้งสองฝั่ง เก็บภาพไว้ดูที่ shots/chat และต้องไม่มีเลื่อนแนวนอน */
import type { Page } from "@playwright/test";
import { acceptOrder, expect, PHONE, orderCard, placeAndPay, test } from "./helpers.ts";

const size = (width: number) => ({ width, height: width < 700 ? 780 : 900 });
const shooter = (width: number) => async (page: Page, name: string) => {
  await page.waitForTimeout(400); // ให้แผ่นเลื่อนเข้าจบก่อน
  await page.screenshot({ path: `shots/chat/${String(width).padStart(4, "0")}-${name}.png` });
  const odd = await page.evaluate(() => {
    const out: string[] = [];
    const name = (e: Element) => `${e.tagName.toLowerCase()}.${String(e.className).slice(0, 30)} "${(e.getAttribute("aria-label") ?? e.textContent ?? "").slice(0, 24)}"`;
    for (const e of document.querySelectorAll<HTMLElement>("body *")) {
      const r = e.getBoundingClientRect();
      if (!r.width || !r.height || r.bottom < 0 || r.top > innerHeight || !/kc-|undo|charge|note/i.test(String(e.className) + String(e.closest("[class*=kc-],[class*=undo]")?.className ?? ""))) continue;
      const c = getComputedStyle(e);
      if (e.tagName === "BUTTON" && (r.height < 43.5 || r.width < 43.5)) out.push(`เล็ก ${Math.round(r.width)}x${Math.round(r.height)} ${name(e)}`);
      if (c.overflowX === "hidden" && c.textOverflow !== "ellipsis" && e.scrollWidth > e.clientWidth + 1 && !e.children.length) out.push(`ตัด ${name(e)}`);
      if (e.tagName === "BUTTON" && e.scrollWidth > e.clientWidth + 1) out.push(`ล้น ${name(e)}`);
      if (r.right > innerWidth + 1 || r.left < -1) out.push(`นอกจอ ${Math.round(r.left)}..${Math.round(r.right)} ${name(e)}`);
    }
    return [...new Set(out)].slice(0, 25);
  });
  console.log(`## ${name} ${width}\n${odd.join("\n")}`);
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(over, `${name} กว้าง ${width} เลื่อนแนวนอนได้`).toBeLessThanOrEqual(0);
};

for (const width of [320, 390, 834, 1440])
  test(`แชทชุดใหม่ กว้าง ${width}`, async ({ open }) => {
    const shot = shooter(width);
    const customer = await open("customer", { viewport: PHONE });
    const shop = await open("shop", { viewport: size(width) });
    // สั่งบนจอมือถือ (จอกว้างใช้ตะกร้าคนละแบบ) แล้วค่อยขยายจอ
    const { id, code } = await placeAndPay(customer);
    await customer.setViewportSize(size(width));

    // รับออเดอร์ผิด: ย้อนกลับก่อนลูกค้ารู้ แล้วรับใหม่
    await shop.goto("/shop");
    await acceptOrder(shop, code);
    await expect(shop.getByText(/แจ้งลูกค้าในอีก/)).toBeVisible();
    await shot(shop, "shop-1-undo-bar");
    await shop.getByRole("button", { name: `ย้อนกลับ #${code}` }).click();
    await expect(shop.getByText(/แจ้งลูกค้าในอีก/)).toHaveCount(0);
    await expect(orderCard(shop, code)).toBeVisible();
    const { order } = await (await customer.request.get(`/api/orders/${id}`)).json();
    expect(order.status).toBe("slip_review");
    await acceptOrder(shop, code);

    // ลูกค้าขอของเพิ่ม ตอบด้วยสติกเกอร์
    await customer.goto(`/chat/${id}`);
    await customer.getByRole("button", { name: "สติกเกอร์", exact: true }).click();
    await shot(customer, "customer-1-stickers");
    await customer.locator(".kc-stickers .grid button").first().click();
    await customer.getByRole("button", { name: "ปิดสติกเกอร์" }).click();
    const ask = `ขอเพิ่มน้ำแข็ง ${id.slice(-4)}`;
    await customer.getByPlaceholder("พิมพ์ข้อความถึงร้าน").fill(ask);
    await customer.getByRole("button", { name: "ส่งข้อความ" }).click();

    // ร้านใส่เป็นหมายเหตุในออเดอร์
    await shop.goto(`/shop/chat?chat=${id}`);
    const said = shop.locator(".kc-list").getByText(ask).last();
    await expect(said).toBeVisible();
    await shot(shop, "shop-2-room");
    await said.hover();
    await shop.getByRole("button", { name: "ตัวเลือกข้อความ" }).last().click();
    await shot(shop, "shop-3-message-menu");
    await shop.getByRole("menuitem", { name: "ใส่ในออเดอร์" }).click();
    await expect(shop.getByRole("button", { name: "ใส่ฟรี" })).toBeVisible();
    await shot(shop, "shop-4-note");
    await shop.getByRole("button", { name: "ใส่ฟรี" }).click();
    await expect(shop.getByText(/^ใส่ในออเดอร์แล้ว/).last()).toBeVisible();

    // เก็บเงินเพิ่มด้วย QR
    await shop.getByRole("button", { name: "เปิดแผงเมนูแชทลูกค้า" }).click();
    await shot(shop, "shop-5-tiles");
    await shop.getByRole("button", { name: "เก็บเงินเพิ่ม" }).click();
    const pad = shop.getByRole("group", { name: "จำนวนเงิน" });
    for (const k of ["3", "5"]) await pad.getByRole("button", { name: k, exact: true }).click();
    await shot(shop, "shop-6-charge-pad");
    await shop.getByRole("button", { name: "ส่ง QR 35฿ ในแชท" }).click();
    await expect(shop.getByText("รอลูกค้าจ่าย")).toBeVisible();
    await shot(shop, "shop-7-charge-card");
    await expect(customer.getByText(/^พร้อมเพย์ของ/)).toBeVisible();
    await customer.getByText(/^พร้อมเพย์ของ/).scrollIntoViewIfNeeded();
    await shot(customer, "customer-2-charge");
    await customer.getByRole("button", { name: "ไม่จ่าย" }).click();
    await shot(customer, "customer-3-decline");
    await customer.getByRole("button", { name: "ไม่จ่ายรายการนี้" }).click();
    await expect(customer.getByText(/^คุณไม่จ่าย/)).toBeVisible();
    await expect(shop.getByText(/^ลูกค้าไม่จ่าย/)).toBeVisible();
    await shot(customer, "customer-4-done");
    await shot(shop, "shop-8-done");
  });
