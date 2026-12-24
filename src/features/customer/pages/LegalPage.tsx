import { useState } from "react";
import { navigate } from "@/app/router.tsx";
import { useSession } from "@/app/session.tsx";
import { getLang } from "@/lib/i18n.ts";
import { PageHead } from "@/features/customer/components/kit.tsx";

/**
 * นโยบายความเป็นส่วนตัว / ข้อตกลงการใช้งาน (ร่างสำหรับช่วงทดลอง — ควรให้ผู้รู้กฎหมายตรวจก่อนเปิดจริง)
 * เนื้อหายาว จึงเขียนแยก 2 ภาษาในไฟล์นี้ ไม่ผ่านพจนานุกรม
 */
const UPDATED = "11 ธ.ค. 2569 / 11 Dec 2026";

const CONTACT = "teenkaiju21@gmail.com";

/** สรุปสั้นของนโยบายความเป็นส่วนตัว (ตามดีไซน์) · ฉบับเต็มอยู่ใต้ "อ่านฉบับเต็ม" */
const PRIVACY_SUMMARY_TH = [
  ["เราเก็บอะไรบ้าง", "ชื่อ อีเมล จุดส่งอาหารที่คุณปักหมุด และประวัติออเดอร์"],
  ["ข้อมูลเงิน", "สลิปและเลขบัญชีรับเงินคืนถูกเข้ารหัส ทีมงานเห็นได้เฉพาะตอนมีข้อพิพาทและคุณยอมให้ดู เลขบัญชีคืนเงินถูกลบเมื่อปิดเรื่อง ถ้ากดบันทึกไว้ใช้ครั้งหน้า จะเก็บแบบเข้ารหัสจนกว่าคุณจะลบเอง"],
  ["แชทกับร้าน", "ลบอัตโนมัติ 24 ชั่วโมงหลังออเดอร์จบ"],
  ["ร้านเห็นอะไร", "ชื่อที่แสดง เบอร์โทรเมื่อเลือกร้านส่ง และจุดส่งของออเดอร์นั้น"],
];
const PRIVACY_SUMMARY_EN = [
  ["What we keep", "Your name, email, the drop-off points you pin, and your order history"],
  [
    "Payment data",
    "Slips and refund account numbers are encrypted. Our team can see them only during a dispute and with your consent. Refund account numbers are deleted when the case closes. If you tap Save for next time, that account is kept encrypted until you remove it",
  ],
  ["Chats with shops", "Deleted automatically 24 hours after the order ends"],
  ["What shops see", "Your display name, your phone number for delivery orders, and that order's drop-off point"],
];

const PRIVACY_TH = [
  [
    "เราเก็บข้อมูลอะไร",
    "อีเมลและชื่อจากบัญชีที่ใช้ล็อกอิน · เบอร์โทรและพิกัดจุดส่ง (เฉพาะออเดอร์แบบร้านส่ง) · รายการอาหารที่สั่ง · รูปสลิปการโอน · เลขบัญชีสำหรับรับเงินคืน (เฉพาะเมื่อมีการคืนเงิน) · ข้อความแชทกับร้าน · รีวิว",
  ],
  ["ใช้ข้อมูลทำอะไร", "ส่งออเดอร์ให้ร้าน ตรวจการชำระเงิน คืนเงิน แจ้งเตือนสถานะออเดอร์ และป้องกันการโกง เราไม่ขายข้อมูลของคุณ และไม่ใช้ทำโฆษณาตามตัวบุคคล"],
  [
    "ใครเห็นข้อมูลเงิน",
    "สลิป เลขพร้อมเพย์ของร้าน และเลขบัญชีคืนเงิน ถูกเข้ารหัสก่อนเก็บ ร้านที่เกี่ยวข้องเห็นเฉพาะออเดอร์ของตัวเอง ผู้ดูแลระบบเห็นเพียงจำนวนและสถานะออเดอร์ จะเห็นสลิปได้เฉพาะเมื่อมีข้อพิพาทและเจ้าของสลิปกดยินยอมเท่านั้น",
  ],
  [
    "เก็บนานแค่ไหน",
    "แชทลบอัตโนมัติ 24 ชม. หลังออเดอร์จบ · เลขบัญชีคืนเงินลบเมื่อปิดเรื่องคืนเงิน (บัญชีที่กดบันทึกไว้ใช้ครั้งหน้าเก็บแบบเข้ารหัสจนกว่าคุณจะลบที่หน้าบัญชี) · แจ้งเตือนลบหลัง 7 วัน · ข้อมูลออเดอร์เก็บไว้เป็นประวัติให้คุณและร้าน",
  ],
  ["สิทธิ์ของคุณ (PDPA)", "ขอดู แก้ไข หรือลบข้อมูลของคุณได้ โดยติดต่อผู้ดูแลระบบผ่านอีเมลที่ระบุในหน้านี้ ข้อมูลที่กฎหมายกำหนดให้เก็บ (เช่นหลักฐานการชำระเงินระหว่างมีข้อพิพาท) อาจลบได้หลังเรื่องจบ"],
  [
    "คุกกี้",
    "ใช้คุกกี้เดียวเพื่อจำการเข้าสู่ระบบ ไม่มีคุกกี้โฆษณาหรือติดตาม แผนที่โหลดจาก OpenFreeMap (ข้อมูล © OpenStreetMap) · ค้นหาสถานที่ส่งเฉพาะคำที่พิมพ์ไปที่ Photon (komoot) ผ่านเซิร์ฟเวอร์ของเรา ไม่ส่งชื่อ บัญชี หรือตำแหน่งของคุณ",
  ],
];
const PRIVACY_EN = [
  [
    "What we collect",
    "Email and name from your login account · phone number and drop-off location (delivery orders only) · what you order · transfer slip images · refund account details (only when a refund happens) · chat messages with the shop · reviews",
  ],
  [
    "How we use it",
    "To send your order to the shop, verify payment, process refunds, notify you about your order and prevent fraud. We never sell your data or use it for personalised ads.",
  ],
  [
    "Who sees payment data",
    "Slips, shops' PromptPay numbers and refund accounts are encrypted before storage. A shop sees only its own orders. Platform admins see only order counts and statuses — they can view a slip only during a dispute and only after the slip's owner consents.",
  ],
  [
    "How long we keep it",
    "Chats are deleted automatically 24 hours after an order ends · refund account details are deleted when the refund is closed (an account you saved for next time stays encrypted until you remove it on the Account page) · notifications after 7 days · order history is kept for you and the shop",
  ],
  [
    "Your rights (Thai PDPA)",
    "You can ask to see, correct or delete your data by contacting the admin email on this page. Records needed for an open dispute may be kept until it is resolved.",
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
  ["สำหรับร้านค้า", "ร้านรับผิดชอบความถูกต้องของเมนู ราคา คุณภาพอาหาร และการคืนเงิน ค่าแพลตฟอร์มรายเดือนและค่าโฆษณาหักจาก Token ตามอัตราที่แสดงในแอป Token คืนเป็นเงินไม่ได้"],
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
    "Shops are responsible for menus, prices, food quality and refunds. Monthly platform fees and ad costs are deducted from Tokens at the rates shown in the app. Tokens are non-refundable.",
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
  const deleteMail = `mailto:${CONTACT}?subject=${encodeURIComponent(en ? "Delete my account" : "ขอลบบัญชี กินแถวนี้")}&body=${encodeURIComponent(
    `${en ? "Account email" : "อีเมลบัญชี"}: ${me?.user?.email ?? ""}`
  )}`;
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
                <p style={{ margin: 0, lineHeight: 1.6 }}>{p}</p>
              </section>
            ))}
          </>
        )}
        <span className="small muted">{en ? `Contact: ${CONTACT}` : `ติดต่อผู้ดูแล: ${CONTACT}`}</span>
        {kind === "privacy" && me?.user && !me.user.is_demo && (
          <div className="stack legal-delete" style={{ gap: 6 }}>
            <strong style={{ fontSize: 15 }}>{en ? "Delete account" : "ลบบัญชี"}</strong>
            <span className="small muted" style={{ lineHeight: 1.55 }}>
              {en
                ? "Deletes your order history and all your data. Possible once you have no open orders. Sends a request to the admin by email."
                : "ลบประวัติออเดอร์และข้อมูลทั้งหมด ทำได้เมื่อไม่มีออเดอร์ค้าง ส่งคำขอถึงผู้ดูแลทางอีเมล"}
            </span>
            <a className="btn danger" href={deleteMail} style={{ height: 44, borderRadius: 12, fontSize: 14 }}>
              {en ? "Request account deletion" : "ขอลบบัญชี"}
            </a>
          </div>
        )}
      </div>
    </div>
  );
}
