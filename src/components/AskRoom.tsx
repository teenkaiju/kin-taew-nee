/** ห้องถามก่อนสั่ง (ไม่ผูกออเดอร์): ใช้ทั้งลูกค้า /s/:id/ask และร้าน · ข้อความใหม่ขึ้นทันทีผ่านสายสด */
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { timeTH } from "@/lib/api.ts";
import { fetchRecent, last } from "@/lib/recent.ts";
import { useDraft, useOutbox } from "@/lib/outbox.ts";
import { dayLabel, Receipt, receiptMarks, sameGroup, TypingDots } from "@/components/ChatBits.tsx";
import { ChatInput, PendingMsg, Rich, SendButton, useStick } from "@/components/ChatRoomParts.tsx";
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
  // เปิดห้องเดิมซ้ำ: เห็นข้อความเดิมทันที แล้วของใหม่มาแทน
  const [data, setData] = useState<AskData | null>(() => last<AskData>(path));
  const [text, setText] = useDraft(sendPath);
  const [error, setError] = useState<string | null>(null);
  const heard = useRef<string | null>(null);

  const load = useCallback(
    () =>
      fetchRecent<AskData>(path).then(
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
  /** ใส่ข้อความลงห้องทันที (มีอยู่แล้ว = ไม่ทำอะไร) */
  const put = (m: AskMsg) => setData((d) => (!d || d.messages.some((x) => x.id === m.id) ? d : { ...d, messages: [...d.messages, m] }));
  const live = useLiveRoom(`${path}/ws`, load, true, (m) =>
    // ห้องนี้ลูกค้าไม่มีข้อมูลร้านส่งมาด้วย: ฝั่งร้านได้ชื่อลูกค้า ฝั่งลูกค้าได้ข้อมูลร้าน
    put({ id: m.id, body: m.body, created_at: m.created_at, auto: false, mine: m.from === (data?.shop ? "customer" : "shop") })
  );
  const out = useOutbox(sendPath, (m) => {
    haptic("success");
    put({ id: m.id, body: m.body, created_at: m.created_at, auto: false, mine: true });
    live.sent();
    load();
  });
  const pending = out.items.filter((p) => !data?.messages.some((m) => m.id === p.id));
  const stick = useStick(data ? (data.messages.filter((m) => !m.mine).at(-1)?.id ?? "") : undefined, [data?.messages.length, pending.length, live.peerTyping]);

  function send(body: string) {
    if (!body) return;
    setError(null);
    setText("");
    out.send(body);
    stick.toEnd();
  }

  const msgs = data?.messages ?? [];
  const marks = receiptMarks(msgs, (m) => (data?.peer_seen_at ?? 0) >= m.created_at);
  let day = "";
  return (
    <section className="kc fill" aria-label={t("แชทกับ {name}", { name: peer })}>
      <div className="kc-list" ref={stick.ref} role="log" aria-live="polite">
        {!data && !error && <span className="sr-only">{t("กำลังโหลดแชท")}</span>}
        {data && !msgs.length && !pending.length && intro}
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
              <span className="kc-bub">
                <Rich text={m.body} />
              </span>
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
        {pending.map((p, i) => (
          <PendingMsg key={p.key} item={p} next={pending[i + 1]} onRetry={out.retry} onDrop={out.drop} onEdit={setText} />
        ))}
        {live.peerTyping && <TypingDots name={peer} />}
      </div>
      {stick.jump}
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
                  <button key={q} type="button" onClick={() => send(q)}>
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
              <ChatInput
                value={text}
                max={MAX}
                onSend={() => send(text.trim())}
                onChange={(v) => {
                  setText(v);
                  live.typing(v);
                }}
                placeholder={t("พิมพ์ข้อความ")}
              />
              <SendButton disabled={!text.trim()} />
            </form>
          </>
        )
      )}
    </section>
  );
}
