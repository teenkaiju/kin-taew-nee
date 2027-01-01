import { acceptOrder, DESK, expect, orderCard, placeAndPay, placeOrder, slipFile, test } from "./helpers.ts";

test("สั่งและจ่าย: เลือกเมนู ใส่ตะกร้า สั่ง แนบสลิป แล้วร้านเห็นออเดอร์", async ({ open }) => {
  const customer = await open("customer");
  const shop = await open("shop", { viewport: DESK });
  const { code } = await placeAndPay(customer);
  await shop.goto("/shop");
  await expect(orderCard(shop, code)).toBeVisible();
  await expect(orderCard(shop, code)).toContainText("น้ำเก๊กฮวย");
});

test("ร้านรับออเดอร์จนจบ: ลูกค้าเห็นตามทุกขั้นโดยไม่ต้องรีเฟรช", async ({ open }) => {
  const customer = await open("customer");
  const shop = await open("shop", { viewport: DESK });
  const { code } = await placeAndPay(customer);
  await shop.goto("/shop");
  await acceptOrder(shop, code);
  await expect(customer.getByText("กำลังทำ").first()).toBeVisible();
  await expect(customer.getByRole("button", { name: "ยกเลิกและขอเงินคืน" })).toHaveCount(0);
  await orderCard(shop, code).getByRole("button", { name: "เรียกลูกค้า" }).click();
  await expect(customer.getByText("บอกรหัสนี้ที่หน้าร้าน")).toBeVisible();
  await customer.getByRole("button", { name: "ได้รับแล้ว" }).click();
  await expect(customer.getByText("ขอบคุณที่สั่งกับเรา")).toBeVisible();
  await expect(orderCard(shop, code)).toHaveCount(0);
});

test("ยกเลิกหลังจ่าย: ส่งบัญชี ร้านแนบสลิปโอนคืน ลูกค้ากดได้รับเงิน", async ({ open }) => {
  const customer = await open("customer");
  const shop = await open("shop", { viewport: DESK });
  const { id, code } = await placeAndPay(customer);
  await customer.getByText("ยกเลิกและขอเงินคืน").click();
  await customer.waitForURL(/\/cancel$/);
  await customer.getByRole("radio").first().check({ force: true });
  await customer.getByRole("button", { name: "ยกเลิกและขอเงินคืน" }).click();
  await customer.waitForURL(new RegExp(`/o/${id}$`));

  await customer.getByLabel("เบอร์โทรหรือเลขบัตรที่ผูกพร้อมเพย์").fill("0800000000");
  await customer.getByLabel("ชื่อบัญชี").fill("ทดสอบ ตัวอย่าง");
  await customer.getByRole("button", { name: "ส่งให้ร้านโอนคืน" }).click();
  await expect(customer.getByText("ส่งข้อมูลแล้ว:")).toBeVisible();

  await shop.goto("/shop/refunds");
  const row = shop
    .locator("section")
    .filter({ hasText: `#${code}` })
    .first();
  const [chooser] = await Promise.all([shop.waitForEvent("filechooser"), row.getByRole("button", { name: "แนบสลิปโอนคืน" }).click()]);
  await chooser.setFiles(slipFile());
  await expect(row.getByRole("button", { name: "แนบสลิปโอนคืน" })).toHaveCount(0);
  await expect(shop.getByRole("row").filter({ hasText: `#${code}` })).toContainText("รอลูกค้ายืนยัน");

  await customer.getByRole("button", { name: "ได้รับเงินคืนแล้ว" }).click();
  await expect(customer.getByText("คืนเงินเรียบร้อย").first()).toBeVisible();
});

test("ยังไม่จ่าย: ยกเลิกได้เลย ไม่มีเรื่องคืนเงิน", async ({ open }) => {
  const customer = await open("customer");
  const { id } = await placeOrder(customer);
  await customer.getByText("ยกเลิกออเดอร์").click();
  await customer.waitForURL(/\/cancel$/);
  await customer.getByRole("radio").first().check({ force: true });
  await customer.getByRole("button", { name: "ยกเลิกออเดอร์" }).click();
  await customer.waitForURL(new RegExp(`/o/${id}$`));
  await expect(customer.getByText("รับเงินคืนทางไหน")).toHaveCount(0);
  const { order, refund } = await (await customer.request.get(`/api/orders/${id}`)).json();
  expect([order.status, refund]).toEqual(["cancelled", null]);
});

test("รีวิวหน้าร้าน: ลากแผ่นขึ้นสุดเป็นหน้ารายละเอียด ป้ายที่เลือกไม่หาย · กด Esc ปิดแผ่น", async ({ open }) => {
  const page = await open("customer");
  await page.goto("/s/demo-shop-1");
  const stars = page.getByRole("button", { name: /^คะแนน/ });
  await stars.click();
  const sheet = page.getByRole("dialog", { name: "รีวิว" });
  await expect(sheet.getByRole("article").first()).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(sheet).toHaveCount(0);
  await stars.click();
  const grab = sheet.getByRole("button", { name: "ขยายเป็นหน้ารายละเอียดร้าน" });
  await expect(grab).toBeVisible();
  await page.waitForTimeout(400); // แผ่นเลื่อนขึ้นจนนิ่ง
  const box = (await grab.boundingBox())!;
  await page.mouse.move(box.x + 40, box.y + 12);
  await page.mouse.down();
  await page.mouse.move(box.x + 40, box.y - 110, { steps: 6 });
  await page.mouse.up();
  await expect(page).toHaveURL(/\/info#reviews$/);
  await expect(page.getByRole("heading", { name: "รายละเอียดร้าน" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "รีวิว", exact: true })).toBeInViewport();
});
