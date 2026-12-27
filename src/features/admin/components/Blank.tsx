import type { ReactNode } from "react";
import { Icon } from "./AdminLayout.tsx";

/** หน้าว่าง (แคนวาส AD-States): ไอคอน หัวข้อ บอกว่าจะเกิดอะไรต่อ และปุ่มไปต่อถ้ามี */
export function Blank({
  icon,
  tone = "ok",
  title,
  sub,
  children,
}: {
  icon: string;
  tone?: "ok" | "grey" | "bad";
  title: ReactNode;
  sub?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="adm-blank" role="status">
      <span className={`mark ${tone}`} aria-hidden="true">
        <Icon name={icon} size={28} />
      </span>
      <strong>{title}</strong>
      {sub && <span>{sub}</span>}
      {children}
    </div>
  );
}
