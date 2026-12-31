/** ตอบกลับข้อความ ใช้ทุกห้องแชท (#212): ข้อความเดิมย่อในกล่อง แถบเหนือช่องพิมพ์ และกล่อง "ยกเลิกข้อความแล้ว" */
import type { Author } from "@/components/chat/types.ts";
import { Sticker, stickerName, stickerOf } from "@/components/Stickers.tsx";
import { kcIcon, type KcIcon } from "@/components/kc-icons.tsx";
import { t } from "@/lib/i18n.ts";

/** ข้อความเดิมแบบย่อจากเซิร์ฟเวอร์ (worker/services/chat-reply.ts) · gone = ลบหรือยกเลิกไปแล้ว */
export type Quote = {
  id: string;
  body: string;
  kind: string;
  mine: boolean;
  gone?: "deleted" | "unsent";
  sticker?: string;
  by?: Author | null;
  author_name?: string | null;
};

const ICON: Record<string, KcIcon> = {
  image: "photo",
  extra: "qr",
  charge: "qr",
  order: "receipt",
  pickup: "pin",
  arrived: "store",
  problem: "flag",
  swap: "swap",
};

export function quoteText(q: Quote) {
  if (q.gone === "deleted") return t("ข้อความเดิมถูกลบแล้ว");
  if (q.gone === "unsent" || q.kind === "unsent") return t("ข้อความเดิมถูกยกเลิก");
  const code = stickerOf(q);
  if (code) return stickerName(code);
  return q.kind === "image" ? t("รูปภาพ") : q.kind === "text" ? q.body : t(q.body);
}

function Inside({ q, who }: { q: Quote; who: string }) {
  const icon = q.gone ? undefined : ICON[q.kind];
  const code = q.gone ? undefined : stickerOf(q);
  return (
    <>
      {code && <Sticker code={code} small />}
      {icon && <span className="ic">{kcIcon(icon, 18)}</span>}
      <span className="tx">
        <b>{who}</b>
        <span>{quoteText(q)}</span>
      </span>
    </>
  );
}

/** เลื่อนไปที่ข้อความเดิมในห้องเดียวกัน แล้วเน้นให้เห็นครู่หนึ่ง */
function jump(from: HTMLElement, id: string) {
  const list = from.closest(".kc-list, .chat-list");
  const key = CSS.escape(id);
  const el = list?.querySelector(`[data-mid="${key}"], [data-pics~="${key}"]`);
  if (!el) return;
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  el.scrollIntoView({ block: "center", behavior: calm ? "auto" : "smooth" });
  el.classList.add("kc-hit");
  setTimeout(() => el.classList.remove("kc-hit"), 1400);
}

/** ข้อความเดิม 1 บรรทัดในกล่องข้อความ · แตะแล้วเลื่อนไปที่ข้อความเดิม */
export function QuoteBox({ q, who }: { q: Quote; who: string }) {
  if (q.gone)
    return (
      <span className="kc-quote">
        <Inside q={q} who={who} />
      </span>
    );
  return (
    <button type="button" className="kc-quote" onClick={(e) => jump(e.currentTarget, q.id)}>
      <span className="sr-only">{t("ตอบกลับ")}</span>
      <Inside q={q} who={who} />
    </button>
  );
}

/** แถบเหนือช่องพิมพ์: กำลังตอบใคร ข้อความไหน */
export function ReplyBar({ q, who, onClose }: { q: Quote; who: string; onClose: () => void }) {
  return (
    <div className="kc-reply" role="status">
      {kcIcon("reply", 20)}
      <span className="tx">
        <b>{q.mine ? t("ตอบกลับข้อความของคุณ") : t("ตอบกลับ{name}", { name: who })}</b>
        <span>{quoteText(q)}</span>
      </span>
      <button type="button" className="kc-icon-btn" aria-label={t("เลิกตอบกลับ")} onClick={onClose}>
        {kcIcon("close", 20)}
      </button>
    </div>
  );
}

/** แทนที่ข้อความที่ถูกยกเลิก · who ว่าง = เราเอง */
export const UnsentBubble = ({ who }: { who?: string }) => (
  <span className="kc-bub unsent">{who ? t("{name}ยกเลิกข้อความแล้ว", { name: who }) : t("คุณยกเลิกข้อความแล้ว")}</span>
);
