/** ชิ้นส่วนเสริมของหน้าเข้าสู่ระบบบนเว็บ: ไอคอน ช่องเลือก การ์ดเลือกทาง ช่องติ๊ก และหน้าอีเมล 5 หน้า */
import { useId, type ReactNode } from "react";
import { Link } from "@/app/router.tsx";
import { t } from "@/lib/i18n.ts";
import { AuthButton, AuthStage, Ic, type AuthBrand } from "./AuthKit.tsx";

/** ไอคอนเส้น 24×24 */
export const IC = {
  mail: "M5.5 5.5h13A2.5 2.5 0 0 1 21 8v8a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 16V8a2.5 2.5 0 0 1 2.5-2.5zM4 7.5l8 6 8-6",
  store: "M4 9.5 5.5 4h13L20 9.5M4 9.5a2.7 2.7 0 0 0 5.3 0 2.7 2.7 0 0 0 5.4 0 2.7 2.7 0 0 0 5.3 0M5.5 12v8h13v-8M10 20v-4.5h4V20",
  key: "M8 11.5a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM11 12.5l9-9M16.5 7l3 3",
  clip: "M8.5 4.5h7A2.5 2.5 0 0 1 18 7v11a2.5 2.5 0 0 1-2.5 2.5h-7A2.5 2.5 0 0 1 6 18V7a2.5 2.5 0 0 1 2.5-2.5zM9.5 4.5V3h5v1.5M9.5 10h5M9.5 14h5",
  bag: "M5 8h14l1 12.5H4zM8.5 8V7a3.5 3.5 0 0 1 7 0v1",
  bike: "M6 13a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM18 13a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM6 16.5 10 9h5l3 7.5M10 9 8.5 6.5H7M13 16.5 15 9l-.5-3H17",
  eat: "M7 3.5v7a2.5 2.5 0 0 1-3 0v-7M5.5 11v9.5M17 3.5c-2 1-3 4-3 7h3zM17 3.5v17",
  money:
    "M5.5 6h13A2.5 2.5 0 0 1 21 8.5v7a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 15.5v-7A2.5 2.5 0 0 1 5.5 6zM12 9.2a2.8 2.8 0 1 0 0 5.6 2.8 2.8 0 0 0 0-5.6z",
  undo: "M8 5 4 9l4 4M4 9h10a5.5 5.5 0 0 1 0 11H9",
  lock: "M7.5 10.5h9A2.5 2.5 0 0 1 19 13v5a2.5 2.5 0 0 1-2.5 2.5h-9A2.5 2.5 0 0 1 5 18v-5a2.5 2.5 0 0 1 2.5-2.5zM8 10.5V8a4 4 0 0 1 8 0v2.5",
  pot: "M4.5 10h15v7a3 3 0 0 1-3 3h-9a3 3 0 0 1-3-3zM2.5 12h2M19.5 12h2M8 6.5c-1-1 1-1.5 0-3M12 6.5c-1-1 1-1.5 0-3M16 6.5c-1-1 1-1.5 0-3",
  team: "M9 5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM2.5 20c.8-3.5 3.3-5.5 6.5-5.5s5.7 2 6.5 5.5M16 5.3a3.5 3.5 0 0 1 0 6.4M18 14.8c1.9.8 3 2.6 3.5 5.2",
  ban: "M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM6 6l12 12",
  qr: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2.5M20 14v3M14 17.5V20h2.5M19.5 20h.5",
  clock: "M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM12 7v5l3.5 2",
  photo: "M5.5 5h13a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zM4 16l5-5 4 4 3-3 4 4",
  chev: "M9 5l7 7-7 7",
  down: "M6 9l6 6 6-6",
  check: "M5 12.5l4.5 4.5L19 7.5",
  x: "M6 6l12 12M18 6L6 18",
} as const;

export const IcBox = ({ d, size = 24 }: { d: string; size?: number }) => (
  <span className="ak-ic">
    <Ic d={d} size={size} />
  </span>
);

export function AuthSelect({
  label,
  value,
  onChange,
  options,
  empty,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: [value: string, label: string][];
  empty: string;
}) {
  const id = useId();
  return (
    <div className="ak-field">
      <label htmlFor={id}>{label}</label>
      <div>
        <select id={id} value={value} onChange={(e) => onChange((e.target as HTMLSelectElement).value)}>
          <option value="">{empty}</option>
          {options.map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </select>
        <Ic d={IC.down} size={22} />
      </div>
    </div>
  );
}

/** การ์ดเลือกทาง (ทั้งใบกดได้) */
export const AuthCard = ({ href, icon, title, sub }: { href: string; icon: string; title: string; sub: string }) => (
  <Link href={href} className="ak-card">
    <IcBox d={icon} />
    <span>
      <strong>{title}</strong>
      {sub}
    </span>
    <Ic d={IC.chev} />
  </Link>
);

/** ช่องติ๊กทั้งแถวกดได้ */
export const AuthTick = ({ on, set, note, children }: { on: boolean; set: (v: boolean) => void; note?: string; children: ReactNode }) => (
  <label className="ak-tick">
    <input type="checkbox" checked={on} onChange={(e) => set((e.target as HTMLInputElement).checked)} />
    <span>
      {children}
      {note && <small>{note}</small>}
    </span>
  </label>
);

/** หน้าสำเร็จเต็มจอ */
export const AuthDone = ({
  brand,
  title,
  sub,
  button,
  onGo,
  busy,
}: {
  brand: AuthBrand;
  title: string;
  sub?: string;
  button: string;
  onGo: () => void;
  busy?: boolean;
}) => (
  <AuthStage brand={brand} hero done mood="done" title={title} sub={sub}>
    <AuthButton kind="white" onClick={onGo} busy={busy}>
      {button}
    </AuthButton>
    <span className="sr-only" role="status">
      {title} {sub ?? t("เสร็จแล้ว")}
    </span>
  </AuthStage>
);
