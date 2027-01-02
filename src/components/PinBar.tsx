/**
 * แถบปักหมุดที่แอดมินเปิด: ทั่วไป ควรรู้ ด่วน · เลื่อนลงแล้วย่อเหลือบรรทัดเดียวติดขอบบน
 * ปิดแล้วไม่ขึ้นอีกจนกว่าแอดมินแก้ข้อความ · คู่กับ iOS PinBar.swift
 */
import { useEffect, useRef, useState } from "react";
import { targetPath, type Pin } from "@shared/home-extras.ts";
import { navigate } from "@/app/router.tsx";
import { readJson, writeJson } from "@/lib/json-store.ts";
import { t } from "@/lib/i18n.ts";
import { useWide } from "@/lib/use-wide.ts";

const KEY = "ktn_pin_closed";
const ICON = {
  info: "M9 4h6l-1 6 3 3v2H7v-2l3-3zM12 15v6",
  warn: "M12 9v4M12 17h.01M10.3 4.3 2.6 17.5a2 2 0 0 0 1.7 3h15.4a2 2 0 0 0 1.7-3L13.7 4.3a2 2 0 0 0-3.4 0z",
};

/** slim = ระดับทั่วไปเหลือบรรทัดเดียวเสมอ (แอปร้าน ไม่ดันออเดอร์ลง) · preview = ตัวอย่างในแอดมิน */
export function PinBar({ pin, slim = false, preview = false }: { pin: Pin | null; slim?: boolean; preview?: boolean }) {
  const [closed, setClosed] = useState(() => readJson<string>(KEY, ""));
  const [stuck, setStuck] = useState(false);
  const mark = useRef<HTMLDivElement>(null);
  const wide = useWide();
  // จอกว้างและแอปร้าน: แถบอยู่กับที่
  const fixed = preview || slim || wide;
  const shown = !!pin && (preview || closed !== pin.id);
  useEffect(() => {
    const box = mark.current;
    if (!shown || fixed || !box) return setStuck(false);
    const io = new IntersectionObserver(([e]) => {
      const off = !e.isIntersecting && e.boundingClientRect.top < 0;
      // จองที่เดิมไว้ เนื้อหาไม่กระโดดตอนแถบลอยไปติดขอบบน
      box.style.height = off ? `${e.boundingClientRect.height}px` : "";
      setStuck(off);
    });
    io.observe(box);
    return () => io.disconnect();
  }, [shown, fixed]);
  if (!pin || !shown) return null;
  const level = pin.level in { info: 1, warn: 1, urgent: 1 } ? pin.level : "info";
  const path = targetPath(pin.target);
  const one = stuck || (slim && level === "info");
  const words = (
    <>
      <span className="ic" aria-hidden="true">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d={level === "info" ? ICON.info : ICON.warn} />
        </svg>
      </span>
      <span className="txt">
        <strong>{pin.title}</strong>
        {!one && pin.body && <span>{pin.body}</span>}
      </span>
    </>
  );
  return (
    <div ref={mark}>
      <div className={`pin-bar ${level}${one ? " one" : ""}${stuck ? " stuck" : ""}`} role={level === "urgent" ? "alert" : "status"}>
        {path ? (
          <button type="button" className="go" onClick={() => !preview && navigate(path)}>
            {words}
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
              <path d="M9 5l7 7-7 7" />
            </svg>
          </button>
        ) : (
          <span className="go">{words}</span>
        )}
        {pin.closable && !stuck && (
          <button
            type="button"
            className="x"
            aria-label={t("ปิดประกาศ")}
            onClick={() => {
              if (preview) return;
              writeJson(KEY, pin.id);
              setClosed(pin.id);
            }}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        )}
      </div>
    </div>
  );
}
