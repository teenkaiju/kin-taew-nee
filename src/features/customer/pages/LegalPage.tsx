import { useState } from "react";
import { Link, navigate } from "@/app/router.tsx";
import { useSession } from "@/app/session.tsx";
import { getLang } from "@/lib/i18n.ts";
import { PageHead } from "@/features/customer/components/kit.tsx";

/**
 * นโยบายความเป็นส่วนตัว / ข้อตกลงการใช้งาน (ร่างสำหรับช่วงทดลอง — ควรให้ผู้รู้กฎหมายตรวจก่อนเปิดจริง)
 * เนื้อหายาว จึงเขียนแยก 2 ภาษาในไฟล์นี้ ไม่ผ่านพจนานุกรม
 */
const UPDATED = "28 ธ.ค. 2569 / 28 Dec 2026";

const CONTACT = "teenkaiju21@gmail.com";

/** สรุปสั้นของนโยบายความเป็นส่วนตัว (ตามดีไซน์) · ฉบับเต็มอยู่ใต้ "อ่านฉบับเต็ม" */
const PRIVACY_SUMMARY_TH = [
  ["เราเก็บอะไรบ้าง", "ชื่อ อีเมล จุดส่งอาหารที่คุณปักหมุด ประวัติออเดอร์ และข้อมูลแพ้อาหารถ้าคุณกรอกไว้ ตำแหน่งปัจจุบันใช้ในเครื่องเท่านั้น ไม่ส่งมาเก็บ"],
  ["ข้อมูลเงิน", "สลิปและเลขบัญชีรับเงินคืนถูกเข้ารหัส ทีมงานเห็นได้เฉพาะตอนมีข้อพิพาทและคุณยอมให้ดู เลขบัญชีคืนเงินถูกลบเมื่อปิดเรื่อง ถ้ากดบันทึกไว้ใช้ครั้งหน้า จะเก็บแบบเข้ารหัสจนกว่าคุณจะลบเอง"],
  ["แชทและสลิป", "แชทกับร้านลบเอง 24 ชั่วโมงหลังออเดอร์จบ แชทกับทีมงานลบ 48 ชั่วโมงหลังปิดเคส รูปสลิปลบหลังออเดอร์จบ 60 วัน"],
  ["ร้านเห็นอะไร", "ชื่อที่แสดง เบอร์โทรเมื่อเลือกร้านส่ง และจุดส่งของออเดอร์นั้น"],
];
const PRIVACY_SUMMARY_EN = [
  [
    "What we keep",
    "Your name, email, the drop-off points you pin, your order history, and allergy info if you add it. Your current location is used on your device only and never stored",
  ],
  [
    "Payment data",
    "Slips and refund account numbers are encrypted. Our team can see them only during a dispute and with your consent. Refund account numbers are deleted when the case closes. If you tap Save for next time, that account is kept encrypted until you remove it",
  ],
  [
    "Chats and slips",
    "Chats with shops are deleted 24 hours after the order ends, chats with our team 48 hours after the case closes, and slip images 60 days after the order ends",
  ],
  ["What shops see", "Your display name, your phone number for delivery orders, and that order's drop-off point"],
];

const PRIVACY_TH = [
  [
    "เราเก็บข้อมูลอะไร",
    "อีเมลและชื่อจากบัญชีที่ใช้ล็อกอิน · เบอร์โทรและพิกัดจุดส่ง (เฉพาะออเดอร์แบบร้านส่ง) · รายการอาหารที่สั่ง · รูปสลิปการโอน · เลขบัญชีสำหรับรับเงินคืน (เฉพาะเมื่อมีการคืนเงิน) · ข้อความแชทกับร้าน · รีวิว · ข้อมูลการกิน เช่น แพ้อาหารและระดับเผ็ด (เฉพาะเมื่อคุณกรอกเอง) · ชื่อรุ่นเครื่องที่เข้าสู่ระบบ และรหัสสำหรับส่งแจ้งเตือนมาที่เครื่อง",
  ],
  ["ใช้ข้อมูลทำอะไร", "ส่งออเดอร์ให้ร้าน ตรวจการชำระเงิน คืนเงิน แจ้งเตือนสถานะออเดอร์ และป้องกันการโกง เราไม่ขายข้อมูลของคุณ และไม่ใช้ทำโฆษณาตามตัวบุคคล"],
  [
    "ตำแหน่งของเครื่อง",
    "ถ้าคุณอนุญาต แอปและเว็บใช้ตำแหน่งปัจจุบันในเครื่องเพื่อเรียงร้านตามระยะทางและช่วยปักหมุดจุดส่ง เราไม่ส่งตำแหน่งปัจจุบันมาเก็บที่เซิร์ฟเวอร์ ยกเว้นจุดส่งที่คุณยืนยันในออเดอร์แบบร้านส่งและที่อยู่ที่คุณกดบันทึก · ตอนปักหมุดจุดส่ง เราใช้พิกัดของหมุดหาชื่อสถานที่ใกล้ ๆ ให้ แล้วไม่เก็บพิกัดนั้น · แอป Android แปลงพิกัดเป็นชื่อย่านด้วยบริการของระบบ Android · ปิดสิทธิ์ตำแหน่งได้ทุกเมื่อ ยังสั่งอาหารได้ตามปกติ · เมื่อส่งสำเร็จ เราเก็บชื่อสถานที่ เช่น ชื่อหอหรือตึก กับหมุดจุดส่ง แยกจากบัญชีและออเดอร์ของคุณ ไม่เก็บเลขห้องหรือเบอร์โทร เพื่อปรับปรุงการค้นหาสถานที่ ใช้เฉพาะเมื่อมีอย่างน้อย 3 คนปักตรงกัน และลบเมื่อครบ 180 วันหรือเมื่อคุณลบบัญชี",
  ],
  ["ข้อมูลการกิน (แพ้อาหาร)", "เก็บในบัญชีของคุณเมื่อคุณกรอกเอง ส่งให้ร้านเฉพาะออเดอร์ที่คุณเลือกส่งข้อมูลการกิน และเก็บไว้กับออเดอร์นั้น แก้หรือลบได้ที่หน้าบัญชี และถูกลบเมื่อลบบัญชี"],
  [
    "การอ่านสลิป",
    "เมื่อแนบสลิป เครื่องของคุณอ่านยอดเงิน ชื่อผู้รับ เลขอ้างอิง และเวลาจากรูป แล้วส่งข้อความนั้นมาพร้อมรูปเพื่อเทียบกับออเดอร์ ข้อความใช้ครั้งเดียวแล้วทิ้ง เก็บเฉพาะยอดและผลว่าตรงหรือไม่ · ถ้าเครื่องอ่านไม่ออก หรือใช้แอป Android หรือแอปรุ่นเก่า ระบบส่งรูปให้ AI ของ Cloudflare (Workers AI) อ่านแทน · ร้านตรวจและกดรับออเดอร์เองทุกครั้ง · สลิปที่ร้านโอนให้เรา (เติม Token และค่าบริการ) และสลิปที่คุณโอนให้ร้านที่เปิดตรวจกับธนาคาร เราส่งข้อความใน QR ให้ SlipXPay ตรวจกับธนาคาร ไม่ส่งรูป และไม่เก็บชื่อหรือบัญชีผู้โอนที่ได้กลับมา",
  ],
  [
    "สถิติการใช้งาน",
    "นับจำนวนครั้งที่มีคนเปิดหน้าร้านและใส่ตะกร้าเป็นยอดรวมรายวัน ไม่ผูกกับบัญชี · นับการเห็นและการกดโฆษณาร้านโดยผูกกับบัญชี หรือ IP ที่แปลงเป็นรหัสแล้ว เพื่อไม่นับซ้ำและคิดค่าโฆษณาของร้าน ไม่ใช้เลือกโฆษณาตามตัวบุคคล",
  ],
  [
    "ผู้ให้บริการที่ประมวลข้อมูลแทนเรา",
    "Cloudflare (เซิร์ฟเวอร์ ฐานข้อมูล และ AI สำรองสำหรับอ่านสลิป) · Google (เข้าสู่ระบบด้วย Google และแจ้งเตือนบน Android) · Brevo หรือ Resend (ส่งอีเมลจากระบบ) · OpenFreeMap และ Photon (แผนที่และค้นหาสถานที่) · SlipXPay (ตรวจสลิปกับธนาคาร)",
  ],
  [
    "ใครเห็นข้อมูลเงิน",
    "สลิป เลขพร้อมเพย์ของร้าน และเลขบัญชีคืนเงิน ถูกเข้ารหัสก่อนเก็บ ร้านที่เกี่ยวข้องเห็นเฉพาะออเดอร์ของตัวเอง ผู้ดูแลระบบเห็นเพียงจำนวนและสถานะออเดอร์ จะเห็นสลิปได้เฉพาะเมื่อมีข้อพิพาทและเจ้าของสลิปกดยินยอมเท่านั้น",
  ],
  [
    "เก็บนานแค่ไหน",
    "แชทลบอัตโนมัติ 24 ชม. หลังออเดอร์จบ · แชทถามร้านก่อนสั่งลบเมื่อเงียบ 3 วัน · เบอร์โทรและจุดส่งลบหลังออเดอร์จบ 7 วัน · แชทกับทีมงานลบ 48 ชม. หลังปิดเคส · รูปสลิปลบหลังออเดอร์จบ 60 วัน (ยกเว้นยังมีข้อพิพาทหรือเรื่องคืนเงินค้าง) · เลขอ้างอิงสลิปเก็บแบบแปลงเป็นรหัส 6 เดือน กันใช้สลิปซ้ำ · รายละเอียดเรื่องที่แจ้งปัญหาลบหลังปิดเรื่อง 30 วัน เหลือแค่ประเภทและผล · เลขบัญชีคืนเงินลบเมื่อปิดเรื่องคืนเงิน (บัญชีที่กดบันทึกไว้ใช้ครั้งหน้าเก็บแบบเข้ารหัสจนกว่าคุณจะลบที่หน้าบัญชี) · แจ้งเตือนลบหลัง 7 วัน · แอปมือถือจำการเข้าสู่ระบบไว้จนกว่าคุณจะกดออกหรือลบบัญชี เว็บจำไว้ 90 วัน · วันที่เข้าใช้ลบหลัง 2 ปี · ข้อมูลออเดอร์เก็บไว้เป็นประวัติให้คุณและร้าน · ฝั่งร้าน: บิลค่าบริการ การเติม Token และสลิปที่จ่ายให้เรา เก็บเป็นหลักฐานการเงินจนกว่าผู้ดูแลจะลบ · เมื่อลบบัญชี ข้อมูลที่บอกตัวตนและรูปสลิปถูกลบ เหลือยอดออเดอร์แบบไม่มีชื่อให้ร้าน (ออเดอร์ที่มีข้อพิพาทค้าง รูปสลิปลบตามกำหนด 60 วันหลังเรื่องปิดแล้ว)",
  ],
  [
    "สิทธิ์ของคุณ (PDPA)",
    "ขอดู แก้ไข หรือลบข้อมูลของคุณได้ โดยติดต่อผู้ดูแลระบบผ่านอีเมลที่ระบุในหน้านี้ ลบบัญชีเองได้ที่หน้าบัญชี › ลบบัญชี ทั้งในแอปและบนเว็บ ข้อมูลที่กฎหมายกำหนดให้เก็บ (เช่นหลักฐานการชำระเงินระหว่างมีข้อพิพาท) อาจลบได้หลังเรื่องจบ",
  ],
  [
    "คุกกี้",
    "ใช้คุกกี้เดียวเพื่อจำการเข้าสู่ระบบ ไม่มีคุกกี้โฆษณาหรือติดตาม แผนที่โหลดจาก OpenFreeMap (ข้อมูล © OpenStreetMap) · ค้นหาสถานที่ส่งเฉพาะคำที่พิมพ์ไปที่ Photon (komoot) ผ่านเซิร์ฟเวอร์ของเรา ไม่ส่งชื่อ บัญชี หรือตำแหน่งของคุณ",
  ],
];
const PRIVACY_EN = [
  [
    "What we collect",
    "Email and name from your login account · phone number and drop-off location (delivery orders only) · what you order · transfer slip images · refund account details (only when a refund happens) · chat messages with the shop · reviews · food info such as allergies and spice level (only if you add it) · the device model you sign in on, and a token for sending notifications to it",
  ],
  [
    "How we use it",
    "To send your order to the shop, verify payment, process refunds, notify you about your order and prevent fraud. We never sell your data or use it for personalised ads.",
  ],
  [
    "Your device location",
    "If you allow it, the app and website use your current location on your device to sort shops by distance and help you pin a drop-off point. We never send your current location to our server, except the drop-off point you confirm on a delivery order · The Android app turns coordinates into an area name using Android's built-in service · You can turn location off at any time and still order · After a completed delivery we keep the place name, such as a dorm or building, and its pin, separate from your account and order and without room or phone numbers, to improve place search. It is used only when at least 3 people pinned the same spot, and deleted after 180 days or when you delete your account",
  ],
  [
    "Food info (allergies)",
    "Kept in your account only if you add it. Sent to a shop only on orders where you choose to share it, and kept with that order. You can edit or remove it on the Account page, and it is deleted when you delete your account.",
  ],
  [
    "Slip reading",
    "When you attach a slip, your own device reads the amount, payee name, reference number and time from the image, and sends that text with the image so we can compare it with the order. The text is used once and discarded; we keep only the amount and whether it matched. If your device can't read it, or you use the Android app or an older app version, Cloudflare's AI (Workers AI) reads the image instead. The shop checks and accepts every order itself. For slips shops send to us (Token top-ups and service fees), and slips you send to a shop that has turned on bank checks, we send the text in the QR code to SlipXPay to check with the bank. We don't send the image, and we don't keep the payer name or account it returns.",
  ],
  [
    "Usage statistics",
    "We count shop page views and add-to-cart taps as daily totals, not linked to your account · Views and taps on sponsored shops are counted per account, or per hashed IP address, so they aren't double-counted and shops can be billed for ads. They are never used to target ads at you.",
  ],
  [
    "Service providers that process data for us",
    "Cloudflare (servers, database and backup slip-reading AI) · Google (Sign in with Google and Android notifications) · Brevo or Resend (system emails) · OpenFreeMap and Photon (maps and place search) · SlipXPay (checks slips with the bank)",
  ],
  [
    "Who sees payment data",
    "Slips, shops' PromptPay numbers and refund accounts are encrypted before storage. A shop sees only its own orders. Platform admins see only order counts and statuses — they can view a slip only during a dispute and only after the slip's owner consents.",
  ],
  [
    "How long we keep it",
    "Chats are deleted automatically 24 hours after an order ends · questions to a shop before ordering after 3 quiet days · phone numbers and drop-off points 7 days after an order ends · chats with our team 48 hours after the case closes · slip images 60 days after an order ends (unless a dispute or refund is still open) · slip reference numbers are kept as a one-way code for 6 months to stop slips being reused · details of a reported problem 30 days after it closes, leaving only its type and result · refund account details are deleted when the refund is closed (an account you saved for next time stays encrypted until you remove it on the Account page) · notifications after 7 days · the mobile apps stay signed in until you sign out or delete your account, the website for 90 days · the days you used the app after 2 years · order history is kept for you and the shop · for shops: service bills, Token top-ups and the slips paid to us are kept as financial records until an administrator deletes them · when you delete your account, identifying details and slip images are removed and only nameless order totals stay with the shop (if a dispute is open, slip images follow the normal 60-day schedule once it closes)",
  ],
  [
    "Your rights (Thai PDPA)",
    "You can ask to see, correct or delete your data by contacting the admin email on this page. You can delete your account yourself under Account › Delete account, in the app or on the website. Records needed for an open dispute may be kept until it is resolved.",
  ],
  [
    "Cookies",
    "One cookie keeps you signed in. No advertising or tracking cookies. Maps load from OpenFreeMap (data © OpenStreetMap contributors). Place search sends only the words you type to Photon (komoot) through our server — never your name, account or location.",
  ],
];
const TERMS_TH = [
  ["บริการนี้คืออะไร", "กินแถวนี้เป็นแพลตฟอร์มกลางให้ลูกค้าสั่งอาหารจากร้านใกล้ มจพ. ร้านเป็นผู้ขาย ผู้ทำอาหาร และผู้รับเงินโดยตรง แพลตฟอร์มไม่ถือเงินค่าอาหารของลูกค้า"],
  ["การชำระเงิน", "จ่ายก่อนด้วย QR พร้อมเพย์ของร้านทุกออเดอร์ และต้องแนบสลิป ห้ามใช้สลิปปลอมหรือสลิปซ้ำ บัญชีที่ตรวจพบว่าโกงจะถูกระงับ"],
  ["การยกเลิกและคืนเงิน", "ยกเลิกเองได้ก่อนร้านยืนยันเงินเข้า ถ้าร้านทำให้ไม่ได้หลังรับเงิน ร้านต้องโอนคืนภายใน 24 ชม. หลังได้บัญชีของคุณ"],
  [
    "สำหรับร้านค้า",
    "ร้านรับผิดชอบความถูกต้องของเมนู ราคา คุณภาพอาหาร และการคืนเงิน ค่าบริการรายเดือนเรียกเก็บเป็นบิลเงินบาทตามจำนวนออเดอร์ที่ขายสำเร็จ ค่าโฆษณาหักจาก Token ตามอัตราที่แสดงในแอป Token คืนเป็นเงินไม่ได้",
  ],
  ["รีวิวและแชท", "ห้ามข้อความหยาบคาย คุกคาม หรือข้อมูลส่วนตัวของผู้อื่น แพลตฟอร์มลบเนื้อหาที่ผิดกติกาได้"],
  ["ช่วงทดลอง", "ระบบอยู่ระหว่างทดลองใช้ อาจมีการเปลี่ยนแปลงหรือหยุดให้บริการชั่วคราว"],
];
const TERMS_EN = [
  [
    "What this service is",
    "Kin Taew Nee is a marketplace for ordering food from shops near KMUTNB. Each shop is the seller, cooks the food and receives payment directly. The platform never holds customers' food money.",
  ],
  [
    "Payment",
    "Every order is prepaid with the shop's PromptPay QR and needs a transfer slip. Fake or reused slips are not allowed; accounts caught cheating are suspended.",
  ],
  [
    "Cancellations and refunds",
    "You can cancel before the shop confirms payment. If a shop cannot fulfil a paid order, it must refund you within 24 hours of receiving your account details.",
  ],
  [
    "For shops",
    "Shops are responsible for menus, prices, food quality and refunds. The monthly service fee is billed in baht based on completed orders. Ad costs are deducted from Tokens at the rates shown in the app. Tokens are non-refundable.",
  ],
  ["Reviews and chat", "No abusive, harassing content or other people's personal data. The platform may remove content that breaks these rules."],
  ["Trial period", "The service is in a trial phase and may change or pause without notice."],
];

export default function LegalPage({ kind }: { kind: "privacy" | "terms" }) {
  const en = getLang() === "en";
  const { me } = useSession();
  const [full, setFull] = useState(kind === "terms");
  const sections = kind === "privacy" ? (en ? PRIVACY_EN : PRIVACY_TH) : en ? TERMS_EN : TERMS_TH;
  const title = kind === "privacy" ? (en ? "Privacy" : "ความเป็นส่วนตัว") : en ? "Terms of use" : "ข้อตกลงการใช้งาน";
  const tabs = [
    ["privacy", en ? "Privacy policy" : "นโยบายความเป็นส่วนตัว"],
    ["terms", en ? "Terms" : "ข้อตกลง"],
  ] as const;
  return (
    <div className="phone">
      <PageHead href="/account" title={title} />
      <div role="tablist" aria-label={en ? "Documents" : "เอกสาร"} className="chip-tabs">
        {tabs.map(([k, label]) => (
          <button
            key={k}
            role="tab"
            aria-selected={kind === k}
            className={`chip${kind === k ? " on" : ""}`}
            onClick={() => kind !== k && navigate(`/${k}`, true)}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="phone-body" style={{ gap: 14, paddingTop: 4 }}>
        {kind === "privacy" && (
          <>
            <span className="small muted" style={{ lineHeight: 1.55 }}>
              {en ? "The short version. The full policy is below." : "สรุปสั้นๆ ฉบับเต็มอยู่ด้านล่าง"}
            </span>
            {(en ? PRIVACY_SUMMARY_EN : PRIVACY_SUMMARY_TH).map(([h, p]) => (
              <div key={h} className="stack" style={{ gap: 4 }}>
                <strong style={{ fontSize: 15 }}>{h}</strong>
                <span style={{ fontSize: 14, color: "var(--ink-2)", lineHeight: 1.6 }}>{p}</span>
              </div>
            ))}
            {!full && (
              <button className="link-btn legal-more" onClick={() => setFull(true)} aria-expanded={full}>
                {en ? "Read the full policy" : "อ่านฉบับเต็ม"}
              </button>
            )}
          </>
        )}
        {full && (
          <>
            <span className="small muted">
              {en ? `Updated ${UPDATED.split(" / ")[1]} · draft for the trial period` : `ปรับปรุง ${UPDATED.split(" / ")[0]} · ฉบับร่างช่วงทดลอง`}
            </span>
            {sections.map(([h, p]) => (
              <section key={h} className="stack" style={{ gap: 4 }}>
                <h2 style={{ fontSize: 17 }}>{h}</h2>
                {p.split(" · ").length > 8 ? (
                  <ul className="legal-list">
                    {p.split(" · ").map((x) => (
                      <li key={x}>{x}</li>
                    ))}
                  </ul>
                ) : (
                  <p style={{ margin: 0, lineHeight: 1.6 }}>{p}</p>
                )}
              </section>
            ))}
          </>
        )}
        <span className="small muted">{en ? `Contact: ${CONTACT}` : `ติดต่อผู้ดูแล: ${CONTACT}`}</span>
        {kind === "privacy" && !me?.user?.is_demo && (
          <div className="stack legal-delete" style={{ gap: 6 }}>
            <strong style={{ fontSize: 15 }}>{en ? "Delete account" : "ลบบัญชี"}</strong>
            <span className="small muted" style={{ lineHeight: 1.55 }}>
              {en
                ? "Deletes your personal data and signs you out everywhere. Past orders stay without your name or contact details. Possible once you have no open orders."
                : "ลบข้อมูลส่วนตัวและออกจากระบบทุกเครื่อง ออเดอร์เก่าเก็บไว้แบบไม่มีชื่อหรือข้อมูลติดต่อ ทำได้เมื่อไม่มีออเดอร์ค้าง"}
            </span>
            <Link className="btn danger" href="/account/delete" style={{ height: 44, borderRadius: 12, fontSize: 14 }}>
              {en ? "How to delete your account" : "ดูวิธีลบบัญชี"}
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
