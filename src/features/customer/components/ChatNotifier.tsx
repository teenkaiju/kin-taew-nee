/**
 * แจ้งข้อความใหม่จากร้านขณะอยู่หน้าอื่น (แคนวาส "ระบบแชท" · แจ้งข้อความใหม่ขณะอยู่หน้าอื่น)
 * - เช็ก /chats/unread ทุก 15 วินาทีตอนเปิดหน้าอยู่ (มี Push เข้า = เช็กทันที) · ไม่เช็กในห้องแชทเอง
 * - ข้อความใหม่กว่าที่เคยเห็น = แถบบนสุด "ชื่อร้าน · #รหัส" + ปุ่มตอบ · จำนวนแชทที่ยังไม่อ่านขึ้นบนแท็บแชท
 */
import { useCallback, useSyncExternalStore } from "react";
import { api } from "@/lib/api.ts";
import { navigate } from "@/app/router.tsx";
import { useSession } from "@/app/session.tsx";
import { usePolling } from "@/lib/polling.ts";
import { toast } from "@/lib/motion.tsx";
import { customerSound } from "@/lib/sound.ts";
import { t } from "@/lib/i18n.ts";

type Unread = {
  chats: number;
  team?: number;
  /** ร้านตอบคำถามก่อนสั่ง */
  asks?: number;
  latest_ask?: { shop_id: string; shop_name: string; body: string; at: number } | null;
  latest: { order_id: string; code: string; shop_name: string; body: string; at: number } | null;
};

let count = 0;
const subs = new Set<() => void>();
function setCount(n: number) {
  if (n === count) return;
  count = n;
  subs.forEach((f) => f());
}
/** จำนวนแชทที่ยังไม่อ่าน (ตัวเลขบนแท็บแชท) */
export function useChatUnread() {
  return useSyncExternalStore(
    (f) => (subs.add(f), () => void subs.delete(f)),
    () => count
  );
}
const SEEN_KEY = "ktn-chat-banner-at";
const seenAt = () => Number(sessionStorage.getItem(SEEN_KEY) ?? 0);

export function ChatNotifier({ path }: { path: string }) {
  const { me } = useSession();
  const signedIn = !!me?.user;
  const inRoom = path.startsWith("/chat/") || path.endsWith("/ask");
  const check = useCallback(async () => {
    const r = await api<Unread>("/chats/unread").catch(() => null);
    if (!r) return;
    setCount(r.chats + (r.asks ?? 0) + (r.team ? 1 : 0)); // ห้องทีมงานนับเป็นหนึ่งแชท
    const q = r.latest_ask;
    const l =
      q && q.at > (r.latest?.at ?? 0)
        ? { ...q, href: `/s/${q.shop_id}/ask`, title: q.shop_name }
        : r.latest && { ...r.latest, href: `/chat/${r.latest.order_id}`, title: `${r.latest.shop_name} · #${r.latest.code}` };
    if (!l) return;
    const first = !sessionStorage.getItem(SEEN_KEY);
    if (l.at <= seenAt()) return;
    sessionStorage.setItem(SEEN_KEY, String(l.at));
    // เปิดแอปครั้งแรกในแท็บนี้: ไม่เด้งของเก่า (ดูได้จากตัวเลขบนแท็บแชท)
    if (first || location.pathname.startsWith("/chat/") || location.pathname.endsWith("/ask")) return;
    customerSound("chat");
    toast(l.body, {
      top: true,
      title: l.title,
      action: { label: t("ตอบ"), run: () => navigate(l.href) },
    });
  }, []);
  // เลขแชทใหม่ต้องไม่ช้าเกิน 1 นาที แม้เปิดทิ้งไว้
  usePolling(check, 15_000, signedIn && !inRoom, 60_000, 60_000);
  return null;
}
