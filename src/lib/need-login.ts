import { useEffect } from "react";
import { navigate } from "@/app/router.tsx";
import { useSession } from "@/app/session.tsx";

/**
 * หน้าที่ต้องเข้าสู่ระบบก่อน: รู้แล้วว่ายังไม่ได้เข้า → ไปหน้าเข้าสู่ระบบ แล้วกลับมาหน้าเดิม
 * (ผูกกับผลตอบของ /me ไม่ใช่รหัสผู้ใช้: ตอนเปิดหน้านี้ตรง ๆ รหัสผู้ใช้ว่างทั้งก่อนและหลังโหลด effect จะไม่ทำงานซ้ำ)
 */
export function useNeedLogin(next: string): boolean {
  const { me } = useSession();
  const out = !!me && !me.user;
  useEffect(() => {
    if (out) navigate(`/login?next=${encodeURIComponent(next)}`, true);
  }, [out, next]);
  return out;
}
