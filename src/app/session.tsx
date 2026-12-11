import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { api } from "@/lib/api.ts";

export type Me = {
  user: { id: string; email: string; name: string; avatar_url: string | null; role: "customer" | "admin" } | null;
  shop: { id: string; name: string; status: string; is_open: number } | null;
  /** เป็นพนักงานร้านไหนอยู่ (หน้าร้าน/ครัว หรือพนักงานส่ง) */
  staff?: { id: string; name: string; role: "front" | "delivery" } | null;
  /** โดนธง: ร้านต้องยืนยันก่อนทำ · clean = สั่งปกติแล้วกี่ครั้งจาก need */
  verify?: { clean: number; need: number } | null;
  /** แจ้งเตือนในแอปที่ยังไม่อ่าน */
  unread?: number;
};

const Ctx = createContext<{ me: Me | null; reload: () => Promise<void> }>({ me: null, reload: async () => {} });

export function SessionProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Me | null>(null);
  const reload = useCallback(async () => {
    // เน็ตสะดุดไม่ถือว่าออกจากระบบ: ลองใหม่ก่อน แล้วค่อยถือว่ายังไม่ล็อกอิน
    for (let i = 0; i < 3; i++) {
      try {
        setMe(await api<Me>("/me"));
        return;
      } catch {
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
  return <Ctx.Provider value={{ me, reload }}>{children}</Ctx.Provider>;
}

export const useSession = () => useContext(Ctx);
