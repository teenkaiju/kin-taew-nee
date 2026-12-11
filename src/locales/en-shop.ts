/** คำแปลอังกฤษของหน้าร้านดีไซน์ใหม่ (แยกไฟล์ไว้ไม่ให้ชนกับงานฝั่งลูกค้า) · รวมเข้า EN ใน en.ts */
export const EN_SHOP: Record<string, string> = {
  // แถบเมนู
  "ปิดชั่วคราว · ถึงหมดรอบนี้": "Paused · until this shift ends",
  "ปิดอยู่ · ลูกค้าสั่งไม่ได้": "Closed · customers can't order",
  เปิดรับ: "Open",
  เปิดรับออเดอร์แล้ว: "Now taking orders",
  "ปิดรับออเดอร์แล้ว ลูกค้าเห็นร้านแต่สั่งไม่ได้": "Orders closed. Customers can see your shop but can't order",
  "{0} รายการใหม่": "{0} new",
  "{0} รายการรอ": "{0} waiting",
  ติดต่อทีมงาน: "Contact our team",
  "ร้านเปิดรับออเดอร์อยู่ กดเพื่อปิดชั่วคราว": "Shop is taking orders. Tap to pause",
  "ร้านปิดอยู่ กดเพื่อเปิดรับออเดอร์": "Shop is closed. Tap to take orders",
  "กินแถวนี้ · {0}": "Kin Taew Nee · {0}",
  ไม่พบเมนูที่ตรงกับคำค้น: "No menu item matches your search",
  เมนูและการขาย: "Menu and sales",
  ยอดขายและโฆษณา: "Sales and ads",
  ร้านของฉัน: "My shop",
  พนักงานและรหัสเชิญ: "Staff and invite codes",
  ทีมงานช่วยตั้งค่า: "Setup help team",
  ใบสมัครร้าน: "Shop application",
  ให้ลูกค้าสแกนสั่งจากโต๊ะ: "Let customers scan to order from their table",

  // การ์ดออเดอร์
  "รอ {n} นาที": "Waiting {n} min",
  "ทำมา {n} นาที": "Cooking {n} min",
  "รอรับ {n} นาที": "Waiting for pickup {n} min",
  "ส่งมา {n} นาที": "On the way {n} min",
  "จ่ายที่ร้าน · เป๋าตัง": "Pay at shop · Paotang",
  ร้านยืนยันเงินเข้าแล้ว: "Shop confirmed payment",
  "ยกเลิก #{0} เพราะเงินไม่เข้า?": "Cancel #{0} because payment didn't arrive?",
  "ยืนยันว่าเช็กแอปถุงเงินแล้วไม่พบเงินเข้า {0} ลูกค้าจะได้ข้อความในแชท และระบบจะแจ้งแอดมิน ไม่ต้องคืนเงินเพราะเงินไม่ได้เข้าร้าน":
    "Confirm you checked your Thung Ngern app and {0} didn't arrive. The customer gets a chat message and our admins are notified. No refund is needed because the money never reached the shop",
  "ยืนยันว่าเช็กแอปธนาคารแล้วไม่พบเงินเข้า {0} ลูกค้าจะได้ข้อความในแชท และระบบจะแจ้งแอดมิน ไม่ต้องคืนเงินเพราะเงินไม่ได้เข้าร้าน":
    "Confirm you checked your bank app and {0} didn't arrive. The customer gets a chat message and our admins are notified. No refund is needed because the money never reached the shop",
  "ข้อความถึงลูกค้า (ไม่ใส่ก็ได้)": "Message to the customer (optional)",
  "เช่น ยอดในสลิปไม่ตรง ช่วยส่งสลิปใหม่ในแชท": "e.g. The slip amount doesn't match, please send a new slip in chat",
  กลับไปเช็กอีกครั้ง: "Go back and check again",
  กลับไปดูสลิป: "Go back to the slip",
  "ทำ #{0} ให้ไม่ได้ ต้องคืนเงินลูกค้า?": "Can't make #{0} and need to refund the customer?",
  'ลูกค้าจ่ายแล้ว ออเดอร์จะย้ายไป "ต้องโอนเงินคืน" ร้านต้องโอนคืน {0} ให้ลูกค้า ภายใน 24 ชม. หลังลูกค้าส่งบัญชีรับเงินคืน':
    'The customer has paid. The order moves to "Refund needed" and the shop must transfer {0} back within 24 hours after the customer sends their refund account',
  "เหตุผล (ลูกค้าเห็น)": "Reason (shown to the customer)",
  ร้านใกล้ปิด: "Closing soon",
  ทำไม่ทัน: "Too busy",
  ยกเลิกและคืนเงิน: "Cancel and refund",
  ทำต่อ: "Keep the order",
  "โน้ตจากลูกค้า:": "Customer note:",
  "ไม่พบเงินเข้า · ยกเลิก": "No payment found · Cancel",

  // หน้าออเดอร์
  ออเดอร์ใหม่จะขึ้นที่นี่พร้อมเสียงเตือน: "New orders appear here with a sound alert",
  'กด "รับออเดอร์ · เริ่มทำ" แล้วออเดอร์จะย้ายมาที่นี่': 'Tap "Accept · Start cooking" and the order moves here',
  ยังไม่มีออเดอร์ที่ทำเสร็จ: "No finished orders yet",
  "แจ้งแอดมินว่าไม่ได้รับเงิน #{0}?": "Tell our admins you weren't paid for #{0}?",
  "ใช้เมื่อยืนยันเงินเข้าไปแล้ว แต่ภายหลังพบว่าเงินไม่เข้าบัญชีร้าน ทีมงานจะติดต่อกลับ":
    "Use this if you confirmed payment but later found the money never reached your account. Our team will get back to you",
  "รายละเอียด (ถ้ามี)": "Details (optional)",
  แจ้งแอดมิน: "Tell our admins",
  "ยังไม่มีออเดอร์ที่ปิดใน 6 ชม. ล่าสุด": "No orders closed in the last 6 hours",
  "วันนี้ {n} ออเดอร์": "{n} orders today",
  "รับใหม่ได้จนถึง {0} แล้วปิดอัตโนมัติ": "Taking new orders until {0}, then closes automatically",
  "เสียงเตือน: เปิด": "Sound alerts: on",
  แตะเพื่อเปิดเสียงเตือน: "Tap to turn on sound alerts",
  ปิดรับชั่วคราวถึงหมดรอบนี้: "Pause until this shift ends",
  ปิดรับชั่วคราว: "Pause orders",
  "ร้านปิดรับออเดอร์อยู่ ลูกค้าเห็นร้านแต่สั่งไม่ได้ ออเดอร์ที่รับไว้แล้วยังทำต่อได้ตามปกติ":
    "Your shop isn't taking orders. Customers can see it but can't order. Orders you already accepted carry on as usual",
  นับทุกวิธีรับ: "All order types",
  "ขั้น {0} · สำเร็จ {1} ออเดอร์": "Tier {0} · {1} orders completed",
  "เรียงจากรอนานสุดก่อน · อัปเดตเองทุก 5 วินาที": "Longest wait first · updates every 5 seconds",
  ออเดอร์ที่ยกเลิกหลังลูกค้าจ่ายแล้ว: "Orders cancelled after the customer paid",
  "โอนคืนภายใน 24 ชม. หลังลูกค้าส่งบัญชีรับเงินคืน แล้วแนบสลิปโอนคืน":
    "Transfer the money back within 24 hours after the customer sends their account, then attach the refund slip",
  ไปหน้าคืนเงิน: "Go to refunds",
  ดูย้อนหลังทั้งหมดได้ที่รายงานยอดขาย: "See full history in the sales report",
  ดูทั้งหมด: "See all",

  // หน้าเพิ่มเติม
  "ออกจากร้าน {0}?": "Leave {0}?",
  ต้องขอรหัสเชิญใหม่จากเจ้าของร้านถ้าจะกลับมา: "You'll need a new invite code from the owner to come back",
  อยู่ต่อ: "Stay",
  "หน้าอื่นของร้าน จัดหมวดเหมือนเมนูบนคอม": "Other shop pages, grouped like the menu on a computer",
};
