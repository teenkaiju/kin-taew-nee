import type { LastMsg } from "@/components/ChatBits.tsx";
import type { Chat } from "@/features/customer/pages/ChatsPage.tsx";

/** แถว "ทีมงานกินแถวนี้" · last ว่าง = ยังไม่เคยคุย */
export type TeamRow = { unread: number; last: (LastMsg & { at: number }) | null };
/** ลูกค้าถามร้านก่อนสั่ง (/s/:id/ask) */
export type AskRow = { shop_id: string; shop_name: string; last_at: number; last: (LastMsg & { at: number }) | null; unread: number; deletes_at: number };

export type ChatEntry = { at: number | null; chat?: Chat; ask?: AskRow; team?: true };
/** รวมทุกห้องเป็นรายการเดียว ล่าสุดอยู่บน เหมือนแอปแชททั่วไป · ทีมงานที่ยังไม่เคยคุย = ท้ายสุด */
export function chatEntries(chats: Chat[], asks: AskRow[], team?: TeamRow | null): ChatEntry[] {
  const list: ChatEntry[] = [
    ...chats.map((chat) => ({ at: chat.last_at ?? chat.created_at, chat })),
    ...asks.map((ask) => ({ at: ask.last_at, ask })),
    { at: team?.last?.at ?? null, team: true as const },
  ];
  return list.sort((a, b) => (b.at ?? 0) - (a.at ?? 0));
}
