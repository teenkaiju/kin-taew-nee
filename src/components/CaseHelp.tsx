/** เคสของแชทแอดมิน: เมนูช่วยเหลือก่อนคุย · ให้ดาวหลังปิดเคส · การ์ดที่ร้านส่งจากแผงเมนู (ใช้ทั้งร้าน ลูกค้า และหลังบ้าน) */
import { useEffect, useRef, useState } from "react";
import type { HelpTopic } from "../../shared/help-topics.ts";
import { Link } from "@/app/router.tsx";
import { api, METHOD_TH, STATUS_TH, timeTH } from "@/lib/api.ts";
import { haptic } from "@/lib/haptics.ts";
import { t } from "@/lib/i18n.ts";
import { CardLines, ChatCard, DoneCard, type Tone } from "@/components/ChatCards.tsx";

export type CaseInfo = {
  no: number;
  topic: string;
  title: string;
  open: boolean;
  opened_at: number;
  closed_at: number | null;
  /** แชทของเคสนี้ลบเองเมื่อไร (ปิดเคสแล้วเท่านั้น) */
  deletes_at?: number | null;
  can_rate: boolean;
  stars: number | null;
  note: string | null;
} | null;

const ICON: Record<string, string> = {
  money: "M3 6h18v12H3zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6M6 9v.01M18 15v.01",
  orders: "M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6",
  menu: "M3 11h18a9 9 0 0 1-18 0zM9 7c0-1.5 1-2 1-3M14 7c0-1.5 1-2 1-3",
  clock: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3 2",
  bell: "M6 9a6 6 0 1 1 12 0c0 6 3 8 3 8H3s3-2 3-8M10 21a2 2 0 0 0 4 0",
  account: "M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0",
  chat: "M4 5h16v11H9l-5 4z",
  back: "M15 6l-6 6 6 6",
  next: "M9 6l6 6-6 6",
};
const Ic = ({ name, size = 22 }: { name: string; size?: number }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d={ICON[name] ?? ICON.chat} />
  </svg>
);

/** เลือกเรื่อง → วิธีแก้ → แก้ได้แล้ว หรือคุยกับแอดมิน · "เรื่องอื่น" ไปหาแอดมินเลย */
export function HelpMenu({ topics, onAdmin }: { topics: HelpTopic[]; onAdmin: (topic: string) => void }) {
  const [topic, setTopic] = useState<HelpTopic | null>(null);
  const [solved, setSolved] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (topic || solved) box.current?.scrollIntoView({ block: "start" });
  }, [topic, solved]);
  const pick = (x: HelpTopic) => {
    setSolved(false);
    if (x.answers.length) setTopic(x);
    else onAdmin(x.id);
  };
  if (topic)
    return (
      <div className="ch" ref={box}>
        <button type="button" className="ch-back" onClick={() => setTopic(null)}>
          <Ic name="back" size={18} />
          {t("เรื่องทั้งหมด")}
        </button>
        <strong className="ch-title">{t(topic.title)}</strong>
        <div className="ch-group">
          {topic.answers.map((a) => (
            <details key={a.q} className="ch-qa" open={topic.answers.length === 1 || undefined}>
              <summary>
                <span>{t(a.q)}</span>
                <Ic name="next" size={16} />
              </summary>
              <ol>
                {a.steps.map((s) => (
                  <li key={s}>{t(s)}</li>
                ))}
              </ol>
              {a.url && (
                <Link href={a.url} className="ch-go">
                  {t(a.go ?? "เปิดหน้านี้")}
                </Link>
              )}
            </details>
          ))}
        </div>
        <div className="ch-acts">
          <button
            type="button"
            className="ch-btn"
            onClick={() => {
              setTopic(null);
              setSolved(true);
            }}
          >
            {t("แก้ได้แล้ว")}
          </button>
          <button type="button" className="ch-btn main" onClick={() => onAdmin(topic.id)}>
            {t("คุยกับแอดมิน")}
          </button>
        </div>
      </div>
    );
  return (
    <div className="ch" ref={box}>
      <strong className="ch-title" role="status">
        {solved ? t("ดีเลย มีเรื่องอื่นอีกไหม") : t("อยากให้ช่วยเรื่องอะไร")}
      </strong>
      <div className="ch-group">
        {topics.map((x) => (
          <button key={x.id} type="button" className="ch-row" onClick={() => pick(x)}>
            <Ic name={x.icon} />
            <span>
              {t(x.title)}
              {!x.answers.length && <small>{t("คุยกับแอดมินเลย")}</small>}
            </span>
            <Ic name="next" size={16} />
          </button>
        ))}
      </div>
    </div>
  );
}

/** เคสปิดแล้ว: บอกว่าแชทลบเองเมื่อไร และลบฝั่งตัวเองได้เลย */
export function ClosedChat({ k, path, onDone }: { k: NonNullable<CaseInfo>; path: string; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!k.deletes_at) return null;
  const hours = Math.max(1, Math.ceil(k.deletes_at / 3600 - Date.now() / 3_600_000));
  async function clear() {
    if (!confirm(t("ลบแชทนี้? ข้อความหายจากเครื่องของคุณทันที"))) return;
    setBusy(true);
    setError(null);
    try {
      await api(path, { method: "DELETE" });
      onDone();
    } catch (e: any) {
      setError(t(e.message));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="ch-closed">
      <span>{error ?? t("เคสนี้ปิดแล้ว · แชทลบเองใน {0} ชม.", { 0: hours })}</span>
      <button type="button" className="ch-btn" disabled={busy} onClick={clear}>
        {t("ลบแชท")}
      </button>
    </div>
  );
}

/** ให้ดาว 1–5 หลังปิดเคส (ภายใน 7 วัน ครั้งเดียวต่อเคส) */
export function RateCase({ k, path, onDone }: { k: NonNullable<CaseInfo>; path: string; onDone: () => void }) {
  const [stars, setStars] = useState(0);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (k.stars)
    return (
      <div className="ch-rate done">
        <span aria-hidden="true">{"★".repeat(k.stars) + "☆".repeat(5 - k.stars)}</span>
        <span>{t("ให้ {0} ดาวแล้ว ขอบคุณนะ", { 0: k.stars })}</span>
      </div>
    );
  if (!k.can_rate) return null;
  async function send() {
    setBusy(true);
    setError(null);
    try {
      await api(`${path}/${k.no}/rate`, { method: "POST", json: { stars, note } });
      haptic("success");
      onDone();
    } catch (e: any) {
      setError(t(e.message));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="ch-rate">
      <small>{t("เคส #{0} ปิดแล้ว", { 0: k.no })}</small>
      <strong>{t("แอดมินช่วยได้ดีแค่ไหน")}</strong>
      <div className="ch-stars" role="radiogroup" aria-label={t("ให้ดาวแอดมิน")}>
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={stars === n}
            aria-label={t("{0} ดาว", { 0: n })}
            className={n <= stars ? "on" : ""}
            onClick={() => setStars(n)}
          >
            ★
          </button>
        ))}
      </div>
      {stars > 0 && (
        <>
          <input
            className="input"
            value={note}
            maxLength={300}
            onChange={(e) => setNote(e.target.value)}
            placeholder={t("บอกเพิ่มได้ ไม่บังคับ")}
            aria-label={t("ความเห็นถึงทีมงาน")}
          />
          <button type="button" className="ch-btn main" disabled={busy} onClick={send}>
            {t("ส่งคะแนน")}
          </button>
        </>
      )}
      {error && (
        <span className="error" role="alert">
          {error}
        </span>
      )}
    </div>
  );
}

/** คำขอช่วยตั้งค่าถึงขั้นไหน (เซิร์ฟเวอร์ดูจากคำขอสิทธิ์ใบถัดไปในห้อง) */
const SETUP_STATE: Record<string, [Tone, string]> = {
  waiting: ["wait", "รอแอดมิน"],
  asked: ["wait", "รอร้านกดอนุญาต"],
  allowed: ["info", "แอดมินกำลังช่วยอยู่"],
  done: ["ok", "ช่วยเสร็จแล้ว"],
  declined: ["off", "ร้านไม่อนุญาต"],
  closed: ["off", "ปิดเคสแล้ว"],
};
export const CASE_KINDS = ["order", "problem", "setup", "callback"];

/** การ์ดจากแผงเมนูห้องแอดมิน · คืน null = ข้อความธรรมดา · onOpen onCalled = ฝั่งแอดมิน */
export function CaseCard({ kind, meta, onOpen, onCalled }: { kind?: string; meta?: any; onOpen?: () => void; onCalled?: () => void }) {
  if (!meta) return null;
  const openBtn = (label: string) =>
    onOpen && (
      <button type="button" className="kc-btn" aria-haspopup="dialog" onClick={onOpen}>
        {t(label)}
      </button>
    );
  if (kind === "order")
    return (
      <ChatCard
        title={t("ออเดอร์ #{code}", { code: meta.code })}
        status={[
          ["cancelled", "rejected"].includes(meta.status) ? "bad" : ["ready", "delivered", "served", "completed"].includes(meta.status) ? "ok" : "wait",
          STATUS_TH[meta.status] ?? meta.status,
        ]}
        acts={openBtn("ดูรายละเอียด")}
      >
        <CardLines items={meta.items ?? []} />
      </ChatCard>
    );
  if (kind === "problem")
    return (
      <ChatCard title={t(meta.title)}>
        <span>{meta.note}</span>
      </ChatCard>
    );
  if (kind === "setup") {
    const s = SETUP_STATE[meta.state];
    return (
      <ChatCard title={t("ขอให้ทีมช่วยตั้งค่า")} status={s && [s[0], t(s[1])]} acts={openBtn("ดูคำขอ")}>
        <span>{meta.note}</span>
      </ChatCard>
    );
  }
  if (kind === "callback") {
    if (meta.called_at) return <DoneCard title={t("แอดมินโทรกลับแล้ว")} sub={timeTH(meta.called_at)} />;
    return (
      <ChatCard
        title={t("ขอให้โทรกลับ")}
        status={onCalled ? null : ["wait", t("รอโทร")]}
        acts={
          onCalled && (
            <div className="row2">
              <a className="kc-btn" href={`tel:${meta.phone}`}>
                {t("โทร")}
              </a>
              <button type="button" className="kc-btn primary" onClick={onCalled}>
                {t("โทรแล้ว")}
              </button>
            </div>
          )
        }
      >
        <span>{[meta.phone, t(meta.when)].filter(Boolean).join(" · ")}</span>
        {meta.note && <span>{meta.note}</span>}
      </ChatCard>
    );
  }
  return null;
}
