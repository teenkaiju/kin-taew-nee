import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { api, isOffline } from "@/lib/api.ts";
import { rememberSignedIn } from "@/lib/prefetch.ts";
import { forgetRecent } from "@/lib/recent.ts";
import { bindChat } from "@/lib/outbox.ts";

export type Me = {
  user: {
    id: string;
    email: string;
    name: string;
    /** ชื่อเล่น: ร้านใช้เรียกตอนอาหารเสร็จ */
    nickname?: string | null;
    /** ที่ส่งประจำ (ค่าเริ่มต้นตอนให้ร้านส่ง) */
    home_note?: string | null;
    promo_opt_in?: boolean;
    avatar_url: string | null;
    role: "customer" | "admin";
    /** บัญชีทดลอง (ใช้ร่วมกันทุกคน สั่งได้เฉพาะร้านทดลอง) */
    is_demo?: boolean;
    /** เข้าสู่ระบบด้วยอะไร */
    via?: "google" | "line" | "apple" | "dev" | "demo" | null;
  } | null;
  /** ยังต้องทำก่อนใช้งาน: ยอมรับข้อกำหนดลูกค้า (new/update) · ข้อกำหนดร้าน · กรอกชื่อ-ชื่อเล่น */
  needs?: { terms: "new" | "update" | null; shop_terms: boolean; profile: boolean };
  /** แอดมินที่เข้าทางอื่น ต้องเข้าใหม่ด้วย Google */
  admin_reauth?: boolean;
  demo_admin?: boolean;
  /** เจ้าของร้านเอาบัญชีนี้ออกจากทีม (ภายใน 14 วัน) */
  removed_from?: { name: string; at: number } | null;
  shop: { id: string; name: string; status: string; is_open: number } | null;
  /** เป็นพนักงานร้านไหนอยู่ (หน้าร้าน/ครัว หรือพนักงานส่ง) */
  staff?: { id: string; name: string; role: "front" | "delivery" } | null;
  /** โดนธง: ร้านต้องยืนยันก่อนทำ · clean = สั่งปกติแล้วกี่ครั้งจาก need */
  verify?: { clean: number; need: number } | null;
  /** แจ้งเตือนในแอปที่ยังไม่อ่าน */
  unread?: number;
};

const Ctx = createContext<{ me: Me | null; offline: boolean; reload: () => Promise<void> }>({ me: null, offline: false, reload: async () => {} });

export function SessionProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Me | null>(null);
  // เปิดเว็บมาแล้วเน็ตหลุด: ยังไม่รู้ว่าเข้าสู่ระบบอยู่ไหม (ห้ามถือว่าออกจากระบบ)
  const [offline, setOffline] = useState(false);
  const userId = useRef<string | null | undefined>(undefined);
  const reload = useCallback(async () => {
    // เน็ตสะดุดไม่ถือว่าออกจากระบบ: ลองใหม่ก่อน แล้วค่อยถือว่ายังไม่ล็อกอิน
    for (let i = 0; i < 3; i++) {
      try {
        const next = await api<Me>("/me");
        rememberSignedIn(Boolean(next.user));
        // เข้า/ออก/เปลี่ยนบัญชี → ลืมข้อมูลที่จำไว้ของคนก่อน
        const id = next.user?.id ?? null;
        if (userId.current !== undefined && userId.current !== id) forgetRecent();
        if (userId.current !== id) bindChat(id);
        userId.current = id;
        setMe(next);
        setOffline(false);
        return;
      } catch (e) {
        if (isOffline(e) && i > 0) return setOffline(true);
        await new Promise((r) => setTimeout(r, 800 * (i + 1)));
      }
    }
    setMe((prev) => prev ?? { user: null, shop: null });
  }, []);
  useEffect(() => {
    reload();
    const onVisible = () => document.visibilityState === "visible" && reload();
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [reload]);
  return <Ctx.Provider value={{ me, offline, reload }}>{children}</Ctx.Provider>;
}

export const useSession = () => useContext(Ctx);
