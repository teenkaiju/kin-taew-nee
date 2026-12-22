import { useEffect, useRef, useState } from "react";
import { api, timeTH } from "@/lib/api.ts";
import { locale, t } from "@/lib/i18n.ts";

export type SupportMsg = {
  id: string;
  sender: "shop" | "customer" | "team" | "system";
  author_name: string | null;
  body: string;
  created_at: number;
  mine: boolean;
};
export type HelpGrant = { id: string; status: "requested" | "granted"; requested_at: number; expires_at: number | null } | null;
export type HelpEdit = { id: string; area: string; summary: string; created_at: number; admin_name: string };

/** นาทีที่เหลือของสิทธิ์ (ใช้เวลาเซิร์ฟเวอร์เป็นหลัก กันนาฬิกาเครื่องเพี้ยน) */
export function useMinutesLeft(expiresAt: number | null | undefined, serverNow: number | undefined) {
  const [, tick] = useState(0);
  const offset = useRef(0);
  useEffect(() => {
    if (serverNow) offset.current = serverNow - Date.now() / 1000;
  }, [serverNow]);
  useEffect(() => {
    if (!expiresAt) return;
    const id = setInterval(() => tick((n) => n + 1), 20000);
    return () => clearInterval(id);
  }, [expiresAt]);
  if (!expiresAt) return 0;
  return Math.max(0, Math.ceil((expiresAt - (Date.now() / 1000 + offset.current)) / 60));
}

/** บทสนทนาซัพพอร์ต (ร้าน ↔ ทีมงาน) ใช้ทั้งฝั่งร้านและแอดมิน */
export function SupportThread({
  title,
  sub,
  messages,
  sendPath,
  onSent,
  placeholder,
}: {
  title: string;
  sub?: string;
  messages: SupportMsg[] | null;
  sendPath: string;
  onSent: () => void;
  placeholder: string;
}) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [messages?.length]);

  async function send() {
    const body = text.trim();
    if (!body) return;
    setBusy(true);
    setError(null);
    try {
      await api(sendPath, { method: "POST", json: { body } });
      setText("");
      onSent();
    } catch (e: any) {
      setError(t(e.message));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="chat" aria-label={title}>
      <div className="stack" style={{ gap: 0 }}>
        <strong>{title}</strong>
        {sub && <span className="small muted">{sub}</span>}
      </div>
      <div className="chat-list" ref={listRef} role="log" aria-live="polite">
        {messages === null && <div className="small muted">{t("กำลังโหลด…")}</div>}
        {messages?.length === 0 && <div className="small muted chat-empty">{t("ยังไม่มีข้อความ")}</div>}
        {messages?.map((m) =>
          m.sender === "system" ? (
            <div key={m.id} className="small muted" style={{ alignSelf: "center", textAlign: "center" }}>
              {t(m.body)} · {timeTH(m.created_at)}
            </div>
          ) : (
            <div key={m.id} className={`bubble ${m.mine ? "mine" : ""}`}>
              {!m.mine && m.author_name && (
                <span className="small" style={{ fontWeight: 600 }}>
                  {m.author_name}
                </span>
              )}
              <span>{m.body}</span>
              <time className="small">{timeTH(m.created_at)}</time>
            </div>
          )
        )}
      </div>
      {error && (
        <div className="error" role="alert">
          {error}
        </div>
      )}
      <form
        className="chat-form"
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
      >
        <input className="input" value={text} maxLength={1000} onChange={(e) => setText(e.target.value)} placeholder={placeholder} aria-label={placeholder} />
        <button className="btn primary" disabled={busy || !text.trim()}>
          {t("ส่ง")}
        </button>
      </form>
    </section>
  );
}

const AREA: Record<string, string> = {
  menu: "เมนู",
  options: "ตัวเลือก",
  photo: "รูป",
  hours: "เวลาเปิด",
  delivery: "ค่าส่ง",
  ingredients: "วัตถุดิบ",
  info: "ข้อมูลร้าน",
};

/** ตาราง "บันทึกการแก้ไขโดยแอดมิน" (ร้านเห็นทุกบรรทัดของร้านตัวเอง) */
export function HelpEditLog({ edits }: { edits: HelpEdit[] | null }) {
  if (!edits) return null;
  return (
    <section className="card stack">
      <h2>{t("บันทึกการแก้ไขโดยแอดมิน")}</h2>
      {edits.length === 0 ? (
        <div className="small muted">{t("ยังไม่มีการแก้ไขโดยทีมงาน")}</div>
      ) : (
        <div style={{ overflowX: "auto" }}>
          <table className="tbl" style={{ minWidth: 520 }}>
            <thead>
              <tr>
                <th>{t("เวลา")}</th>
                <th>{t("แอดมิน")}</th>
                <th>{t("แก้อะไร")}</th>
                <th>{t("ก่อน → หลัง")}</th>
              </tr>
            </thead>
            <tbody>
              {edits.map((e) => (
                <tr key={e.id}>
                  <td style={{ whiteSpace: "nowrap" }}>{dayTime(e.created_at)}</td>
                  <td>{e.admin_name}</td>
                  <td>{t(AREA[e.area] ?? e.area)}</td>
                  <td>{e.summary}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

export function dayTime(sec: number) {
  const d = new Date(sec * 1000);
  return `${d.toLocaleDateString(locale(), { day: "numeric", month: "short" })} ${timeTH(sec)}`;
}
