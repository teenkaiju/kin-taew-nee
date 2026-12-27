/** ชิ้นส่วนที่ใช้ร่วมกันของห้องแชทและหน้ารวมแชท: ใครพิมพ์ล่าสุด และสถานะส่งแล้ว/อ่านแล้ว */
import { locale, t } from "@/lib/i18n.ts";

/** ✓ = ส่งแล้ว · ✓✓ = อ่านแล้ว · มีคำกำกับเสมอ ไม่ใช้สีหรือรูปอย่างเดียว */
export function Receipt({ read, word = true }: { read: boolean; word?: boolean }) {
  return (
    <span className={`kc-receipt${read ? " read" : ""}`}>
      <svg
        width="16"
        height="11"
        viewBox="0 0 16 11"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d={read ? "M1 6l3 3 6.5-7M7.5 8.6l.6.6L15 2" : "M3.5 6l3 3L13 2"} />
      </svg>
      <span className={word ? undefined : "sr-only"}>{read ? t("อ่านแล้ว") : t("ส่งแล้ว")}</span>
    </span>
  );
}

export type LastMsg = { body: string; mine: boolean; read?: boolean; at?: number };

/** ข้อความล่าสุดในหน้ารวมแชท บอกเสมอว่าใครพิมพ์: "✓✓ คุณ: …" หรือ "ร้าน: …" */
export function LastLine({ last, peer }: { last: LastMsg; peer: string }) {
  return (
    <>
      {last.mine && last.read !== undefined && <Receipt read={last.read} word={false} />}
      <span className="kc-who">{last.mine ? t("คุณ") : peer}:</span> {last.body}
    </>
  );
}

/** ตัวท้ายสุดที่ตรงเงื่อนไข (Safari เก่ายังไม่มี findLastIndex) */
function lastWhere<T>(list: T[], ok: (x: T) => boolean) {
  for (let i = list.length - 1; i >= 0; i--) if (ok(list[i])) return i;
  return -1;
}

type Said = { mine: boolean; created_at: number };
/** ข้อความของเราที่ต้องมีคำว่า อ่านแล้ว/ส่งแล้ว กำกับ: ตัวล่าสุดที่อ่านแล้ว และตัวล่าสุดสุดถ้ายังไม่อ่าน (ไม่ขึ้นทุกบรรทัดจนรก) */
export function receiptMarks(list: Said[], isRead: (m: Said) => boolean): Map<number, boolean> {
  const marks = new Map<number, boolean>();
  const last = lastWhere(list, (m) => m.mine);
  if (last < 0) return marks;
  if (isRead(list[last])) return marks.set(last, true);
  marks.set(last, false);
  const read = lastWhere(list, (m) => m.mine && isRead(m));
  return read >= 0 ? marks.set(read, true) : marks;
}

/** ข้อความติดกันของคนเดียวกันในนาทีเดียวกัน = กลุ่มเดียว โชว์เวลาแค่ตัวท้าย */
export const sameGroup = (a: Said | undefined, b: Said | undefined) =>
  !!a && !!b && a.mine === b.mine && Math.floor(a.created_at / 60) === Math.floor(b.created_at / 60);

/** ข้อความที่เพิ่งกดส่ง ยังรอเซิร์ฟเวอร์ตอบ */
export function Sending({ body }: { body: string }) {
  return (
    <div className="kc-msg mine">
      <span className="kc-bub">{body}</span>
      <span className="kc-meta">{t("กำลังส่ง")}</span>
    </div>
  );
}

/** ป้ายวันคั่นข้อความ: วันนี้ · เมื่อวาน · วันที่ */
export function dayLabel(sec: number) {
  const d = new Date(sec * 1000);
  const today = new Date();
  const y = new Date();
  y.setDate(today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return t("วันนี้");
  if (d.toDateString() === y.toDateString()) return t("เมื่อวาน");
  return d.toLocaleDateString(locale(), { day: "numeric", month: "short" });
}

/** อีกฝั่งกำลังพิมพ์ */
export function TypingDots({ name }: { name: string }) {
  return (
    <div className="kc-msg an-in">
      <span className="kc-bub kc-typing" aria-hidden="true">
        <i />
        <i />
        <i />
      </span>
      <span className="sr-only">{t("{name} กำลังพิมพ์", { name })}</span>
    </div>
  );
}
