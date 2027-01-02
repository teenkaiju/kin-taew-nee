import { useLayoutEffect, useRef, useState } from "react";
import { t } from "@/lib/i18n.ts";

/** คำอธิบายเมนูในหน้าร้าน: ไม่เกิน 2 บรรทัด ยาวกว่านั้นลงท้าย "… อ่านต่อ" (แตะแถวแล้วเห็นเต็มในแผ่นเมนู) */
export function ShortAbout({ text }: { text: string }) {
  const box = useRef<HTMLElement>(null);
  const [long, setLong] = useState(false);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const look = () => setLong(el.scrollHeight > el.clientHeight + 2);
    look();
    const ro = new ResizeObserver(look);
    ro.observe(el);
    return () => ro.disconnect();
  }, [text]);
  return (
    <span className={`ph-about${long ? " long" : ""}`}>
      <small ref={box}>{text}</small>
      {long && (
        <i aria-hidden="true">
          … <b>{t("อ่านต่อ")}</b>
        </i>
      )}
    </span>
  );
}
