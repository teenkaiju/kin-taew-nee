/** ห้องถามก่อนสั่ง (ไม่ผูกออเดอร์): ใช้ทั้งลูกค้า /s/:id/ask และร้าน · ข้อความใหม่ขึ้นทันทีผ่านสายสด */
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { api, timeTH } from "@/lib/api.ts";
import { kcIcon } from "@/components/ChatPanel.tsx";
import { dayLabel, Receipt, receiptMarks, sameGroup, Sending, TypingDots } from "@/components/ChatBits.tsx";
import { useLiveRoom } from "@/lib/chat-socket.ts";
import { haptic } from "@/lib/haptics.ts";
import { t } from "@/lib/i18n.ts";

export type AskMsg = { id: string; body: string; auto: boolean; mine: boolean; created_at: number };
export type AskData = {
  messages: AskMsg[];
  blocked: boolean;
  peer_seen_at: number;
  keep_days: number;
  customer_name?: string;
  shop?: { id: string; name: string; open: boolean };
};

const MAX = 500;

export function AskRoom({
  path,
  sendPath,
  peer,
  intro,
  quick,
  blockedText,
  onData,
  onNew,
}: {
  path: string;
  sendPath: string;
  peer: string;
  /** ห้องว่าง */
  intro?: ReactNode;
  quick?: string[];
  blockedText: string;
  onData?: (d: AskData) => void;
  onNew?: () => void;
}) {
  const [data, setData] = useState<AskData | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  /** ข้อความที่กำลังส่ง: ขึ้นในห้องทันที */
  const [ghost, setGhost] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const list = useRef<HTMLDivElement>(null);
  const heard = useRef<string | null>(null);

  const load = useCallback(
    () =>
      api<AskData>(path).then(
        (r) => {
          const newest = r.messages.filter((m) => !m.mine).at(-1)?.id ?? "";
          if (heard.current !== null && newest && newest !== heard.current) onNew?.();
          heard.current = newest;
          setData(r);
          onData?.(r);
          setError(null);
        },
        (e) => setError(t(e.message))
      ),
    [path]
  );
  useEffect(() => {
    load();
  }, [load]);
  const live = useLiveRoom(`${path}/ws`, load);
  const n = data?.messages.length;
  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight });
  }, [n, ghost, live.peerTyping]);

  async function send(body: string) {
    if (!body || busy) return;
    setBusy(true);
    setError(null);
    setText("");
    setGhost(body);
    try {
      await api(sendPath, { method: "POST", json: { body } });
      await load();
    } catch (e: any) {
      setText((v) => v || body);
      haptic("warning");
      setError(t(e.message));
    } finally {
      setGhost(null);
      setBusy(false);
    }
  }

  const msgs = data?.messages ?? [];
  const marks = receiptMarks(msgs, (m) => (data?.peer_seen_at ?? 0) >= m.created_at);
  let day = "";
  return (
    <section className="kc fill" aria-label={t("แชทกับ {name}", { name: peer })}>
      <div className="kc-list" ref={list} role="log" aria-live="polite">
        {!data && !error && <span className="sr-only">{t("กำลังโหลดแชท")}</span>}
        {data && !msgs.length && intro}
        {msgs.flatMap((m, i) => {
          const d = new Date(m.created_at * 1000).toDateString();
          const out: ReactNode[] = [];
          if (d !== day) {
            day = d;
            out.push(
              <div key={`d-${d}`} className="kc-day">
                {dayLabel(m.created_at)}
              </div>
            );
          }
          const joined = sameGroup(m, msgs[i + 1]) && !marks.has(i);
          out.push(
            <div key={m.id} className={`kc-msg${m.mine ? " mine" : ""}${joined ? " joined" : ""}`}>
              <span className="kc-bub">{m.body}</span>
              {!joined && (
                <span className="kc-meta">
                  {m.auto && `${t("ข้อความอัตโนมัติ")} · `}
                  {timeTH(m.created_at)}
                  {marks.has(i) && <Receipt read={marks.get(i)!} />}
                </span>
              )}
            </div>
          );
          return out;
        })}
        {ghost && <Sending body={ghost} />}
        {live.peerTyping && <TypingDots name={peer} />}
      </div>
      {error && (
        <p className="kc-err" role="alert">
          {error}
        </p>
      )}
      {data?.blocked ? (
        <p className="kc-err">{blockedText}</p>
      ) : (
        data && (
          <>
            {!!quick?.length && !text && (
              <div className="kc-quick">
                {quick.map((q) => (
                  <button key={q} type="button" disabled={busy} onClick={() => send(q)}>
                    {q}
                  </button>
                ))}
              </div>
            )}
            <form
              className="kc-form"
              onSubmit={(e) => {
                e.preventDefault();
                send(text.trim());
              }}
            >
              <input
                className="kc-input"
                value={text}
                maxLength={MAX}
                enterKeyHint="send"
                onChange={(e) => {
                  setText(e.target.value);
                  live.typing(e.target.value);
                }}
                placeholder={t("พิมพ์ข้อความ")}
                aria-label={t("ข้อความ")}
              />
              <button className="kc-round kc-send" disabled={busy || !text.trim()} aria-label={t("ส่งข้อความ")}>
                {kcIcon("send", 20)}
              </button>
            </form>
          </>
        )
      )}
    </section>
  );
}
