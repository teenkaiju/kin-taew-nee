/** ชิ้นส่วนของห้องแชททุกห้อง (ออเดอร์ ถามก่อนสั่ง ทีมงาน แอดมิน): ช่องพิมพ์ ข้อความรอส่ง ลิงก์ในข้อความ และปุ่มไปข้อความล่าสุด */
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode, type Ref, type RefObject } from "react";
import { kcIcon } from "@/components/kc-icons.tsx";
import { Sticker, stickerOf } from "@/components/Stickers.tsx";
import type { OutItem } from "@/lib/outbox.ts";
import { t } from "@/lib/i18n.ts";

/** ที่อยู่เว็บและเบอร์มือถือ/เบอร์บ้านในข้อความ */
const LINK = /(https?:\/\/[^\s<>"'“”]+)|(0\d{1,2}[- ]?\d{3}[- ]?\d{3,4}(?!\d))/g;

/** ข้อความที่กดลิงก์และเบอร์โทรได้ · เปิดเว็บในแท็บใหม่ ที่อยู่ที่เห็นคือที่อยู่จริงเสมอ */
export function Rich({ text }: { text: string }) {
  const out: ReactNode[] = [];
  let at = 0;
  for (const m of text.matchAll(LINK)) {
    // เลขที่ต่อจากตัวเลขอื่น (เลขพัสดุ เลขบัญชี) ไม่ใช่เบอร์โทร · Safari เก่ายังไม่รู้จัก lookbehind
    if (!m[1] && /\d/.test(text[m.index - 1] ?? "")) continue;
    // จุดหรือวงเล็บปิดท้ายประโยคไม่ใช่ส่วนของที่อยู่
    const hit = m[1] ? m[0].replace(/[.,;:!?)\]}ๆฯ]+$/, "") : m[0];
    if (m.index > at) out.push(text.slice(at, m.index));
    out.push(
      m[1] ? (
        <a key={m.index} href={hit} target="_blank" rel="noreferrer noopener nofollow">
          {hit}
        </a>
      ) : (
        <a key={m.index} href={`tel:${hit.replace(/\D/g, "")}`}>
          {hit}
        </a>
      )
    );
    at = m.index + hit.length;
  }
  if (!out.length) return <>{text}</>;
  if (at < text.length) out.push(text.slice(at));
  return <>{out}</>;
}

/** จอสัมผัส: ปุ่ม Enter บนแป้นพิมพ์ = ขึ้นบรรทัดใหม่ (ส่งด้วยปุ่มส่ง) · คอม: Enter = ส่ง, Shift+Enter = ขึ้นบรรทัดใหม่ */
const touch = () => typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;

/** ช่องพิมพ์ที่สูงตามข้อความ (ไม่เกิน 5 บรรทัด) */
export function ChatInput({
  value,
  onChange,
  onSend,
  placeholder,
  label = t("ข้อความ"),
  max,
  onFocus,
  inputRef,
  tail,
}: {
  value: string;
  onChange: (v: string) => void;
  onSend: () => void;
  placeholder: string;
  label?: string;
  max: number;
  onFocus?: () => void;
  inputRef?: RefObject<HTMLTextAreaElement | null>;
  /** ปุ่มท้ายช่องพิมพ์ (สติกเกอร์) */
  tail?: ReactNode;
}) {
  const own = useRef<HTMLTextAreaElement>(null);
  const ref = inputRef ?? own;
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    // ความสูงรวมเส้นขอบ (box-sizing: border-box)
    el.style.height = `${el.scrollHeight + el.offsetHeight - el.clientHeight}px`;
  }, [value, ref]);
  const onTouch = touch();
  const box = (
    <textarea
      ref={ref as Ref<HTMLTextAreaElement>}
      className="kc-input"
      rows={1}
      value={value}
      maxLength={max}
      enterKeyHint={onTouch ? "enter" : "send"}
      onFocus={onFocus}
      onChange={(e) => onChange(e.target.value)}
      onKeyDown={(e) => {
        // กำลังเลือกคำจากแป้นพิมพ์ (IME) ยังไม่ใช่การส่ง
        if (e.key !== "Enter" || e.shiftKey || onTouch || e.nativeEvent.isComposing) return;
        e.preventDefault();
        onSend();
      }}
      placeholder={placeholder}
      aria-label={label}
    />
  );
  return tail ? (
    <div className="kc-box">
      {box}
      {tail}
    </div>
  ) : (
    box
  );
}

/** ปุ่มส่ง · กดแล้วแป้นพิมพ์ไม่หุบ พิมพ์ข้อความถัดไปต่อได้เลย */
export const SendButton = ({ disabled }: { disabled: boolean }) => (
  <button className="kc-round kc-send" disabled={disabled} aria-label={t("ส่งข้อความ")} onMouseDown={(e) => e.preventDefault()}>
    {kcIcon("send", 20)}
  </button>
);

/** บรรทัดใต้ข้อความที่ยังไม่ถึงเซิร์ฟเวอร์: กำลังส่ง · รอส่ง · ส่งไม่สำเร็จ (ส่งใหม่หรือลบ) */
type PendingProps = {
  item: OutItem;
  /** ข้อความรอส่งถัดไป: สถานะเดียวกัน = บอกครั้งเดียวที่ตัวท้าย */
  next?: OutItem;
  onRetry: (key: string) => void;
  onDrop: (key: string) => void;
  /** เอาข้อความกลับไปแก้ในช่องพิมพ์ */
  onEdit: (body: string, item: OutItem) => void;
  /** ข้อความเดิมที่กำลังตอบ */
  quote?: ReactNode;
};
export function PendingNote({ item, next, onRetry, onDrop, onEdit }: PendingProps) {
  // กำลังส่งเรียงคิวอยู่ ถือว่าสถานะเดียวกัน
  if (item.state !== "failed" && next && next.state !== "failed") return null;
  if (item.state !== "failed")
    return (
      <span className="kc-meta" role="status">
        {item.state === "queued" ? (navigator.onLine ? t("กำลังลองส่งใหม่") : t("รอเน็ต จะส่งให้เอง")) : t("กำลังส่ง")}
      </span>
    );
  return (
    <span className="kc-fail" role="alert">
      <span>{item.error ? t(item.error) : item.file ? t("ส่งรูปไม่สำเร็จ") : t("ส่งไม่สำเร็จ")}</span>
      {item.error && !item.file && !item.json?.sticker ? (
        // เซิร์ฟเวอร์ไม่รับข้อความนี้: ส่งซ้ำก็ไม่ผ่าน ให้แก้ก่อน
        <button type="button" onClick={() => (onDrop(item.key), onEdit(item.body, item))}>
          {t("แก้ข้อความ")}
        </button>
      ) : (
        <button type="button" onClick={() => onRetry(item.key)}>
          {t("ส่งใหม่")}
        </button>
      )}
      <button type="button" onClick={() => onDrop(item.key)}>
        {t("ลบ")}
      </button>
    </span>
  );
}

/** ข้อความรอส่งที่เป็นสติกเกอร์ */
export const pendingSticker = (p: OutItem) => stickerOf((p.json as { kind?: string; sticker?: string } | undefined) ?? {});

/** ข้อความรอส่งในห้องแบบ kc-msg (ลูกค้า ร้าน ถามก่อนสั่ง ทีมงาน) */
export function PendingMsg(p: PendingProps) {
  const { item } = p;
  const code = pendingSticker(item);
  const joined = item.state !== "failed" && !!p.next && p.next.state !== "failed";
  return (
    <div className={`kc-msg mine pending${item.state === "failed" ? " failed" : ""}${joined ? " joined" : ""}`} data-mid={`wait:${item.key}`}>
      {item.preview ? (
        <span className="kc-photo">
          <img src={item.preview} alt={t("รูปที่กำลังส่ง")} />
        </span>
      ) : code ? (
        <>
          {p.quote}
          <Sticker code={code} />
        </>
      ) : (
        <span className="kc-bub">
          {p.quote}
          {item.body}
        </span>
      )}
      <PendingNote {...p} />
    </div>
  );
}

/** ห่างจากท้ายแชทไม่เกินนี้ = ถือว่าอยู่ท้ายแชท */
const NEAR = 120;

/**
 * ตามข้อความใหม่เหมือนแชททั่วไป
 * - อยู่ท้ายแชท: ข้อความใหม่ รูปที่เพิ่งโหลดเสร็จ หรือแป้นพิมพ์เปิด = เลื่อนตามให้เห็นข้อความล่าสุดเสมอ
 * - กำลังอ่านข้อความเก่า: จอไม่ขยับ ขึ้นปุ่มลอย "ข้อความใหม่ n" กดแล้วไปท้ายแชท
 * newest = รหัสข้อความล่าสุดของอีกฝั่ง · deps = เปลี่ยนแล้วต้องเช็กว่ายังอยู่ท้ายแชทไหม
 */
export function useStick(newest: string | undefined, deps: unknown[], hold = false) {
  const ref = useRef<HTMLDivElement>(null);
  const atEnd = useRef(true);
  const [away, setAway] = useState(false);
  const [fresh, setFresh] = useState(0);
  const seen = useRef(newest);
  const holding = useRef(hold);
  holding.current = hold;
  const toEnd = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    atEnd.current = true;
    setFresh(0);
    setAway(false);
    el.scrollTop = el.scrollHeight;
  }, []);
  const follow = useCallback(() => {
    const el = ref.current;
    if (el && atEnd.current && !holding.current) el.scrollTop = el.scrollHeight;
  }, []);
  useLayoutEffect(follow, deps);
  useEffect(() => {
    if (newest === seen.current) return;
    // ครั้งแรกที่โหลดเสร็จไม่ใช่ข้อความใหม่
    if (seen.current !== undefined && !atEnd.current) setFresh((n) => n + 1);
    seen.current = newest;
  }, [newest]);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const onScroll = () => {
      const gap = el.scrollHeight - el.scrollTop - el.clientHeight;
      atEnd.current = gap < NEAR;
      setAway(gap > NEAR * 2.5);
      if (atEnd.current) setFresh(0);
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    // รูปโหลดเสร็จ (load ไม่ลอยขึ้นมา ต้องดักขาลง) · แป้นพิมพ์เปิดหรือช่องพิมพ์สูงขึ้น = ความสูงของห้องเปลี่ยน
    el.addEventListener("load", follow, true);
    const size = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(follow);
    size?.observe(el);
    return () => {
      el.removeEventListener("scroll", onScroll);
      el.removeEventListener("load", follow, true);
      size?.disconnect();
    };
  }, [follow]);
  const jump =
    away || fresh > 0 ? (
      <div className="kc-jump-at">
        <button type="button" className={`kc-jump${fresh ? " fresh" : ""}`} aria-label={fresh ? undefined : t("ไปข้อความล่าสุด")} onClick={toEnd}>
          {fresh > 0 && <span role="status">{t("ข้อความใหม่ {0}", { 0: fresh })}</span>}
          {kcIcon("down", 20)}
        </button>
      </div>
    ) : null;
  return { ref, toEnd, jump };
}
