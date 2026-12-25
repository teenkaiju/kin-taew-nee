import { t } from "@/lib/i18n.ts";
import type { Chat } from "@/features/customer/pages/ChatsPage.tsx";

/** แถว "ทีมงานกินแถวนี้" · last ว่าง = ยังไม่เคยคุย */
export type TeamRow = { unread: number; last: { body: string; mine: boolean; at: number } | null };
/** ห้องทีมงานเรียงตามเวลาข้อความล่าสุดปนกับแชทร้าน · ยังไม่เคยคุย = ท้ายสุด */
export const teamIndex = (chats: Chat[], team?: TeamRow | null) => {
  const at = team?.last?.at;
  const i = at == null ? -1 : chats.findIndex((c) => (c.last_at ?? c.created_at) < at);
  return i < 0 ? chats.length : i;
};
export const teamWords = (team?: TeamRow | null) => (team?.last ? `${team.last.mine ? t("คุณ: ") : ""}${team.last.body}` : t("มีปัญหาหรือสงสัยอะไร ทักทีมงานได้"));
