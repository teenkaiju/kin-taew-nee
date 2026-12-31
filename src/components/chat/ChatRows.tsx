/** แถวในห้องแชทออเดอร์ เรียงตามเวลา: ป้ายวัน ข้อความ การ์ดออเดอร์ บรรทัดสถานะ ข้อความรอส่ง และกำลังพิมพ์ */
import type { ReactNode } from "react";
import { messageBody, quoteWho } from "@/components/chat/MessageBody.tsx";
import { QuoteBox } from "@/components/ChatReply.tsx";
import { MoreButton } from "@/components/MessageMenu.tsx";
import type { MessageActions } from "@/components/useMessageActions.tsx";
import type { ChatEvent, Msg } from "@/components/chat/types.ts";
import type { OrderRoom } from "@/components/chat/useOrderRoom.ts";
import { dayLabel, Receipt, receiptMarks, sameGroup, TypingDots } from "@/components/ChatBits.tsx";
import { kcIcon } from "@/components/kc-icons.tsx";
import { PhotoNote, PhotoRow, waiting, type Pic } from "@/components/ChatPhotos.tsx";
import { PendingMsg } from "@/components/ChatRoomParts.tsx";
import { NEWS, NewsCard, PlacedCard, RefundCard } from "@/components/OrderRoomCards.tsx";
import { timeTH } from "@/lib/api.ts";
import { t } from "@/lib/i18n.ts";
import type { OutItem } from "@/lib/outbox-core.ts";
import { PHOTO_GAP, photoRun } from "@/lib/photo-groups.ts";

type Item = { at: number; m?: Msg; ev?: ChatEvent };

/** ข้อความ + บรรทัดสถานะ · การ์ดออเดอร์ขึ้นเองตอนลูกค้าจ่าย · เรื่องคืนเงินต่อท้ายบรรทัดยกเลิก (ทั้งคู่อ่านจากออเดอร์ ไม่ใช่ข้อความ) */
function roomItems({ msgs, events, order }: OrderRoom): Item[] {
  const placed: ChatEvent[] = order?.placed_at ? [{ at: order.placed_at, text: "", key: "placed" }] : [];
  const refund = order?.refund ? events.filter((e) => e.key === "cancelled" || e.key === "rejected").map((e) => ({ ...e, key: "refund" })) : [];
  const items: Item[] = [...[...placed, ...events, ...refund].map((ev) => ({ at: ev.at, ev })), ...(msgs ?? []).map((m) => ({ at: m.created_at, m }))];
  return items.sort((a, b) => a.at - b.at || (a.ev ? -1 : 0) - (b.ev ? -1 : 0));
}

/** ร้านเห็นชื่อคนในทีมที่ตอบ · ลูกค้าเห็นว่าเป็นร้านหรือคนส่ง */
function whoSaid(m: Msg, me: OrderRoom["me"], peerName: string) {
  if (m.mine) return m.by && !m.by.me && m.by.name ? `${m.by.name}${m.by.role === "courier" ? ` ${t("คนส่ง")}` : ""}` : "";
  if (me === "shop") return peerName;
  return m.by?.role === "courier" ? t("คนส่ง") : t("ร้าน");
}

/** คนละคนในร้านพิมพ์ติดกัน: แยกกลุ่ม จะได้เห็นชื่อครบ */
const authorKey = (m?: Msg) => (m?.by ? (m.by.name ?? m.by.role) : "");

/** ร้านใส่หมายเหตุในออเดอร์แล้ว · ร้านแตะเพื่อแก้หรือลบ */
function NoteRow({ ev, shop, onEdit }: { ev: ChatEvent; shop: boolean; onEdit?: (id: string) => void }) {
  const inside = (
    <>
      {kcIcon("note", 16)}
      <span>
        {shop ? t("ใส่ในออเดอร์แล้ว: {0}", { 0: ev.note ?? "" }) : t("ร้านใส่ในออเดอร์แล้ว: {0}", { 0: ev.note ?? "" })} · {timeTH(ev.at)}
      </span>
    </>
  );
  return onEdit && ev.note_id ? (
    <button type="button" className="kc-sys" aria-haspopup="dialog" onClick={() => onEdit(ev.note_id!)}>
      {inside}
    </button>
  ) : (
    <div className="kc-sys">{inside}</div>
  );
}

function EventRow({ ev, room, news }: { ev: ChatEvent; room: OrderRoom; news?: ChatEvent }) {
  const card =
    ev.key === "placed" ? (
      <PlacedCard c={room.ctx} />
    ) : ev.key === "refund" ? (
      <RefundCard c={room.ctx} />
    ) : ev === news ? (
      <NewsCard k={ev.key!} at={ev.at} />
    ) : null;
  if (room.order && card) return <div className="kc-msg wide">{card}</div>;
  const done = /จบ|ส่งถึง|พร้อม|เสิร์ฟ/.test(ev.text);
  return (
    <div className={`kc-sys${done ? " ok" : ""}`}>
      {timeTH(ev.at)} · {t(ev.text)}
    </div>
  );
}

/** รูปของข้อความ (แถวรูป ตัวดูรูป และรูปทั้งหมดในห้องใช้ร่วมกัน) */
export const picOf = (m: Msg, room: OrderRoom, peerName: string): Pic => ({
  id: m.id,
  src: `/api/orders/${room.ctx.orderId}/messages/${m.id}/photo`,
  who: m.mine ? t("คุณ") : room.me === "customer" && m.by?.role === "courier" ? t("คนส่ง") : peerName,
  at: m.created_at,
  w: m.meta?.w,
  h: m.meta?.h,
});

type RowProps = {
  m: Msg;
  /** รูปที่อยู่แถวเดียวกัน (m = รูปท้ายแถว) · ว่าง = ไม่ใช่รูป */
  photos: Msg[];
  /** รูปที่กำลังส่งซึ่งต่อท้ายแถวนี้ */
  tail: OutItem[];
  next?: Msg;
  read?: boolean;
  room: OrderRoom;
  peerName: string;
  onPhoto: (id: string) => void;
};
function MessageRow({ m, photos, tail, next, read, room, peerName, onPhoto }: RowProps) {
  // แถวรูป: เมนูอยู่ที่รูปแต่ละใบ · หลายรูปไม่มีปุ่ม ⋯ (ใช้ปุ่มในตัวดูรูป)
  const menu = m.kind !== "unsent" && photos.length < 2 && !tail.length;
  const { content, wide } = photos.length
    ? {
        content: <PhotoRow pics={[...photos.map((x) => picOf(x, room, peerName)), ...tail.map(waiting)]} onOpen={onPhoto} onRetry={room.retry} />,
        wide: false,
      }
    : messageBody(m, room, peerName);
  const who = whoSaid(m, room.me, peerName);
  // ข้อความติดกันในนาทีเดียวกันโชว์เวลาครั้งเดียว
  const joined = read === undefined && sameGroup(m, next) && authorKey(m) === authorKey(next);
  return (
    <div className={`kc-msg${m.mine ? " mine" : ""}${wide ? " wide" : ""}${joined ? " joined" : ""}${room.isNew(m.id) ? " an-in" : ""}`}>
      <div className="kc-line" data-mid={photos.length > 1 ? undefined : m.id}>
        {content}
        {menu && <MoreButton />}
      </div>
      {tail.length ? (
        <PhotoNote items={tail} onDrop={room.drop} />
      ) : (
        !joined && (
          <span className="kc-meta">
            {who ? `${who} · ${timeTH(m.created_at)}` : timeTH(m.created_at)}
            {read !== undefined && <Receipt read={read} />}
          </span>
        )
      )}
    </div>
  );
}

/** รูปที่กำลังส่งซึ่งอยู่หน้าคิว */
function photosFirst(pending: OutItem[]) {
  const end = pending.findIndex((p) => !p.file);
  return end < 0 ? pending : pending.slice(0, end);
}

type RowsProps = {
  room: OrderRoom;
  peerName: string;
  onPhoto: (id: string) => void;
  actions: MessageActions;
  /** ร้าน: แก้หมายเหตุที่ใส่ในออเดอร์ */ onNote?: (id: string) => void;
};
export function ChatRows({ room, peerName, onPhoto, actions, onNote }: RowsProps) {
  const { me, msgs, events, pending } = room;
  const items = msgs === null ? [] : roomItems(room);
  // ลูกค้า: ข่าวล่าสุดของออเดอร์เป็นการ์ด ข่าวก่อนหน้าเป็นบรรทัดเล็ก
  const news = me === "customer" ? events.filter((e) => NEWS[e.key ?? ""]).at(-1) : undefined;
  // คำว่า อ่านแล้ว/ส่งแล้ว ขึ้นเฉพาะตัวล่าสุด
  const said = items.flatMap((x) => (x.m ? [x.m] : []));
  const marks = receiptMarks(said, (m) => room.peerSeen > m.created_at);

  const rows: ReactNode[] = [];
  let lastDay = "";
  const divider = (at: number) => {
    const day = new Date(at * 1000).toDateString();
    if (day === lastDay) return;
    lastDay = day;
    rows.push(
      <div key={`d-${day}`} className="kc-day">
        {dayLabel(at)}
      </div>
    );
  };
  const list = items.map((x) => x.m);
  const sending = photosFirst(pending);
  let drawn = 0;
  let skipTo = 0;
  for (const [n, { at, m: first, ev }] of items.entries()) {
    if (n < skipTo) continue;
    divider(at);
    if (ev?.key === "note") rows.push(<NoteRow key={`n-${ev.note_id}`} ev={ev} shop={me === "shop"} onEdit={onNote} />);
    else if (ev) rows.push(<EventRow key={`e-${ev.at}-${ev.key}-${ev.text}`} ev={ev} room={room} news={news} />);
    if (!first) continue;
    // รูปติดกันของคนเดียวกันอยู่แถวเดียว · รูปที่กำลังส่งต่อท้ายแถวของตัวเอง
    const run = photoRun(list, n, authorKey);
    skipTo = n + Math.max(run, 1);
    const photos = list.slice(n, n + run) as Msg[];
    const m = photos.at(-1) ?? first;
    const mine = run && skipTo === items.length && m.mine && sending[0] && sending[0].at - m.created_at <= PHOTO_GAP;
    const tail = mine ? sending : [];
    drawn += tail.length;
    rows.push(
      <MessageRow
        key={first.id}
        m={m}
        photos={photos}
        tail={tail}
        next={items[skipTo]?.m}
        read={m.mine ? marks.get(said.indexOf(m)) : undefined}
        room={room}
        peerName={peerName}
        onPhoto={onPhoto}
      />
    );
  }
  if (sending.length && !drawn) {
    divider(sending[0].at);
    drawn = sending.length;
    rows.push(
      <div key="sending" className="kc-msg mine">
        <PhotoRow pics={sending.map(waiting)} onOpen={onPhoto} onRetry={room.retry} />
        <PhotoNote items={sending} onDrop={room.drop} />
      </div>
    );
  }
  for (const [n, p] of pending.entries()) {
    if (n < drawn) continue;
    divider(p.at);
    const q = actions.quoteFor(p);
    rows.push(
      <PendingMsg
        key={p.key}
        item={p}
        next={pending[n + 1]}
        onRetry={room.retry}
        onDrop={room.drop}
        onEdit={(body) => (room.setText(body), actions.again(p))}
        quote={q && <QuoteBox q={q} who={quoteWho(q, me, peerName)} />}
      />
    );
  }
  if (room.open && room.peerTyping) rows.push(<TypingDots key="typing" name={me === "shop" ? peerName : t("ร้าน")} />);
  return <>{rows}</>;
}
