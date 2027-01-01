/** ชิ้นส่วนหน้ามือถือของแอปลูกค้า (แบบ M-* ใน app-design/phone) · ตัวเดียวกับ iOS App/PhoneKit.swift และ Android ui/components/PhoneKit.kt
 * หน้าตาอยู่ใน styles/phone.css (เฉพาะจอแคบกว่า 700) */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { OFFLINE, STATUS_TH, timeTH } from "@/lib/api.ts";
import { LoadError } from "@/components/ui.tsx";
import { last } from "@/lib/recent.ts";
import { Link } from "@/app/router.tsx";
import { reducedMotion } from "@/lib/motion.tsx";
import { Photo } from "@/lib/transitions.tsx";
import { locale, t } from "@/lib/i18n.ts";
import { thumbUrl } from "@/lib/thumb.ts";

/* ---------- ปิ่นโต: เติมจากชั้นล่างตามขั้นของออเดอร์ ---------- */
export type Tier = "fill" | "done" | "empty";
const FULL: Tier[] = ["fill", "fill", "fill"];
/** บน → ล่าง */
export function pintoTiers(status: string): Tier[] {
  if (status === "slip_review") return ["empty", "empty", "fill"];
  if (status === "preparing") return ["empty", "fill", "done"];
  if (status === "delivering") return ["fill", "done", "done"];
  if (["ready", "delivered", "served", "completed"].includes(status)) return FULL;
  return ["empty", "empty", "empty"];
}
/** สีมาจาก CSS: --p-ink โครง · --p-fill ชั้นที่กำลังทำ · --p-done ชั้นที่ผ่านแล้ว · --p-empty ชั้นที่ยังไม่ถึง */
export function Pinto({ height, tiers = FULL, className = "" }: { height: number; tiers?: Tier[]; className?: string }) {
  return (
    <svg className={`pinto ${className}`} width={Math.round((height * 236) / 302)} height={height} viewBox="138 119 236 302" aria-hidden="true">
      <path d="M220 200V166a36 36 0 0 1 72 0V200" className="p-line" />
      <path d="M149 399V215q0-17 17-17H346q17 0 17 17V399" className="p-line" strokeLinecap="round" />
      {tiers.map((k, i) =>
        k === "empty" ? (
          <rect key={i} x="175" y={229 + i * 65} width="162" height="48" rx="10" className="p-empty" />
        ) : (
          <rect key={i} x="172" y={226 + i * 65} width="168" height="54" rx="12" className={`p-${k}`} />
        )
      )}
    </svg>
  );
}

/* ---------- คำของออเดอร์ ---------- */
export function orderTitle(status: string, method: string): string {
  if (status === "ready" && method !== "pickup") return t("อาหารพร้อมแล้ว");
  return STATUS_TH[status] ?? status;
}
const startOfToday = () => new Date().setHours(0, 0, 0, 0);
export const isToday = (sec: number) => sec * 1000 >= startOfToday();
/** วันนี้ · เมื่อวาน · 18 ธ.ค. */
export function shortDay(sec: number): string {
  if (isToday(sec)) return t("วันนี้");
  if (sec * 1000 >= startOfToday() - 86400_000) return t("เมื่อวาน");
  return new Date(sec * 1000).toLocaleDateString(locale(), { day: "numeric", month: "short" });
}
/** วันนี้ = เวลา · ก่อนหน้านั้น = วัน */
export const whenText = (sec: number) => (isToday(sec) ? timeTH(sec) : shortDay(sec));

/** รูปร้านจากรายการร้านที่โหลดไว้แล้ว (รายการออเดอร์และแชทไม่มีรูปมาด้วย) */
export function shopPhoto(shopId: string | undefined): string | null {
  const shop = shopId ? last<{ shops: { id: string; image_url: string | null }[] }>("/shops")?.shops.find((s) => s.id === shopId) : null;
  return thumbUrl(shop?.image_url ?? null);
}
/** รูปสี่เหลี่ยมมุมมน หรือวงกลม · ไม่มีรูป = ปิ่นโตบนพื้นส้มอ่อน */
export function PhThumb({ src, size, round = false }: { src: string | null; size: number; round?: boolean }) {
  return (
    <span className={`ph-thumb${round ? " round" : ""}`} style={{ width: size, height: size }} aria-hidden="true">
      {src ? <Photo src={src} /> : <Pinto height={Math.round(size * 0.58)} />}
    </span>
  );
}

/* ---------- ไอคอนเส้น ---------- */
const PATHS = {
  back: "M15 5l-7 7 7 7",
  next: "M9 5l7 7-7 7",
  close: "M6 6l12 12M18 6L6 18",
  chat: "M4 5h16v11H9l-5 4z",
  phone: "M6.5 3.5h3l1.5 4.5-2 1.5a11 11 0 0 0 5.5 5.500l1.5-2 4.5 1.500v3a2 2 0 0 1-2.2 2A16.5 16.5 0 0 1 4.5 5.700a2 2 0 0 1 2-2.200z",
  way: "M20.5 3.5 3.5 10.500l7 3 3 7z",
  filter: "M4 7h9M17 7h3M4 17h3M11 17h9M17 7a2 2 0 1 1-4 0 2 2 0 0 1 4 0zM11 17a2 2 0 1 1-4 0 2 2 0 0 1 4 0z",
  share: "M12 15V3.500M8 7l4-3.500L16 7M6 11H5v9.500h14V11h-1",
  search: "M18 11a7 7 0 1 1-14 0 7 7 0 0 1 14 0zM20.5 20.5 16 16",
  plus: "M12 5v14M5 12h14",
  minus: "M5 12h14",
  clock: "M20.5 12a8.5 8.5 0 1 1-17 0 8.5 8.5 0 0 1 17 0zM12 7v5l3.5 2",
  ticket: "M4 7h16v3a2 2 0 0 0 0 4v3H4v-3a2 2 0 0 0 0-4zM14.5 7.500v1.500M14.5 11.250v1.500M14.5 15v1.5",
  pin: "M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11zM14.3 10a2.3 2.3 0 1 1-4.6 0 2.3 2.3 0 0 1 4.6 0z",
  save: "M12 4v11M7.5 10.5 12 15l4.5-4.500M5 19.500h14",
  photo: "M4 5h16v14H4zM4 16l4.5-4.5 4 4 2.5-2.500L20 17.500M15.5 9.500h.1",
  receipt: "M5.5 3h13v18l-2.6-1.800L13.3 21l-2.6-1.800L8.1 21l-2.6-1.800zM9 8h6M9 12h6",
  warn: "M12 3.5 21 19.500H3zM12 10v4M12 17v.1",
  check: "M5 12.500l4.5 4.500L19 7.5",
  wallet: "M4 7h15a1.5 1.5 0 0 1 1.5 1.500v10A1.5 1.5 0 0 1 19 20H5.500A1.5 1.5 0 0 1 4 18.500zM4 7l11-3v3M16 13.500h.1",
  undo: "M8 5 4 9l4 4M4 9h10a5.5 5.5 0 0 1 0 11H9",
  star: "m12 3.8 2.5 5.1 5.6.8-4 3.9.9 5.6-5-2.6-5 2.6.9-5.6-4-3.9 5.6-.8z",
  heart: "M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.600A4 4 0 0 1 19 10c0 5.6-7 10-7 10z",
  tag: "M3.5 12V4.500H11l9.5 9.5-7.5 7.500zM8 8.500v.1",
  store: "M4 10v10h16V10M3 10l2-6h14l2 6zM10 20v-5h4v5",
  bike: "M6 18a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7M18 18a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7M6 14.5l4-6h5l3 6M10 8.5l3 6H6M14 6h3",
  bag: "M5 8h14v12H5zM9 8a3 3 0 0 1 6 0",
  dine: "M8 3v18M5 3v5a3 3 0 0 0 6 0V3M16 21v-8c-2-1-2-9 1-10v18",
  table: "M3 9h18M5 9v11M19 9v11M8 9V4h8v5",
} as const;
export type PhIconName = keyof typeof PATHS;
export function PhIcon({ name, size = 22, width = 1.8 }: { name: PhIconName; size?: number; width?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={width}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={PATHS[name]} />
    </svg>
  );
}

/* ---------- หัวหน้า ---------- */
/** หน้าที่เปิดซ้อน: ย้อนกลับ · ชื่อกลาง + บรรทัดเล็ก · ปุ่มขวา */
export function PhBar({ title, sub, back, right }: { title: ReactNode; sub?: ReactNode; back: string | (() => void); right?: ReactNode }) {
  const icon = <PhIcon name="back" size={26} />;
  return (
    <header className="ph-bar">
      <span className="side">
        {typeof back === "string" ? (
          <Link href={back} className="ph-round" aria-label={t("ย้อนกลับ")}>
            {icon}
          </Link>
        ) : (
          <button type="button" className="ph-round" aria-label={t("ย้อนกลับ")} onClick={back}>
            {icon}
          </button>
        )}
      </span>
      <span className="mid">
        <h1>{title}</h1>
        {sub && <span>{sub}</span>}
      </span>
      <span className="side end">{right}</span>
    </header>
  );
}
/** หน้าแรกของแท็บ: ชื่อใหญ่ 28 */
export const PhTitle = ({ title, right }: { title: ReactNode; right?: ReactNode }) => (
  <header className="ph-title">
    <h1>{title}</h1>
    {right}
  </header>
);

/* ---------- แถวในการ์ด ---------- */
export function PhRow({
  icon,
  label,
  sub,
  value,
  href,
  onClick,
  danger,
  children,
}: {
  icon?: PhIconName | ReactNode;
  label: ReactNode;
  sub?: ReactNode;
  value?: ReactNode;
  href?: string;
  onClick?: () => void;
  danger?: boolean;
  /** ของท้ายแถวแทนลูกศร (สวิตช์ ปุ่ม) */
  children?: ReactNode;
}) {
  const inner = (
    <>
      {typeof icon === "string" ? <PhIcon name={icon as PhIconName} /> : icon}
      <span className="txt">
        <span>{label}</span>
        {sub && <small>{sub}</small>}
      </span>
      {value != null && value !== "" && <span className="val">{value}</span>}
      {children ?? ((href || onClick) && !danger ? <PhIcon name="next" size={18} width={2} /> : null)}
    </>
  );
  const cls = `ph-row${danger ? " bad" : ""}`;
  if (href && /^(mailto|tel|https?):/.test(href))
    return (
      <a href={href} className={cls} {...(href.startsWith("http") ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
        {inner}
      </a>
    );
  if (href)
    return (
      <Link href={href} className={cls}>
        {inner}
      </Link>
    );
  if (onClick)
    return (
      <button type="button" className={cls} onClick={onClick}>
        {inner}
      </button>
    );
  return <div className={cls}>{inner}</div>;
}

/** ว่าง: ปิ่นโตใหญ่ หัวข้อ คำแนะนำ และปุ่ม */
export function PhEmpty({ title, sub, art, children }: { title: string; sub?: string; art?: ReactNode; children?: ReactNode }) {
  return (
    <div className="ph-empty">
      {art ?? <Pinto height={150} tiers={["empty", "empty", "empty"]} />}
      <h2>{title}</h2>
      {sub && <p>{sub}</p>}
      {children}
    </div>
  );
}

/** โหลดไม่ขึ้น · เน็ตหลุด = ปิ่นโตว่าง บอกว่าเน็ตกลับมาแล้วโหลดเอง · เรื่องอื่น = LoadError เดิม */
export function PhLoadError({ message, onRetry, children }: { message: string; onRetry: () => unknown; children?: ReactNode }) {
  const retry = useRef(onRetry);
  retry.current = onRetry;
  const offline = message === OFFLINE;
  useEffect(() => {
    if (!offline) return;
    const back = () => void retry.current();
    window.addEventListener("online", back);
    return () => window.removeEventListener("online", back);
  }, [offline]);
  if (!offline) return <LoadError message={message} onRetry={() => void onRetry()} />;
  return (
    <div role="alert">
      <PhEmpty title={t("ต่อเน็ตไม่ได้")} sub={t("เช็กเน็ตแล้วลองใหม่ พอเน็ตกลับมาจะโหลดให้เอง")}>
        <button type="button" className="ph-btn primary" onClick={() => void onRetry()}>
          {t("ลองใหม่")}
        </button>
        {children}
      </PhEmpty>
    </div>
  );
}

/** รอนานเกิน 5 วินาที: บอกว่ายังโหลดอยู่ และให้ลองใหม่ได้ */
export const SLOW_MS = 5000;
export function SlowNet({ waiting, onRetry }: { waiting: boolean; onRetry: () => unknown }) {
  const [slow, setSlow] = useState(false);
  const [round, setRound] = useState(0);
  useEffect(() => {
    setSlow(false);
    if (!waiting) return;
    const timer = setTimeout(() => setSlow(true), SLOW_MS);
    return () => clearTimeout(timer);
  }, [waiting, round]);
  return (
    <div role="status">
      {slow && (
        <div className="ph-slow">
          <span className="txt">
            <strong>{t("เน็ตช้า กำลังโหลดอยู่")}</strong>
            <span>{t("รออีกนิด หรือลองใหม่ได้เลย")}</span>
          </span>
          <button type="button" className="ph-btn s42" onClick={() => (setRound((n) => n + 1), void onRetry())}>
            {t("ลองใหม่")}
          </button>
        </div>
      )}
    </div>
  );
}

/* ---------- แผ่นเลื่อนขึ้น: แตะนอกแผ่น ลากหูลง หรือ Esc = ปิด ---------- */
export function PhSheet({
  label,
  onClose,
  children,
  className = "",
}: {
  label: string;
  onClose: () => void;
  children: (close: () => void) => ReactNode;
  className?: string;
}) {
  const [leaving, setLeaving] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const gone = useRef(false);
  const close = () => {
    if (gone.current) return;
    gone.current = true;
    setLeaving(true);
    setTimeout(onClose, reducedMotion() ? 120 : 200);
  };
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    box.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    document.addEventListener("keydown", onKey);
    const scroll = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = scroll;
      before?.focus?.();
    };
  }, []);
  const from = useRef<number | null>(null);
  const move = (y: number) => {
    if (from.current === null || !box.current) return;
    const d = Math.max(0, y - from.current);
    box.current.style.transform = `translateY(${d}px)`;
    box.current.dataset.pull = String(d);
  };
  const drop = () => {
    if (from.current === null || !box.current) return;
    from.current = null;
    if (Number(box.current.dataset.pull ?? 0) > 90) close();
    else box.current.style.transform = "";
  };
  return (
    <>
      <div className={`sheet-backdrop${leaving ? " leaving" : ""}`} onClick={close} aria-hidden="true" />
      <div ref={box} className={`sheet ph-sheet ${className}${leaving ? " leaving" : ""}`} role="dialog" aria-modal="true" aria-label={label} tabIndex={-1}>
        <span
          className="ph-grab"
          aria-hidden="true"
          onPointerDown={(e) => {
            from.current = e.clientY;
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => move(e.clientY)}
          onPointerUp={drop}
          onPointerCancel={drop}
        />
        {children(close)}
      </div>
    </>
  );
}

/* ---------- ดึงลงเพื่อโหลดใหม่: ปิ่นโตเขย่าแทนวงหมุน ---------- */
/** ปล่อยหลังดึงเกินนี้ = โหลด */
const PULL_AT = 50;
/** ค้างไว้ระหว่างโหลด */
const PULL_HOLD = 60;
export function PullPinto({ onRefresh, children }: { onRefresh: () => Promise<unknown>; children: ReactNode }) {
  const page = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState(false);
  const run = useRef(onRefresh);
  run.current = onRefresh;
  useEffect(() => {
    const el = page.current;
    if (!el || !("ontouchstart" in window)) return;
    let start: { x: number; y: number } | null = null;
    let pull = 0;
    let loading = false;
    const put = (y: number, smooth: boolean) => {
      el.style.transition = smooth ? "transform 280ms cubic-bezier(0.2, 0.8, 0.2, 1)" : "none";
      el.style.transform = y ? `translateY(${y}px)` : "";
      el.style.setProperty("--pull", String(Math.min(1, y / PULL_AT)));
    };
    const down = (e: TouchEvent) => {
      start =
        !loading && window.scrollY <= 0 && e.touches.length === 1 && el.contains(e.target as Node)
          ? { x: e.touches[0].clientX, y: e.touches[0].clientY }
          : null;
      pull = 0;
    };
    const move = (e: TouchEvent) => {
      if (!start) return;
      const dy = e.touches[0].clientY - start.y;
      // ปัดข้าง (แถวหมวดหมู่) หรือเลื่อนขึ้น ไม่ใช่การดึง
      if (!pull && (dy <= 0 || Math.abs(e.touches[0].clientX - start.x) > dy)) {
        start = null;
        return;
      }
      pull = Math.max(0, Math.min(110, dy * 0.5));
      if (e.cancelable) e.preventDefault();
      put(pull, false);
    };
    const up = async () => {
      if (!start) return;
      start = null;
      if (pull < PULL_AT) return put(0, true);
      loading = true;
      setBusy(true);
      put(PULL_HOLD, true);
      // เขย่าให้ครบอย่างน้อยหนึ่งรอบ
      await Promise.all([run.current().catch(() => {}), new Promise((r) => setTimeout(r, reducedMotion() ? 300 : 900))]);
      loading = false;
      setBusy(false);
      put(0, true);
    };
    const root = document.documentElement;
    const before = root.style.overscrollBehaviorY;
    root.style.overscrollBehaviorY = "contain";
    window.addEventListener("touchstart", down, { passive: true });
    window.addEventListener("touchmove", move, { passive: false });
    window.addEventListener("touchend", up);
    window.addEventListener("touchcancel", up);
    return () => {
      root.style.overscrollBehaviorY = before;
      window.removeEventListener("touchstart", down);
      window.removeEventListener("touchmove", move);
      window.removeEventListener("touchend", up);
      window.removeEventListener("touchcancel", up);
    };
  }, []);
  return (
    <div ref={page} className="ph-pull">
      <span className={`ph-pull-mark${busy ? " busy" : ""}`} aria-hidden="true">
        <Pinto height={36} />
      </span>
      <span className="sr-only" role="status">
        {busy ? t("กำลังโหลดใหม่") : ""}
      </span>
      {children}
    </div>
  );
}
