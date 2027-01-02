/** การ์ดในแชทแบบเดียวกันทุกห้อง: ชื่อกับสถานะบรรทัดบน · เนื้อหา · ปุ่ม · จบเรื่องแล้วย่อเหลือ DoneCard
 * กติกา (เจ้าของขอให้คลีน 30 ธ.ค. 2569): ไม่พูดซ้ำสิ่งที่หัวห้องหรือปุ่มบอกแล้ว
 * มีปุ่มให้คนดูกดอยู่แล้ว = ไม่ต้องมีสถานะ · ไม่มีประโยคอธิบาย เว้นแต่เรื่องที่ทำให้เสียเงินหรือเสียสิทธิ์ */
import type { ReactNode } from "react";
import { kcIcon, type KcIcon } from "@/components/kc-icons.tsx";
import { noteText, type ShopNote } from "@/lib/order-notes.ts";

export type Tone = "wait" | "ok" | "bad" | "info" | "off";
const TONE_ICON: Record<Tone, KcIcon> = { wait: "clock", ok: "check", bad: "close", info: "clock", off: "close" };

export function ChatCard({
  title,
  status,
  sub,
  acts,
  children,
}: {
  title: ReactNode;
  status?: [Tone, string] | null;
  sub?: ReactNode;
  acts?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="kc-card">
      <div className="kc-card-h">
        <strong>{title}</strong>
        {status && <span className={`kc-st ${status[0]}`}>{status[1]}</span>}
      </div>
      {sub && <span className="mut">{sub}</span>}
      {children}
      {acts && <div className="kc-card-acts">{acts}</div>}
    </div>
  );
}

/** จบเรื่องแล้ว: แถบเดียว · link = ทางไปดูต่อ เช่น ใบเสร็จ */
export function DoneCard({ tone = "ok", title, sub, link }: { tone?: Tone; title: ReactNode; sub?: ReactNode; link?: ReactNode }) {
  return (
    <div className={`kc-done ${tone}`}>
      {kcIcon(TONE_ICON[tone], 18)}
      <span className="t">
        <strong>{title}</strong>
        {sub && <small>{sub}</small>}
        {link}
      </span>
    </div>
  );
}

type CardLine = { name: string; qty?: number; note?: string | null; shop_notes?: ShopNote[] };
const NoteStrip = ({ text }: { text: string }) => (
  <span className="note">
    {kcIcon("note", 16)}
    {text}
  </span>
);
/** notes = หมายเหตุของทั้งออเดอร์ */
export function CardLines({ items, notes }: { items: CardLine[]; notes?: ShopNote[] }) {
  if (!items.length) return null;
  const whole = noteText({ shop_notes: notes });
  return (
    <ul className="kc-lines">
      {items.map((i, n) => (
        <li key={n}>
          <span>{i.name}</span>
          {i.qty != null && <span className="n">×{i.qty}</span>}
          {noteText(i) && <NoteStrip text={noteText(i)} />}
        </li>
      ))}
      {whole && (
        <li>
          <NoteStrip text={whole} />
        </li>
      )}
    </ul>
  );
}

export const CardAmount = ({ label, value }: { label: string; value: string }) => (
  <span className="amt">
    <span>{label}</span>
    <strong>{value}</strong>
  </span>
);

/** แถบขั้นตอน: มีแต่แถบสี ชื่อขั้นตอนอยู่ที่สถานะบนการ์ดแล้ว */
export const CardSteps = ({ count, at }: { count: number; at: number }) => (
  <span className="kc-steps" aria-hidden="true">
    {Array.from({ length: count }, (_, i) => (
      <i key={i} className={i <= at ? "on" : ""} />
    ))}
  </span>
);

/** รหัสรับอาหาร */
export const CardCode = ({ label, code }: { label: string; code: string }) => (
  <span className="kc-code">
    <span>{label}</span>
    <strong>{code}</strong>
  </span>
);
