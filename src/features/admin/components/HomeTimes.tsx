/** เริ่มและจบ (ตามเวลาเครื่อง) · จบว่าง = จนกว่าจะหยุดเอง */
import { t } from "@/lib/i18n.ts";

const toLocal = (sec: number | null) => {
  if (sec == null) return "";
  const d = new Date(sec * 1000);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};
const fromLocal = (v: string) => (v ? Math.floor(new Date(v).getTime() / 1000) : null);

export function HomeTimes({
  start,
  end,
  onChange,
}: {
  start: number | null;
  end: number | null;
  onChange: (start: number | null, end: number | null) => void;
}) {
  return (
    <div className="hx-two">
      <label className="field">
        {t("เริ่ม (ว่าง = ตอนนี้)")}
        <input className="input" type="datetime-local" value={toLocal(start)} onChange={(e) => onChange(fromLocal(e.target.value), end)} />
      </label>
      <label className="field">
        {t("จบ (ว่าง = จนกว่าจะหยุดเอง)")}
        <input className="input" type="datetime-local" value={toLocal(end)} onChange={(e) => onChange(start, fromLocal(e.target.value))} />
      </label>
    </div>
  );
}

export type HomeState = "on" | "wait" | "over" | "draft" | "stopped";
export function stateOf(p: { status: string; starts_at: number; ends_at: number | null }, now: number): HomeState {
  if (p.status !== "on") return p.status === "stopped" ? "stopped" : "draft";
  if (p.starts_at > now) return "wait";
  return p.ends_at != null && p.ends_at <= now ? "over" : "on";
}
const SAY: Record<HomeState, [string, string]> = {
  on: ["กำลังแสดง", "ok"],
  wait: ["ตั้งเวลาไว้", "warn"],
  over: ["จบแล้ว", ""],
  stopped: ["หยุดแล้ว", ""],
  draft: ["ร่าง", ""],
};
export const StateTag = ({ state }: { state: HomeState }) => <span className={`adm-tag ${SAY[state][1]}`}>{t(SAY[state][0])}</span>;
