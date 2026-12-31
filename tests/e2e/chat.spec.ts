import { DESK, expect, photoFile, placeAndPay, test } from "./helpers.ts";

test("แชท: ข้อความและรูปถึงอีกฝั่งทันทีทั้งสองทาง", async ({ open }) => {
  const customer = await open("customer");
  const shop = await open("shop", { viewport: DESK });
  const { id } = await placeAndPay(customer);
  await customer.goto(`/chat/${id}`);
  await shop.goto(`/shop/chat?chat=${id}`);
  const toShop = customer.getByPlaceholder("พิมพ์ข้อความถึงร้าน");
  const toCustomer = shop.getByPlaceholder("พิมพ์ข้อความถึงลูกค้า");
  await expect(toShop).toBeVisible();
  await expect(toCustomer).toBeVisible();

  const hello = `ขอไม่หวาน ${id.slice(-5)}`;
  await toShop.fill(hello);
  await customer.getByRole("button", { name: "ส่งข้อความ" }).click();
  await expect(shop.getByText(hello).last()).toBeVisible();

  const reply = `ได้เลย ${id.slice(-5)}`;
  await toCustomer.fill(reply);
  await shop.getByRole("button", { name: "ส่งข้อความ" }).click();
  await expect(customer.getByText(reply).last()).toBeVisible();

  for (const [from, to] of [
    [customer, shop],
    [shop, customer],
  ] as const) {
    const photos = to.locator('img[src*="/messages/"], img[src*="photo"]');
    // รูปของตัวเองที่เพิ่งส่งต้องขึ้นจากหลังบ้านก่อน จึงนับได้ตรง
    await expect(to.locator('img[src^="blob:"]')).toHaveCount(0);
    const before = await photos.count();
    await from.locator('form input[type="file"]').first().setInputFiles(photoFile());
    // ดูก่อนส่ง แล้วกดส่ง
    const pick = from.getByRole("dialog", { name: "ส่ง 1 รูป" });
    await pick.getByRole("button", { name: "ส่ง", exact: true }).click();
    await expect(pick).toBeHidden();
    await expect(photos).toHaveCount(before + 1);
  }
});
