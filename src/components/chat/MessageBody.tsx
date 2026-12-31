/**
 * เนื้อหาของข้อความแต่ละแบบในห้องออเดอร์
 * เพิ่มการ์ดแบบใหม่: ใส่ใน CARDS · เพิ่มแบบที่ไม่ใช่การ์ด (รูป สติกเกอร์): ใส่ใน PLAIN · ชื่อ = kind ที่เซิร์ฟเวอร์ส่งมา
 * แบบที่ไม่รู้จักแสดงเป็นข้อความธรรมดา
 */
import type { ReactNode } from "react";
import type { Msg } from "@/components/chat/types.ts";
import type { OrderRoom } from "@/components/chat/useOrderRoom.ts";
import { Rich } from "@/components/ChatRoomParts.tsx";
import { ArrivedCard, ExtraCard, ProblemCard, SharedOrderCard, SpotCard, SwapCard } from "@/components/OrderRoomCards.tsx";
import { ChatPhoto } from "@/components/PhotoViewer.tsx";
import { t } from "@/lib/i18n.ts";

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
};
const PLAIN: Record<string, Draw> = {
  image: ({ m, room, peerName }) => (
    <ChatPhoto
      src={`/api/orders/${room.ctx.orderId}/messages/${m.id}/photo`}
      at={m.created_at}
      title={m.mine ? t("คุณ") : peerName}
      note={t("รูปในแชทลบพร้อมแชท 24 ชม. หลังออเดอร์จบ · บันทึกเก็บไว้ได้")}
    />
  ),
};

export function messageBody(m: Msg, room: OrderRoom, peerName: string): { content: ReactNode; wide: boolean } {
  const p = { m, meta: m.meta ?? {}, room, peerName };
  const card = CARDS[m.kind ?? ""]?.(p);
  if (card) return { content: card, wide: true };
  const content = PLAIN[m.kind ?? ""]?.(p) ?? (
    <span className="kc-bub">
      <Rich text={m.body} />
    </span>
  );
  return { content, wide: false };
}
