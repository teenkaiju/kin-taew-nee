import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { t } from "@/lib/i18n.ts";

/** เครื่องตั้ง "ลดการเคลื่อนไหว" ไว้ไหม */
export function reducedMotion(): boolean {
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}

/** เล่นคลาสอนิเมชันซ้ำบน element (เช่น เด้ง สั่น ส่าย) แล้วถอดคลาสเมื่อเล่นจบ */
export function replay(el: Element | null | undefined, cls: string) {
  if (!el) return;
  el.classList.remove(cls);
  void (el as HTMLElement).offsetWidth;
  el.classList.add(cls);
  el.addEventListener("animationend", () => el.classList.remove(cls), { once: true });
}

/** ค่าของรอบวาดก่อนหน้า */
export function usePrevious<T>(value: T): T | undefined {
  const ref = useRef<T | undefined>(undefined);
  useEffect(() => {
    ref.current = value;
  });
  return ref.current;
}

/** รอก่อน ms แล้วค่อยเป็น true (โครงร่างโหลดแสดงเมื่อรอเกิน 300ms) */
export function useDelayed(ms = 300): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setOn(true), ms);
    return () => clearTimeout(id);
  }, [ms]);
  return on;
}

/**
 * นับตัวเลขไปค่าใหม่ (ease-out) · fromZero = เปิดหน้าครั้งแรกนับขึ้นจาก 0
 * ลดการเคลื่อนไหว = ขึ้นค่าสุดท้ายทันที
 */
export function useCountUp(target: number | null | undefined, ms = 400, fromZero = false): number | null {
  const [shown, setShown] = useState<number | null>(target == null ? null : fromZero && !reducedMotion() ? 0 : target);
  const cur = useRef<number | null>(shown);
  useEffect(() => {
    if (target == null) return;
    const from = cur.current ?? (fromZero ? 0 : target);
    if (from === target || reducedMotion()) {
      cur.current = target;
      setShown(target);
      return;
    }
    const start = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / ms);
      const v = Math.round(from + (target - from) * (1 - Math.pow(1 - p, 3)));
      cur.current = v;
      setShown(v);
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, ms, fromZero]);
  return shown;
}

/** ตัวเลขที่เด้ง (pop 260ms) เมื่อค่าเพิ่มขึ้น เช่น เลขในแท็บ */
export function BumpCount({ value, className }: { value: number; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const prev = usePrevious(value);
  useEffect(() => {
    if (prev != null && value > prev) replay(ref.current, "an-bump");
  }, [value, prev]);
  return (
    <span ref={ref} className={className} style={{ display: "inline-block" }}>
      {value}
    </span>
  );
}

/** จุด +1 บินจากปุ่มลงแถบตะกร้า 450ms (ย่อและจางตอนถึง) แล้วเรียก onArrive */
export function flyDot(from: DOMRect, to: Element | null | undefined, onArrive?: () => void) {
  if (!to || reducedMotion() || typeof document.body.animate !== "function") return onArrive?.();
  const end = to.getBoundingClientRect();
  const x0 = from.left + from.width / 2;
  const y0 = from.top + from.height / 2;
  const dx = end.left + end.width / 2 - x0;
  const dy = end.top + end.height / 2 - y0;
  const dot = document.createElement("span");
  dot.className = "fly-dot";
  dot.textContent = "+1";
  dot.setAttribute("aria-hidden", "true");
  dot.style.left = `${x0}px`;
  dot.style.top = `${y0}px`;
  document.body.appendChild(dot);
  const anim = dot.animate(
    [
      { transform: "translate(-50%, -50%) scale(1)", opacity: 1 },
      { transform: `translate(calc(-50% + ${dx * 0.8}px), calc(-50% + ${dy * 0.8}px)) scale(0.9)`, opacity: 1, offset: 0.75 },
      { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(0.4)`, opacity: 0 },
    ],
    { duration: 450, easing: "cubic-bezier(0.4, 0, 0.2, 1)" }
  );
  const done = () => {
    dot.remove();
    onArrive?.();
  };
  anim.onfinish = done;
  anim.oncancel = done;
}

/* ---------- แถบแจ้งผล (ล่าง: ขึ้น 350ms ค้าง 2.4 วิ ลง 250ms) · แจ้งเตือนในแอป (บน: ลง 350ms ค้าง 3 วิ ขึ้น 250ms) ---------- */
type Toast = { id: number; text: string; title?: string; top?: boolean; action?: { label: string; run: () => void }; leaving?: boolean };
let current: Toast | null = null;
let seq = 0;
let timers: ReturnType<typeof setTimeout>[] = [];
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());

function setToast(next: Toast | null) {
  current = next;
  emit();
}

/** แสดงแถบแจ้งผล · top = แจ้งเตือนในแอปลงจากด้านบน */
export function toast(text: string, opts: { title?: string; top?: boolean; action?: { label: string; run: () => void } } = {}) {
  timers.forEach(clearTimeout);
  const id = ++seq;
  setToast({ id, text, ...opts });
  // มีปุ่ม (เช่น เลิกทำ) = ให้เวลากดนานขึ้น
  const hold = opts.action ? 5000 : opts.top ? 3000 : 2400;
  const out = reducedMotion() ? 120 : 250;
  timers = [
    setTimeout(() => current?.id === id && setToast({ ...current, leaving: true }), hold),
    setTimeout(() => current?.id === id && setToast(null), hold + out),
  ];
}

function dismiss() {
  timers.forEach(clearTimeout);
  setToast(null);
}

export function Toaster() {
  const tst = useSyncExternalStore(
    (f) => (subs.add(f), () => void subs.delete(f)),
    () => current
  );
  if (!tst) return null;
  return (
    <div key={tst.id} className={`toast${tst.top ? " top" : ""}${tst.leaving ? " leaving" : ""}`} role="status" aria-live="polite">
      {tst.top && <BellIcon wiggle />}
      <span className="spacer stack" style={{ gap: 0 }}>
        {tst.title && <strong>{tst.title}</strong>}
        <span className={tst.title ? "small" : undefined}>{tst.text}</span>
      </span>
      {tst.action && (
        <button
          onClick={() => {
            tst.action!.run();
            dismiss();
          }}
        >
          {tst.action.label}
        </button>
      )}
      {!tst.action && tst.top && (
        <button onClick={dismiss} aria-label={t("ปิด")}>
          ✕
        </button>
      )}
    </div>
  );
}

/** กระดิ่ง · wiggle = ส่าย 600ms ครั้งเดียวตอนปรากฏ */
export function BellIcon({ wiggle = false, size = 20 }: { wiggle?: boolean; size?: number }) {
  return (
    <span className={`bell${wiggle ? " an-wiggle" : ""}`} aria-hidden="true" style={{ display: "inline-flex", transformOrigin: "50% 10%" }}>
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
        <path d="M10.3 21a1.9 1.9 0 0 0 3.4 0" />
      </svg>
    </span>
  );
}

/** โครงร่างการ์ดร้านระหว่างโหลด (แสดงเมื่อรอเกิน 300ms) */
export function SkeletonList({ rows = 3, label }: { rows?: number; label: string }): ReactNode {
  const show = useDelayed(300);
  return (
    <div className="stack" role="status" aria-label={label}>
      {show &&
        Array.from({ length: rows }, (_, i) => (
          <div key={i} className="skel-card" aria-hidden="true">
            <div className="skel" style={{ width: 64, height: 64, flex: "none", borderRadius: 12 }} />
            <div className="stack spacer" style={{ gap: 8, justifyContent: "center" }}>
              <div className="skel" style={{ height: 14, width: "60%" }} />
              <div className="skel" style={{ height: 12, width: "40%" }} />
            </div>
          </div>
        ))}
    </div>
  );
}

/** ทีละแถวห่าง 60ms (สูงสุด 8 แถวแรก) */
export const stagger = (i: number) => ({ animationDelay: `${Math.min(i, 8) * 60}ms` });

/** หน้าว่าง: ไอคอนป๊อป แล้วข้อความตามทีละบรรทัด */
export function EmptyState({ icon, title, sub, children }: { icon: ReactNode; title: string; sub?: ReactNode; children?: ReactNode }) {
  return (
    <div className="empty-state">
      <span className="ic an-pop" aria-hidden="true">
        {icon}
      </span>
      <strong className="an-up" style={{ animationDelay: "120ms" }}>
        {title}
      </strong>
      {sub && (
        <span className="small muted an-up" style={{ animationDelay: "180ms" }}>
          {sub}
        </span>
      )}
      {children && (
        <span className="an-up" style={{ animationDelay: "240ms" }}>
          {children}
        </span>
      )}
    </div>
  );
}
