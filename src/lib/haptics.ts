/**
 * สั่นเบา ๆ เมื่อกดปุ่ม (เหมือน haptic ในแอป iOS)
 * ใช้ navigator.vibrate ซึ่งมีบน Android (Chrome ฯลฯ) · Safari บน iPhone ไม่รองรับ จึงเงียบไปเฉย ๆ
 * ไม่สั่นถ้าผู้ใช้ตั้งลดการเคลื่อนไหว
 */
type Kind = "light" | "select" | "success" | "warning";
const PATTERN: Record<Kind, number | number[]> = { light: 8, select: 5, success: [10, 40, 14], warning: [18, 50, 18] };

export function haptic(kind: Kind = "light") {
  if (typeof navigator === "undefined" || typeof navigator.vibrate !== "function") return;
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
  try {
    navigator.vibrate(PATTERN[kind]);
  } catch {
    // บางเบราว์เซอร์ห้ามสั่นก่อนผู้ใช้แตะหน้าจอ: ไม่เป็นไร
  }
}

/** ฟังการแตะทั้งหน้าในแอปลูกค้า (.cust): ปุ่ม ชิป แท็บ = สั่นเบา · ปุ่มที่ถูกปิดไม่สั่น */
export function installTapHaptics() {
  if (typeof document === "undefined" || typeof navigator.vibrate !== "function") return;
  document.addEventListener(
    "click",
    (e) => {
      const el = (e.target as Element | null)?.closest?.("button, .chip, .cust-tabbar a, .btn, [role=tab]");
      if (!el || !el.closest(".cust") || (el as HTMLButtonElement).disabled) return;
      haptic(el.matches(".chip, [role=tab], .cust-tabbar a") ? "select" : "light");
    },
    { capture: true, passive: true }
  );
}
