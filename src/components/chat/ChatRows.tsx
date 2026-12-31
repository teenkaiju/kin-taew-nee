/** แถวในห้องแชทออเดอร์ เรียงตามเวลา: ป้ายวัน ข้อความ การ์ดออเดอร์ บรรทัดสถานะ ข้อความรอส่ง และกำลังพิมพ์ */
import type { ReactNode } from "react";
import { messageBody } from "@/components/chat/MessageBody.tsx";
import type { ChatEvent, Msg } from "@/components/chat/types.ts";
import type { OrderRoom } from "@/components/chat/useOrderRoom.ts";
import { dayLabel, Receipt, receiptMarks, sameGroup, TypingDots } from "@/components/ChatBits.tsx";
import { PendingMsg } from "@/components/ChatRoomParts.tsx";
import { NEWS, NewsCard, PlacedCard, RefundCard } from "@/components/OrderRoomCards.tsx";
import { timeTH } from "@/lib/api.ts";
import { t } from "@/lib/i18n.ts";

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

function MessageRow({ m, next, read, room, peerName }: { m: Msg; next?: Msg; read?: boolean; room: OrderRoom; peerName: string }) {
  const { content, wide } = messageBody(m, room, peerName);
  const who = whoSaid(m, room.me, peerName);
  // ข้อความติดกันในนาทีเดียวกันโชว์เวลาครั้งเดียว
  const joined = read === undefined && sameGroup(m, next) && authorKey(m) === authorKey(next);
  return (
    <div className={`kc-msg${m.mine ? " mine" : ""}${wide ? " wide" : ""}${joined ? " joined" : ""}${room.isNew(m.id) ? " an-in" : ""}`}>
      {content}
      {!joined && (
        <span className="kc-meta">
          {who ? `${who} · ${timeTH(m.created_at)}` : timeTH(m.created_at)}
          {read !== undefined && <Receipt read={read} />}
        </span>
      )}
    </div>
  );
}

export function ChatRows({ room, peerName }: { room: OrderRoom; peerName: string }) {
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
  for (const [n, { at, m, ev }] of items.entries()) {
    divider(at);
    if (ev) rows.push(<EventRow key={`e-${ev.at}-${ev.key}-${ev.text}`} ev={ev} room={room} news={news} />);
    if (m)
      rows.push(<MessageRow key={m.id} m={m} next={items[n + 1]?.m} read={m.mine ? marks.get(said.indexOf(m)) : undefined} room={room} peerName={peerName} />);
  }
  for (const [n, p] of pending.entries()) {
    divider(p.at);
    rows.push(<PendingMsg key={p.key} item={p} next={pending[n + 1]} onRetry={room.retry} onDrop={room.drop} onEdit={room.setText} />);
  }
  if (room.open && room.peerTyping) rows.push(<TypingDots key="typing" name={me === "shop" ? peerName : t("ร้าน")} />);
  return <>{rows}</>;
}
