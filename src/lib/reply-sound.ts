import { useCallback, useRef } from "react";
import type { ChatResp } from "@/components/ChatPanel.tsx";
import { customerSound } from "@/lib/sound.ts";

/** ร้านตอบระหว่างเปิดห้องอยู่ = เสียงแชท (ครั้งแรกที่โหลดห้อง และแชทที่ปิดเสียงไว้ ไม่ดัง) */
export function useReplySound(orderId: string) {
  const seen = useRef<{ order: string; id: string } | null>(null);
  return useCallback(
    (r: ChatResp) => {
      const id = r.messages.filter((m) => !m.mine).at(-1)?.id ?? "";
      if (seen.current?.order === orderId && id && id !== seen.current.id && !r.muted) customerSound("chat");
      seen.current = { order: orderId, id };
    },
    [orderId]
  );
}
