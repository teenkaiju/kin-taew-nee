/** เลือกสีพื้นอะไรก็ได้: สีสำเร็จ · กรอบความเข้มและแถบสี (ลากหรือปุ่มลูกศร) · พิมพ์รหัสสี · ตัวหนังสือสลับดำ/ขาวเอง */
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { inkOn, isHex } from "@shared/home-extras.ts";
import { t } from "@/lib/i18n.ts";

const READY = ["#FFE4D6", "#DCFCE7", "#FEF0C3", "#DBEAFE", "#FCE7F3", "#7C2D12", "#14532D", "#1C1917"];
type Hsv = { h: number; s: number; v: number };
const clamp = (x: number) => Math.min(1, Math.max(0, x));
export function toHsv(hex: string): Hsv {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const [hi, lo] = [Math.max(r, g, b), Math.min(r, g, b)];
  const d = hi - lo;
  const h = !d ? 0 : hi === r ? ((g - b) / d + 6) % 6 : hi === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: h * 60, s: hi ? d / hi : 0, v: hi };
}
export function toHex({ h, s, v }: Hsv): string {
  const f = (n: number) => {
    const k = (n + h / 60) % 6;
    return v - v * s * Math.max(0, Math.min(k, 4 - k, 1));
  };
  return `#${[f(5), f(3), f(1)]
    .map((x) =>
      Math.round(x * 255)
        .toString(16)
        .padStart(2, "0")
    )
    .join("")}`.toUpperCase();
}

export function ColorPick({ value, onChange }: { value: string; onChange: (hex: string) => void }) {
  // จำ hue ไว้เอง: สีเทาไม่มี hue ลากแล้วแถบจะกระโดด
  const [hsv, setHsv] = useState(() => toHsv(value));
  const [text, setText] = useState(value);
  useEffect(() => {
    setText(value);
    if (toHex(hsv) !== value.toUpperCase()) setHsv(toHsv(value));
  }, [value]);
  const set = (next: Hsv) => {
    setHsv(next);
    onChange(toHex(next));
  };
  const square = useDrag((x, y) => set({ ...hsv, s: x, v: 1 - y }));
  const strip = useDrag((x) => set({ ...hsv, h: Math.min(359.9, x * 360) }));
  const keys = (e: KeyboardEvent, go: (dx: number, dy: number) => void) => {
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!d) return;
    e.preventDefault();
    go(d[0] * (e.shiftKey ? 5 : 1), d[1] * (e.shiftKey ? 5 : 1));
  };
  const ink = inkOn(value) === "#111111" ? t("ตัวหนังสือสีดำ") : t("ตัวหนังสือสีขาว");
  return (
    <div className="hx-color">
      <div className="ready" role="group" aria-label={t("สีสำเร็จ")}>
        {READY.map((c) => (
          <button
            key={c}
            type="button"
            className={c === value ? "on" : ""}
            aria-pressed={c === value}
            aria-label={t("สี {0}", { 0: c })}
            style={{ background: c }}
            onClick={() => onChange(c)}
          />
        ))}
        <input
          className="input"
          value={text}
          maxLength={7}
          spellCheck={false}
          aria-label={t("รหัสสี")}
          aria-invalid={!isHex(text)}
          onChange={(e) => {
            const v = e.target.value.trim();
            const full = v.startsWith("#") || !v ? v : `#${v}`;
            setText(full);
            if (isHex(full)) onChange(full.toUpperCase());
          }}
          onBlur={() => setText(value)}
        />
      </div>
      <div
        {...square}
        className="sv"
        role="slider"
        tabIndex={0}
        aria-label={t("ความเข้มและความสว่าง")}
        aria-valuetext={`${Math.round(hsv.s * 100)}% ${Math.round(hsv.v * 100)}%`}
        aria-valuenow={Math.round(hsv.s * 100)}
        style={{ background: `linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, hsl(${hsv.h} 100% 50%))` }}
        onKeyDown={(e) => keys(e, (x, y) => set({ ...hsv, s: clamp(hsv.s + x / 100), v: clamp(hsv.v - y / 100) }))}
      >
        <i style={{ left: `${hsv.s * 100}%`, top: `${(1 - hsv.v) * 100}%`, background: value }} />
      </div>
      <div
        {...strip}
        className="hue"
        role="slider"
        tabIndex={0}
        aria-label={t("แถบสี")}
        aria-valuemin={0}
        aria-valuemax={360}
        aria-valuenow={Math.round(hsv.h)}
        onKeyDown={(e) => keys(e, (x, y) => set({ ...hsv, h: Math.min(359.9, Math.max(0, hsv.h + (x - y) * 2)) }))}
      >
        <i style={{ left: `${(hsv.h / 360) * 100}%`, background: `hsl(${hsv.h} 100% 50%)` }} />
      </div>
      <span className="adm-help">
        {value} · {ink}
      </span>
    </div>
  );
}

/** ตำแหน่งนิ้วในกล่อง 0–1 */
function useDrag(go: (x: number, y: number) => void) {
  const on = useRef(false);
  const at = (e: PointerEvent<HTMLElement>) => {
    const b = e.currentTarget.getBoundingClientRect();
    go(clamp((e.clientX - b.left) / b.width), clamp((e.clientY - b.top) / b.height));
  };
  return {
    onPointerDown: (e: PointerEvent<HTMLElement>) => {
      on.current = true;
      e.currentTarget.setPointerCapture(e.pointerId);
      at(e);
    },
    onPointerMove: (e: PointerEvent<HTMLElement>) => on.current && at(e),
    onPointerUp: () => (on.current = false),
    onPointerCancel: () => (on.current = false),
  };
}
