/**
 * เนื้อหาของข้อความแต่ละแบบในห้องออเดอร์
 * เพิ่มการ์ดแบบใหม่: ใส่ใน CARDS · เพิ่มแบบที่ไม่ใช่การ์ด: ใส่ใน PLAIN · ชื่อ = kind ที่เซิร์ฟเวอร์ส่งมา
 * รูปรวมเป็นแถว จึงวาดที่ ChatRows.tsx (PhotoRow)
 * แบบที่ไม่รู้จักแสดงเป็นข้อความธรรมดา
 */
import type { ReactNode } from "react";
import type { Msg } from "@/components/chat/types.ts";
import { QuoteBox, UnsentBubble, type Quote } from "@/components/ChatReply.tsx";
import type { OrderRoom } from "@/components/chat/useOrderRoom.ts";
import { Rich } from "@/components/ChatRoomParts.tsx";
import { t } from "@/lib/i18n.ts";
import { Sticker, stickerOf } from "@/components/Stickers.tsx";
import { ChargeCard } from "@/components/ChargeCard.tsx";
import { ArrivedCard, ExtraCard, ProblemCard, SharedOrderCard, SpotCard, SwapCard } from "@/components/OrderRoomCards.tsx";

type Draw = (p: { m: Msg; meta: any; room: OrderRoom; peerName: string }) => ReactNode;

/** การ์ด (เต็มความกว้าง) · คืน null = แสดงเป็นข้อความแทน */
const CARDS: Record<string, Draw> = {
  order: ({ meta }) => <SharedOrderCard meta={meta} />,
  pickup: ({ meta }) => <SpotCard meta={meta} />,
  swap: ({ m, meta, room }) => <SwapCard c={room.ctx} meta={meta} onAnswer={(yes) => room.answerSwap(m.id, yes)} />,
  problem: ({ m, meta, room }) => <ProblemCard c={room.ctx} meta={meta} body={m.body} />,
  arrived: ({ meta, room }) => <ArrivedCard c={room.ctx} meta={meta} />,
  extra: ({ meta, room }) => {
    const ex = room.extras.find((e) => e.id === meta.extra_id);
    return ex ? <ExtraCard c={room.ctx} ex={ex} /> : null;
  },
  charge: ({ meta, room }) => {
    const ex = room.extras.find((e) => e.id === meta.extra_id);
    return ex ? <ChargeCard c={room.ctx} ex={ex} /> : null;
  },
};
/** ใครพิมพ์ข้อความที่ถูกตอบ: เราเอง คนอื่นในร้าน ลูกค้า ร้าน หรือคนส่ง */
export const quoteWho = (q: Pick<Quote, "mine" | "by">, me: OrderRoom["me"], peerName: string) =>
  q.mine ? (!q.by?.me && q.by?.name) || t("คุณ") : me === "customer" && q.by?.role === "courier" ? t("คนส่ง") : peerName;

const PLAIN: Record<string, Draw> = {
  unsent: ({ m, room, peerName }) => <UnsentBubble who={m.mine && (!m.by || m.by.me) ? undefined : quoteWho(m as Quote, room.me, peerName)} />,
};

export function messageBody(m: Msg, room: OrderRoom, peerName: string): { content: ReactNode; wide: boolean } {
  const p = { m, meta: m.meta ?? {}, room, peerName };
  const card = CARDS[m.kind ?? ""]?.(p);
  if (card) return { content: card, wide: true };
  const quote = m.reply && <QuoteBox q={m.reply} who={quoteWho(m.reply, room.me, peerName)} />;
  const code = stickerOf(m);
  if (code)
    return {
      content: (
        <span className="kc-bare">
          {quote}
          <Sticker code={code} />
        </span>
      ),
      wide: false,
    };
  const content = PLAIN[m.kind ?? ""]?.(p) ?? (
    <span className="kc-bub">
      {quote}
      <Rich text={m.body} />
    </span>
  );
  return { content, wide: false };
}
