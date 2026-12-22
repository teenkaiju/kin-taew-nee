/**
 * ท่าเคลื่อนไหวของส่วนประกอบเล็ก ๆ (ใช้ร่วมกันทั้งเว็บลูกค้า · แอป iOS และ Android มีชุดเดียวกัน)
 * ดัดแปลงจาก transitions.dev (Copyright 2026 Jakub Antalik) เฉพาะท่าที่ใช้จริง: Tabs sliding, Button loading, Number subtle change,
 * List row exit, Icon swap · จังหวะอยู่ใน styles/transitions.css
 */
import { useCallback, useEffect, useLayoutEffect, useReducer, useRef, useState, type ReactNode } from "react";
import { baht } from "@/lib/api.ts";
import { reducedMotion } from "@/lib/motion.tsx";

/* ---------- ตัวเลือกเลื่อนตามไปหาแท็บที่กด ---------- */
type Spot = { x: number; y: number; w: number; h: number };
/** ตำแหน่งเทียบกับแถบ (ไล่ตาม offsetParent จึงไม่เพี้ยนตอนปุ่มกำลังยุบจากการกด) */
function spotOf(el: HTMLElement, bar: HTMLElement): Spot {
  const s = { x: 0, y: 0, w: el.offsetWidth, h: el.offsetHeight };
  for (let e: HTMLElement | null = el; e && e !== bar; e = e.offsetParent as HTMLElement | null) {
    s.x += e.offsetLeft;
    s.y += e.offsetTop;
  }
  return s;
}

/**
 * วางเป็นลูกของแถบแท็บ (แถบต้องมีคลาส `slide`) · on = แท็บที่เลือก
 * pick = หาปุ่มที่เลือกอยู่ · from = เริ่มจากตำแหน่งของปุ่มไหนตอนเปิดหน้า (แถบล่างที่ถูกวาดใหม่ทุกหน้า)
 */
export function SlideMark({
  on,
  className = "",
  pick = (bar) => bar.querySelector<HTMLElement>('[aria-selected="true"], [aria-pressed="true"]'),
  from,
}: {
  on: string | number | null | undefined;
  className?: string;
  pick?: (bar: HTMLElement) => HTMLElement | null;
  from?: (bar: HTMLElement) => HTMLElement | null;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const placed = useRef(false);
  const target = useRef(pick);
  target.current = pick;
  useLayoutEffect(() => {
    const mark = ref.current;
    const bar = mark?.parentElement;
    if (!mark || !bar) return;
    const put = (s: Spot, move: boolean) => {
      mark.style.transition = move ? "" : "none";
      mark.style.transform = `translate(${s.x}px, ${s.y}px)`;
      mark.style.width = `${s.w}px`;
      mark.style.height = `${s.h}px`;
      if (!move) void mark.offsetWidth; // ให้จุดเริ่มถูกวาดก่อน แล้วค่อยเปิดการเลื่อน
    };
    const to = target.current(bar);
    mark.style.opacity = to ? "1" : "0";
    if (!to) {
      placed.current = false;
      return;
    }
    if (!placed.current) {
      const start = from?.(bar);
      put(spotOf(start ?? to, bar), false);
      if (start && start !== to) put(spotOf(to, bar), true);
    } else put(spotOf(to, bar), true);
    placed.current = true;
    // จอหมุน/ฟอนต์มาทีหลัง: ขนาดเปลี่ยน = ย้ายตามเงียบ ๆ
    let size = `${bar.offsetWidth}:${to.offsetWidth}`;
    const watch = new ResizeObserver(() => {
      const now = `${bar.offsetWidth}:${to.offsetWidth}`;
      if (now === size) return;
      size = now;
      put(spotOf(to, bar), false);
    });
    watch.observe(bar);
    watch.observe(to);
    return () => watch.disconnect();
  }, [on]);
  return <span ref={ref} className={`slide-mark ${className}`} aria-hidden="true" />;
}

/* ---------- ปุ่มสั่ง/จ่าย: ข้อความ → วงหมุน → เครื่องหมายถูก ---------- */
export type Press = "idle" | "busy" | "loading" | "done";
/** เสร็จเร็วกว่านี้ไม่ต้องขึ้นวงหมุน */
const SPIN_AFTER = 300;
/** ขึ้นวงหมุนแล้วค้างอย่างน้อยเท่านี้ (ไม่กะพริบ) */
const SPIN_MIN = 500;
/** ค้างเครื่องหมายถูกก่อนไปต่อ */
const DONE_HOLD = 450;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** run(งาน) คืนผลหลังเครื่องหมายถูกขึ้นแล้ว · งานพลาด = กลับเป็นข้อความเดิมและโยน error ต่อ · กดซ้ำระหว่างทำ = ไม่ทำอะไร (undefined) */
export function usePress(): { state: Press; run: <T>(task: () => Promise<T>) => Promise<T | undefined> } {
  const [state, setState] = useState<Press>("idle");
  const running = useRef(false);
  const run = useCallback(async <T,>(task: () => Promise<T>) => {
    if (running.current) return undefined;
    running.current = true;
    setState("busy");
    let shownAt = 0;
    const timer = setTimeout(() => {
      shownAt = performance.now();
      setState("loading");
    }, SPIN_AFTER);
    try {
      const result = await task();
      clearTimeout(timer);
      if (shownAt) await wait(Math.max(0, SPIN_MIN - (performance.now() - shownAt)));
      setState("done");
      await wait(DONE_HOLD);
      // ปกติหน้าเปลี่ยนไปแล้ว · ถ้ายังอยู่หน้าเดิมค่อยคืนข้อความ
      setTimeout(() => !running.current && setState("idle"), 1200);
      return result;
    } catch (e) {
      clearTimeout(timer);
      setState("idle");
      throw e;
    } finally {
      running.current = false;
    }
  }, []);
  return { state, run };
}

/** เนื้อในปุ่ม · ข้อความเดิมยังกินที่อยู่ ปุ่มจึงไม่เปลี่ยนขนาด · busyText ให้โปรแกรมอ่านหน้าจอ */
export function PressLabel({ state, busyText, children }: { state: Press; busyText: string; children: ReactNode }) {
  const waiting = state === "busy" || state === "loading";
  return (
    <span className="press" data-state={state}>
      <span className="press-label" aria-hidden={state === "idle" ? undefined : true}>
        {children}
      </span>
      <span className="press-icon press-spin" aria-hidden="true">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round">
          <path d="M12 3a9 9 0 1 1-9 9" />
        </svg>
      </span>
      <span className="press-icon press-done" aria-hidden="true">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 12.5l4.5 4.5L19 7.5" />
        </svg>
      </span>
      <span className="sr-only" role="status">
        {waiting ? busyText : ""}
      </span>
    </span>
  );
}

/* ---------- ราคา: เฉพาะตัวเลขที่เปลี่ยนจางสลับกัน ---------- */
export function SoftPrice({ value }: { value: number }) {
  const text = baht(value);
  const now = useRef({ text, value });
  const change = useRef<{ from: string; up: boolean; n: number }>({ from: text, up: true, n: 0 });
  if (now.current.text !== text) {
    change.current = { from: now.current.text, up: value > now.current.value, n: change.current.n + 1 };
    now.current = { text, value };
  }
  const { from, up, n } = change.current;
  // เทียบจากหลักขวาสุด (95 → 105 หลักหน่วยยังตรงกัน)
  const old = from.padStart(text.length, "\0").slice(-text.length);
  return (
    <span className="soft-price">
      <span className="sr-only">{text}</span>
      <span aria-hidden="true" style={{ "--soft-dir": up ? 1 : -1 } as React.CSSProperties}>
        {[...text].map((ch, i) => {
          const at = text.length - i;
          if (old[i] === ch) return <span key={`${at}`}>{ch}</span>;
          return (
            <span key={`${at}-${n}`} className="soft-slot">
              {old[i] !== "\0" && <span className="soft-old">{old[i]}</span>}
              <span className="soft-new">{ch}</span>
            </span>
          );
        })}
      </span>
    </span>
  );
}

/* ---------- แถวที่ถูกลบ: จางหายก่อน แล้วช่องว่างค่อยพับ ---------- */
type Row<T> = { item: T; key: string; leaving: boolean };
/** จาง 150 + พับ 200 + เผื่อ 40 */
const ROW_OUT = 390;

/** รายการที่ยังค้างแถวที่เพิ่งถูกลบไว้จนเล่นจบ (แถวอยู่ที่เดิม) · ใช้คู่กับ FoldRow */
export function useRows<T>(items: T[], keyOf: (item: T) => string): Row<T>[] {
  const shown = useRef<Row<T>[]>([]);
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  const rows: Row<T>[] = items.map((item) => ({ item, key: keyOf(item), leaving: false }));
  if (!reducedMotion()) {
    const live = new Set(rows.map((r) => r.key));
    shown.current.forEach((r, i) => {
      if (live.has(r.key)) return;
      const before = shown.current[i - 1]?.key;
      const at = before === undefined ? 0 : rows.findIndex((x) => x.key === before) + 1;
      rows.splice(at, 0, { ...r, leaving: true });
    });
  }
  shown.current = rows;
  const leaving = rows
    .filter((r) => r.leaving)
    .map((r) => r.key)
    .join("\n");
  useEffect(() => {
    for (const key of leaving ? leaving.split("\n") : []) {
      if (timers.current.has(key)) continue;
      timers.current.set(
        key,
        setTimeout(() => {
          timers.current.delete(key);
          shown.current = shown.current.filter((r) => !(r.leaving && r.key === key));
          redraw(0);
        }, ROW_OUT)
      );
    }
  }, [leaving]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  return rows;
}

export function FoldRow({ leaving, className = "", children }: { leaving: boolean; className?: string; children: ReactNode }) {
  return (
    <div className={`fold-row ${className}`} data-state={leaving ? "closed" : "open"} aria-hidden={leaving || undefined}>
      <div className="fold-clip">
        <div className="fold-inner">{children}</div>
      </div>
    </div>
  );
}

/* ---------- แผงที่กางและพับ ---------- */
export function Fold({ open, children }: { open: boolean; children: ReactNode }) {
  return (
    <div className="fold" data-open={open}>
      <div className="fold-panel">{children}</div>
    </div>
  );
}

/* ---------- คัดลอก: ไอคอนเปลี่ยนเป็นเครื่องหมายถูก แล้วกลับเอง ---------- */
const COPIED_MS = 1500;
/** copied(คีย์) = เพิ่งคัดลอกคีย์นี้ · mark(คีย์) = บอกว่าคัดลอกแล้ว */
export function useCopied(): { copied: (key: string) => boolean; mark: (key: string) => void } {
  const [last, setLast] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  return {
    copied: (key) => last === key,
    mark: (key) => {
      clearTimeout(timer.current);
      setLast(key);
      timer.current = setTimeout(() => setLast(null), COPIED_MS);
    },
  };
}

export function CopyIcon({ copied, size = 16 }: { copied: boolean; size?: number }) {
  const svg = { width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2 } as const;
  return (
    <span className="swap-icon" data-state={copied ? "b" : "a"} aria-hidden="true">
      <span data-icon="a">
        <svg {...svg} strokeLinecap="round" strokeLinejoin="round">
          <rect x="8" y="8" width="12" height="12" rx="2" />
          <path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3" />
        </svg>
      </span>
      <span data-icon="b">
        <svg {...svg} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 12.5l4.5 4.5L19 7.5" />
        </svg>
      </span>
    </span>
  );
}

/* ---------- รูปร้านและเมนู: ค่อย ๆ ชัดขึ้นตอนโหลดเสร็จ เฉพาะครั้งแรกที่เห็นรูปนั้น ---------- */
const seen = new Set<string>();
export function Photo({ src, alt = "", lazy = true }: { src: string; alt?: string; lazy?: boolean }) {
  const [first] = useState(() => !seen.has(src));
  const show = (e: { currentTarget: HTMLImageElement }) => {
    seen.add(src);
    if (first) e.currentTarget.classList.add("in");
  };
  return <img src={src} alt={alt} className={first ? "photo" : undefined} loading={lazy ? "lazy" : undefined} decoding="async" onLoad={show} onError={show} />;
}
