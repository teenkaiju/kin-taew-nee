/** การ์ด "ขอเก็บเงินเพิ่ม" ที่ร้านส่งในแชท (#211 แคนวาส "เก็บเงินเพิ่มด้วย QR") · ลูกค้าจ่ายและแนบสลิป ร้านเช็กเงินในการ์ดเดียว */
import { useState } from "react";
import { AskSheet } from "@/components/AskSheet.tsx";
import { CardAmount, ChatCard, DoneCard, type Tone } from "@/components/ChatCards.tsx";
import { kcIcon } from "@/components/kc-icons.tsx";
import { PayBox, SlipButton, type Extra, type RoomCtx } from "@/components/OrderRoomCards.tsx";
import { PhotoButton } from "@/components/PhotoViewer.tsx";
import { baht, timeTH } from "@/lib/api.ts";
import { t } from "@/lib/i18n.ts";
import { toast } from "@/lib/motion.tsx";
import { saveImageFile, useSavableImage } from "@/lib/save-image.ts";

/** บันทึก QR ลงอัลบั้ม · เตรียมรูปไว้ก่อนกด (iPhone เปิดแผ่นแชร์ได้ทันทีหลังกดเท่านั้น) */
function SaveQr({ url }: { url: string }) {
  const { file, prepare } = useSavableImage(url, "qr-extra");
  async function save() {
    try {
      if ((await saveImageFile(file ?? (await prepare()))) === "downloaded") toast(t("บันทึกรูป QR แล้ว เปิดแอปธนาคารแล้วสแกนจากรูปได้เลย"));
    } catch {
      toast(t("บันทึกรูป QR ไม่สำเร็จ แคปหน้าจอแทนได้"));
    }
  }
  return (
    <button type="button" className="kc-btn" onClick={save}>
      {t("บันทึก QR")}
    </button>
  );
}

const Note = ({ text }: { text: string }) => (text ? <span className="kc-why">{text}</span> : null);

/** จบเรื่องแล้ว: บรรทัดเดียว */
function closed(ex: Extra, shop: boolean) {
  const money = baht(ex.amount);
  if (ex.status === "paid") return <DoneCard title={t("จ่ายเพิ่มแล้ว {0}", { 0: money })} sub={ex.updated_at ? timeTH(ex.updated_at) : undefined} />;
  if (ex.status === "rejected") return <DoneCard tone="off" title={shop ? t("ลูกค้าไม่จ่าย {0}", { 0: money }) : t("คุณไม่จ่าย {0}", { 0: money })} />;
  return <DoneCard tone="off" title={ex.ended ? t("ปิดการเก็บเงินเพิ่มแล้ว") : t("ร้านยกเลิกการเก็บเงินเพิ่ม")} />;
}

function CustomerCharge({ c, ex }: { c: RoomCtx; ex: Extra }) {
  const [asking, setAsking] = useState(false);
  const [again, setAgain] = useState(false);
  const qr = `/api/orders/${c.orderId}/extras/${ex.id}/qr.svg`;
  const slip = { orderId: c.orderId, extra: ex, busy: c.busy, onDone: c.reload, onError: c.fail };
  const title = t("ขอเก็บเงินเพิ่ม");
  const amount = <CardAmount label={t("ยอด")} value={baht(ex.amount)} />;
  // โอนไปก่อนออเดอร์จบ: แนบได้ตลอดที่แชทเปิด
  if (ex.status === "cancelled")
    return (
      <ChatCard title={title} status={["off", t("ปิดแล้ว")]} acts={<SlipButton {...slip} className="kc-btn" label="โอนไปแล้ว แนบสลิป" />}>
        {amount}
        <span className="mut">{t("ถ้ายังไม่ได้โอน ไม่ต้องจ่าย")}</span>
      </ChatCard>
    );
  if (ex.status === "paid_review")
    return (
      <ChatCard title={title} status={["wait", t("กำลังตรวจ")]}>
        {amount}
      </ChatCard>
    );
  const box = (
    <div className="kc-qr">
      <PayBox src={qr} amount={ex.amount} />
      <small>{t("พร้อมเพย์ของ{0}", { 0: c.shopName })}</small>
    </div>
  );
  // ร้านเช็กแล้วไม่พบเงิน
  if (ex.has_slip)
    return (
      <ChatCard
        title={title}
        status={["bad", t("ยังไม่ผ่าน")]}
        acts={
          <>
            <SlipButton {...slip} className="kc-btn primary" label="แนบสลิปใหม่" />
            <button type="button" className="kc-btn" aria-expanded={again} onClick={() => setAgain(!again)}>
              {again ? t("ซ่อน QR") : t("ดู QR อีกครั้ง")}
            </button>
          </>
        }
      >
        {again ? box : amount}
      </ChatCard>
    );
  return (
    <ChatCard
      title={title}
      acts={
        <>
          <SlipButton {...slip} className="kc-btn primary" label="แนบสลิป" />
          <div className="row2">
            <button type="button" className="kc-btn" disabled={c.busy} onClick={() => setAsking(true)}>
              {t("ไม่จ่าย")}
            </button>
            <SaveQr url={qr} />
          </div>
        </>
      }
    >
      <Note text={ex.note} />
      {box}
      {asking && (
        <AskSheet
          stack
          title={t("ไม่จ่าย {0} ใช่ไหม", { 0: baht(ex.amount) })}
          note={t("ร้านจะเห็นว่าคุณไม่จ่ายรายการนี้ ออเดอร์เดิมยังทำต่อตามปกติ")}
          yes={t("ไม่จ่ายรายการนี้")}
          no={t("กลับไปหน้า QR")}
          onYes={() => c.act(`${ex.id}/cancel`, {})}
          onClose={() => setAsking(false)}
        />
      )}
    </ChatCard>
  );
}

function ShopCharge({ c, ex }: { c: RoomCtx; ex: Extra }) {
  const [asking, setAsking] = useState(false);
  const check = ex.status === "paid_review";
  const button = (label: string, path: string, json: unknown, main = false) => (
    <button type="button" className={`kc-btn${main ? " primary" : ""}`} disabled={c.busy} onClick={() => c.act(`${ex.id}/${path}`, json)}>
      {label}
    </button>
  );
  const cancel = button(t("ยกเลิก"), "cancel", {});
  const status: [Tone, string] = ["wait", check ? t(c.courier ? "หน้าร้านกำลังเช็ก" : "รอเช็กเงิน") : ex.has_slip ? t("รอสลิปใหม่") : t("รอลูกค้าจ่าย")];
  return (
    <ChatCard
      title={t("ขอเก็บเงินเพิ่ม")}
      status={status}
      acts={
        c.courier ? null : check ? (
          <div className="row2">
            <button type="button" className="kc-btn" disabled={c.busy} onClick={() => setAsking(true)}>
              {t("ไม่พบเงินเข้า")}
            </button>
            {button(t("ได้รับเงินแล้ว"), "confirm", { ok: true }, true)}
          </div>
        ) : ex.has_slip ? (
          <div className="row2">
            {cancel}
            {button(t("ได้รับเงินแล้ว"), "confirm", { ok: true })}
          </div>
        ) : (
          cancel
        )
      }
    >
      <Note text={ex.note} />
      <CardAmount label={t("ยอด")} value={baht(ex.amount)} />
      {check && !c.courier && (
        <PhotoButton className="kc-slip-row" src={`/api/orders/${c.orderId}/extras/${ex.id}/slip`} alt={t("สลิป")} title={t("สลิป")}>
          <span className="ic">{kcIcon("receipt", 20)}</span>
          <span className="tx">
            <b>{t("สลิปของลูกค้า")}</b>
            {!!ex.slip_uploaded_at && <small>{t("แนบเมื่อ {0}", { 0: timeTH(ex.slip_uploaded_at) })}</small>}
          </span>
          <em>{t("ดูสลิป")}</em>
        </PhotoButton>
      )}
      {asking && (
        <AskSheet
          title={t("ไม่พบเงิน {0} ใช่ไหม", { 0: baht(ex.amount) })}
          note={t("เช็กในแอปธนาคารก่อน ลูกค้าจะต้องแนบสลิปใหม่")}
          yes={t("ไม่พบเงินเข้า")}
          no={t("กลับไปเช็ก")}
          onYes={() => c.act(`${ex.id}/confirm`, { ok: false })}
          onClose={() => setAsking(false)}
        />
      )}
    </ChatCard>
  );
}

export function ChargeCard({ c, ex }: { c: RoomCtx; ex: Extra }) {
  const shop = c.me === "shop";
  const late = !shop && ex.status === "cancelled" && ex.can_slip && c.open;
  if (["paid", "rejected", "cancelled"].includes(ex.status) && !late) return closed(ex, shop);
  return shop ? <ShopCharge c={c} ex={ex} /> : <CustomerCharge c={c} ex={ex} />;
}
