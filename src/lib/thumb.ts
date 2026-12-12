/**
 * URL รูปเล็กสำหรับการ์ด (รูปร้าน 480×270, รูปเมนู 320) — เซิร์ฟเวอร์ส่งรูปเล็กถ้ามี ถ้าไม่มี (รูปเก่า) ส่งรูปเต็มแทน
 * รูปอื่น (ไฟล์ static ของเว็บ, แบนเนอร์) ใช้ URL เดิม
 */
export const thumbUrl = (url: string | null | undefined) => (url && url.startsWith("/api/img/") ? `${url}?s=sm` : (url ?? null));
