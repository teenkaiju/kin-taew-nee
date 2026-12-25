/** ชิ้นส่วนหน้าเข้าสู่ระบบชุดใหม่ (แบบใน docs/design/login) ใช้ทั้งเว็บลูกค้าและร้านค้า
 * ชื่อชิ้นส่วนตรงกับ iOS AuthKit.swift และ Android AuthKit.kt · หน้าตาอยู่ใน styles/auth-kit.css
 * แต่ละหน้าเขียนแค่: AuthStage ครอบ → AuthHead → ช่องกรอก → AuthButton แล้วต่อ API */
import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type InputHTMLAttributes, type ReactNode } from "react";
import { reducedMotion } from "@/lib/motion.tsx";
import { useWide } from "@/lib/use-wide.ts";
import { t } from "@/lib/i18n.ts";
import { passwordProblem, PASSWORD_MIN } from "@shared/email-auth.ts";

export type AuthBrand = "customer" | "shop";
/** open = ยกฝาตอนเปิดแอป (จบแล้วเป็น idle เอง) · idle = ไอร้อนลอย · busy = เติมทีละชั้น · error = ส่ายแล้วชั้นบนเอียง · done = ชั้นหล่นครบ · wait = กะพริบรอ · still = นิ่ง */
export type PintoMood = "open" | "idle" | "busy" | "error" | "done" | "wait" | "still";
/** ชื่อขั้น ล่าง → บน และขั้นที่กำลังทำ (1–3) */
export type AuthSteps = { names: [string, string, string]; now: 1 | 2 | 3 };

const OPEN_MS = 1600;
const HANDLE = "M220 200V166a36 36 0 0 1 72 0V200";
const FRAME = "M149 399V215q0-17 17-17H346q17 0 17 17V399";
/** ชั้นบน กลาง ล่าง */
const TIER_Y = [226, 291, 356];
const STEAM = [206, 256, 306];

/** ปิ่นโตโลโก้ที่ขยับได้ · ร้านค้ามีป้ายรูปร้าน */
export function PintoMark({ brand, height, mood = "idle", label }: { brand: AuthBrand; height: number; mood?: PintoMood; label?: string }) {
  return (
    <svg
      className={`ak-pinto m-${mood}`}
      width={Math.round((height * 236) / 302)}
      height={height}
      viewBox="138 119 236 302"
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      {STEAM.map((x) => (
        <path key={x} className="ak-steam" d={`M${x} 104c-15-17 13-27 0-46s13-29 2-46`} />
      ))}
      <g className="ak-body">
        {TIER_Y.map((y, i) => (
          <g key={y} className={`ak-t${i + 1}`}>
            <rect x="172" y={y} width="168" height="54" rx="12" />
          </g>
        ))}
        <g className="ak-frame">
          <path d={HANDLE} />
          <path d={FRAME} strokeLinecap="round" />
        </g>
        {brand === "shop" && (
          <g className="ak-badge">
            <circle cx="342" cy="392" r="54" className="ring" />
            <circle cx="342" cy="392" r="43" />
            <g transform="translate(316 366) scale(2.17)" className="store">
              <path d="M4 9.5 5.5 4h13L20 9.5M4 9.5a2.7 2.7 0 0 0 5.3 0 2.7 2.7 0 0 0 5.4 0 2.7 2.7 0 0 0 5.3 0M5.5 12v8h13v-8M10 20v-4.5h4V20" />
            </g>
          </g>
        )}
      </g>
    </svg>
  );
}

/** ปิ่นโตใหญ่ที่เขียนชื่อขั้นบนแต่ละชั้น (จอกว้าง) */
export function PintoSteps({ names, now, height }: AuthSteps & { height: number }) {
  return (
    <div className="ak-steps" style={{ width: (height * 236) / 302, height, "--k": height / 302 } as CSSProperties} role="img" aria-label={stepLabel(now)}>
      <svg viewBox="138 119 236 302" aria-hidden="true">
        <path d={HANDLE} />
        <path d={FRAME} strokeLinecap="round" />
      </svg>
      {names.map((n, i) => (
        <span key={n} className={i + 1 === now ? "on now" : i < now ? "on" : ""} style={{ top: `calc(${TIER_Y[2 - i] - 119}px * var(--k))` }}>
          {n}
        </span>
      ))}
    </div>
  );
}

/** ปิ่นโตเล็กมุมขวาบน บอกว่าอยู่ขั้นไหน (มือถือ) */
export function PintoMini({ now }: { now: 1 | 2 | 3 }) {
  return (
    <svg className="ak-mini" width="52" height="66" viewBox="138 119 236 302" role="img" aria-label={stepLabel(now)}>
      <path d={HANDLE} />
      {[2, 1, 0].map((row, i) =>
        i < now ? (
          <rect key={row} x="172" y={TIER_Y[row]} width="168" height="54" rx="12" className={i + 1 === now ? "on now" : "on"} />
        ) : (
          <rect key={row} x="176" y={TIER_Y[row] + 4} width="160" height="46" rx="9" className="off" />
        )
      )}
      <path d={FRAME} strokeLinecap="round" />
    </svg>
  );
}
const stepLabel = (now: number) => t("ขั้นที่ {0} จาก {1}", { 0: now, 1: 3 });

/**
 * โครงหน้า · มือถือ: hero = พื้นสีกับปิ่นโตบน แผ่นขาวล่าง · ไม่ใส่ hero = หน้าขาวล้วน (หน้าฟอร์ม)
 * จอกว้าง: พื้นสีกับปิ่นโตอยู่ด้านข้างเสมอ (แนวตั้งอยู่ด้านบน) · steps = เขียนชื่อขั้นบนปิ่นโต · roomy = ฟอร์มกว้าง 580
 */
export function AuthStage({
  brand,
  hero = false,
  mood = "idle",
  title,
  sub,
  steps,
  roomy = false,
  done = false,
  corner,
  speech,
  children,
}: {
  brand: AuthBrand;
  hero?: boolean;
  mood?: PintoMood;
  title?: string;
  sub?: string;
  steps?: AuthSteps;
  roomy?: boolean;
  /** หน้าสำเร็จ: พื้นสีเต็มจอ ปุ่มขาวล่างจอ */
  done?: boolean;
  /** มุมขวาบน (สลับภาษา) */
  corner?: ReactNode;
  /** ฟองคำพูดของปิ่นโต (จอกว้าง) */
  speech?: ReactNode;
  children: ReactNode;
}) {
  const wide = useWide();
  const grp = useRef<HTMLDivElement>(null);
  const [opened, setOpened] = useState(mood !== "open" || reducedMotion());
  useEffect(() => {
    if (opened) return;
    const id = setTimeout(() => setOpened(true), OPEN_MS);
    return () => clearTimeout(id);
  }, [opened]);
  // เปิดแอป: ปิ่นโตเริ่มที่กลางจอพอดี ไม่ว่าจอขนาดไหน
  useLayoutEffect(() => {
    const el = grp.current;
    if (opened || !el) return;
    const r = el.getBoundingClientRect();
    el.style.setProperty("--dx", `${innerWidth / 2 - (r.left + r.width / 2)}px`);
    el.style.setProperty("--dy", `${innerHeight / 2 - (r.top + r.height / 2)}px`);
  }, [opened]);
  const now = mood === "open" && opened ? "idle" : mood;
  const show = hero || wide;
  return (
    <main
      className={`ak ${brand}${show ? " hero" : ""}${roomy ? " roomy" : ""}${done ? " done" : ""}${opened ? "" : " opening"}`}
      onPointerDown={opened ? undefined : () => setOpened(true)}
    >
      {corner && <div className={`ak-corner${show ? " on" : ""}`}>{corner}</div>}
      {show && (
        <div className="ak-stage">
          {speech && wide && <div className="ak-speech">{speech}</div>}
          <div className="ak-grp" ref={grp}>
            {steps && wide ? (
              <PintoSteps {...steps} height={320} />
            ) : (
              <PintoMark brand={brand} height={wide ? 320 : brand === "shop" && !done ? 176 : 240} mood={now} />
            )}
          </div>
          {title && (
            <div className="ak-title">
              <h1>{title}</h1>
              {sub && <p>{sub}</p>}
            </div>
          )}
        </div>
      )}
      <div className="ak-sheet">
        <div className="ak-col">{children}</div>
      </div>
    </main>
  );
}

/** กลุ่มปุ่มท้ายฟอร์ม: มือถืออยู่ล่างจอ จอกว้างต่อจากฟอร์ม */
export const AuthFoot = ({ children }: { children: ReactNode }) => <div className="ak-foot">{children}</div>;

/** หัวหน้าฟอร์ม: ปุ่มกลับ ชื่อหน้า คำอธิบาย และปิ่นโตเล็ก (จอกว้างไม่แสดง เพราะมีปิ่นโตใหญ่แล้ว) */
export function AuthHead({ title, sub, step, onBack }: { title: string; sub?: ReactNode; step?: 1 | 2 | 3; onBack?: () => void }) {
  return (
    <header className="ak-head">
      <div>
        {onBack && (
          <button type="button" className="ak-back" onClick={onBack} aria-label={t("กลับ")}>
            <Ic d="M15 5l-7 7 7 7" size={25} />
          </button>
        )}
        <h1>{title}</h1>
        {sub && <p>{sub}</p>}
      </div>
      {step && <PintoMini now={step} />}
    </header>
  );
}

/** main = ปุ่มหลัก (ลูกค้าดำแคปซูล ร้านค้าส้ม) · line = ขาวมีขอบ · text = ตัวหนังสือล้วน · white = ขาวบนพื้นสี · ใส่ href ได้ */
export function AuthButton({
  kind = "main",
  busy = false,
  icon,
  href,
  children,
  ...rest
}: {
  kind?: "main" | "line" | "text" | "white";
  busy?: boolean;
  icon?: ReactNode;
  href?: string;
  children: ReactNode;
  type?: "button" | "submit";
  disabled?: boolean;
  onClick?: () => void;
}) {
  const inner = (
    <>
      {busy ? <span className="ak-spin" aria-hidden="true" /> : icon}
      {children}
    </>
  );
  if (href)
    return (
      <a className={`ak-btn ${kind}`} href={href} aria-busy={busy} onClick={rest.onClick}>
        {inner}
      </a>
    );
  return (
    <button {...rest} type={rest.type ?? "button"} className={`ak-btn ${kind}`} aria-busy={busy} disabled={rest.disabled || busy}>
      {inner}
    </button>
  );
}

type FieldProps = Omit<InputHTMLAttributes<HTMLInputElement>, "onChange" | "value" | "id"> & {
  label: string;
  value: string;
  onChange: (v: string) => void;
  /** คำใต้ช่อง */
  note?: string;
  error?: string | null;
  optional?: boolean;
  right?: ReactNode;
};
export function AuthField({ label, value, onChange, note, error, optional, right, ...input }: FieldProps) {
  const id = useId();
  const below = error || note;
  return (
    <div className="ak-field">
      <label htmlFor={id}>
        {label}
        {optional && <span> {t("ไม่บังคับ")}</span>}
      </label>
      <div>
        <input
          {...input}
          id={id}
          value={value}
          onChange={(e) => onChange((e.target as HTMLInputElement).value)}
          aria-invalid={error ? true : undefined}
          aria-describedby={below ? `${id}-n` : undefined}
        />
        {right}
      </div>
      {below && (
        <p id={`${id}-n`} className={error ? "bad" : ""}>
          {below}
        </p>
      )}
    </div>
  );
}

/** ช่องรหัสผ่าน มีปุ่มดูรหัส · rules = ตั้งรหัสใหม่ แสดงกติกาและติ๊กให้ทันทีที่ครบ */
export function PasswordField({ rules = false, ...p }: Omit<FieldProps, "right" | "type"> & { rules?: boolean }) {
  const [seen, setSeen] = useState(false);
  const long = p.value.length >= PASSWORD_MIN;
  // กติกาจริงอยู่ที่ passwordProblem ตัวเดียว: ต่อท้ายให้ยาวพอ แล้วเหลือแค่เรื่องตัวอักษรกับตัวเลข
  const mixed = p.value !== "" && passwordProblem(p.value.slice(0, 40).padEnd(PASSWORD_MIN, "-")) === null;
  return (
    <>
      <AuthField
        autoComplete={rules ? "new-password" : "current-password"}
        {...p}
        type={seen ? "text" : "password"}
        right={
          <button type="button" className={`ak-eye${seen ? " on" : ""}`} onClick={() => setSeen(!seen)} aria-label={seen ? t("ซ่อนรหัสผ่าน") : t("แสดงรหัสผ่าน")}>
            <Ic d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z" size={23} />
          </button>
        }
      />
      {rules && (
        <ul className="ak-rules">
          <Rule ok={long}>{t("{0} ตัวขึ้นไป", { 0: PASSWORD_MIN })}</Rule>
          <Rule ok={mixed}>{t("มีตัวอักษรและตัวเลข")}</Rule>
        </ul>
      )}
    </>
  );
}
const Rule = ({ ok, children }: { ok: boolean; children: ReactNode }) => (
  <li className={ok ? "ok" : ""}>
    <Ic d="M5 12.5l4.5 4.5L19 7.5" size={16} width={2.8} />
    {children}
    <span className="sr-only">{ok ? t("ครบแล้ว") : t("ยังไม่ครบ")}</span>
  </li>
);

const CODE_LEN = 6;
/** ช่องรหัส 6 ตัว: digits = รหัสยืนยันจากอีเมล · letters = รหัสเชิญ · วางรหัสและเติมอัตโนมัติได้เพราะเป็นช่องพิมพ์จริงช่องเดียว */
export function CodeBoxes({
  value,
  onChange,
  kind = "digits",
  label,
  autoFocus,
}: {
  value: string;
  onChange: (v: string) => void;
  kind?: "digits" | "letters";
  label: string;
  autoFocus?: boolean;
}) {
  const clean = (v: string) => (kind === "digits" ? v.replace(/[^0-9]/g, "") : v.toUpperCase().replace(/[^A-Z0-9]/g, "")).slice(0, CODE_LEN);
  return (
    <div className="ak-code">
      <div aria-hidden="true">
        {Array.from({ length: CODE_LEN }, (_, i) => (
          <span key={i} className={value[i] ? "on" : i === value.length ? "next" : ""}>
            {value[i] ?? ""}
          </span>
        ))}
      </div>
      <input
        aria-label={label}
        autoFocus={autoFocus}
        value={value}
        onChange={(e) => {
          const el = e.target as HTMLInputElement;
          const v = clean(el.value);
          el.value = v;
          onChange(v);
        }}
        inputMode={kind === "digits" ? "numeric" : "text"}
        autoComplete={kind === "digits" ? "one-time-code" : "off"}
        autoCapitalize="characters"
        spellCheck={false}
      />
    </div>
  );
}

export type Choice<K extends string> = { key: K; icon: ReactNode; label: string };
/** ตัวเลือกแบบการ์ดแถวเดียว (เข้าในฐานะอะไร · วิธีรับอาหาร) เลือกได้หลายอันเมื่อ picked มีหลายค่า */
export function ChoiceTiles<K extends string>({ items, picked, onPick, label }: { items: Choice<K>[]; picked: K[]; onPick: (k: K) => void; label: string }) {
  return (
    <div className="ak-tiles" role="group" aria-label={label}>
      {items.map((c) => (
        <button key={c.key} type="button" aria-pressed={picked.includes(c.key)} onClick={() => onPick(c.key)}>
          {c.icon}
          {c.label}
        </button>
      ))}
    </div>
  );
}

/** กล่องบอกข้อมูล */
export const AuthNote = ({ icon, children }: { icon?: ReactNode; children: ReactNode }) => (
  <p className="ak-note">
    {icon}
    <span>{children}</span>
  </p>
);
/** กล่องแจ้งว่าไม่สำเร็จ (โปรแกรมอ่านจออ่านทันที) */
export const AuthAlert = ({ children }: { children: ReactNode }) => (
  <p className="ak-alert" role="alert">
    {children}
  </p>
);

export const Ic = ({ d, size = 22, width = 1.9 }: { d: string; size?: number; width?: number }) => (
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
    <path d={d} />
  </svg>
);
