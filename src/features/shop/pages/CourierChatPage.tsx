import { useCallback, useEffect, useState } from "react";
import { STATUS_TH, timeTH } from "@/lib/api.ts";
import { fetchRecent, last } from "@/lib/recent.ts";
import { useShopPolling } from "@/features/shop/live.ts";
import { useWide } from "@/lib/use-wide.ts";
import { initialOf } from "@/lib/initial.ts";
import { t } from "@/lib/i18n.ts";
import { ErrorBox, Loading } from "@/components/ui.tsx";
import { LastLine } from "@/components/ChatBits.tsx";
import { ChatPanel } from "@/components/ChatPanel.tsx";
import { statusTone } from "@/components/chat/status.ts";
import { BackIcon, Glyph } from "@/features/shop/icons.tsx";
import { JOBS_PATH, type Job, type Jobs } from "@/features/shop/jobs.ts";

/** แชทของคนส่ง: ลูกค้าของงานที่ร้านมอบให้เท่านั้น · หน้าตาเดียวกับหน้าแชทของร้าน (ChatPage) */
export default function CourierChatPage({ onJobs }: { onJobs: (jobs: Job[]) => void }) {
  const [jobs, setJobs] = useState<Job[] | null>(() => last<Jobs>(JOBS_PATH, 30_000)?.jobs ?? null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(() => new URLSearchParams(location.search).get("chat")); // จากการ์ดงานและแจ้งเตือน
  const narrow = !useWide();

  const load = useCallback(async () => {
    try {
      const r = await fetchRecent<Jobs>(JOBS_PATH);
      setJobs(r.jobs);
      onJobs(r.jobs);
      setError(null);
    } catch (e: any) {
      setError(e.message);
    }
  }, [onJobs]);
  useEffect(() => {
    load();
  }, [load]);
  useShopPolling(load, 8000);

  const at = (j: Job) => j.chat_last?.at ?? j.updated_at;
  const list = [...(jobs ?? [])].sort((a, b) => at(b) - at(a));
  const cur = list.find((j) => j.id === open);
  const seen = useCallback((id: string) => setJobs((l) => l?.map((j) => (j.id === id && j.chat_unread ? { ...j, chat_unread: 0 } : j)) ?? l), []);

  const room = cur && (
    <>
      <div className="shop-chat-head">
        <span className="av" aria-hidden="true">
          {initialOf(cur.customer_name, "#")}
        </span>
        <span className="stack grow" style={{ gap: 0 }}>
          <strong>
            #{cur.code} · {cur.customer_name}
          </strong>
          <span className="small muted">{cur.delivery_note || t("ส่งตามหมุดบนแผนที่")}</span>
        </span>
        {cur.phone && (
          <a className="kc-icon-btn" href={`tel:${cur.phone}`} aria-label={t("โทรหาลูกค้า")}>
            <Glyph name="phone" />
          </a>
        )}
      </div>
      <ChatPanel key={cur.id} orderId={cur.id} peerName={cur.customer_name} onSeen={() => seen(cur.id)} rider />
    </>
  );
  if (narrow && room)
    return (
      <div className="shop-chat-room m">
        <button className="shop-chat-back" onClick={() => (setOpen(null), load())}>
          <BackIcon />
          {t("กลับไปรายการแชท")}
        </button>
        {room}
      </div>
    );

  return (
    <div className="stack shop-chat" style={{ gap: 12 }}>
      <header className="shop-chat-title">
        <h1>{t("แชท")}</h1>
      </header>
      <ErrorBox message={error} />
      {!jobs ? (
        <Loading />
      ) : (
        <div className="shop-chat-box">
          <div className="shop-chat-side">
            <ul className="shop-chat-rows" aria-label={t("รายการแชท")}>
              {list.length === 0 && <li className="empty-row">{t("ยังไม่มีงานส่ง ร้านมอบงานให้แล้วจะคุยกับลูกค้าได้ที่นี่")}</li>}
              {list.map((j) => (
                <li key={j.id}>
                  <button
                    className={`shop-chat-row${open === j.id ? " on" : ""}`}
                    onClick={() => setOpen(j.id)}
                    aria-current={open === j.id ? "true" : undefined}
                  >
                    <span className="av">{initialOf(j.customer_name, "#")}</span>
                    <span className="txt">
                      <span className="top">
                        <strong>
                          {j.customer_name} <span className="sa-code-pill">#{j.code}</span>
                        </strong>
                        <span className="time">{timeTH(at(j))}</span>
                      </span>
                      <span className={`pv${j.chat_unread > 0 ? " new" : ""}`}>
                        {j.chat_last ? <LastLine last={j.chat_last} peer={t("ลูกค้า")} /> : t("ยังไม่มีข้อความ")}
                      </span>
                      <span className="st">
                        <span className={`kc-pill ${statusTone(j.status)}`}>{STATUS_TH[j.status] ?? j.status}</span>
                      </span>
                    </span>
                    {j.chat_unread > 0 && (
                      <span className="unread">
                        <span aria-hidden="true">{j.chat_unread > 9 ? "9+" : j.chat_unread}</span>
                        <span className="sr-only">{t("ยังไม่อ่าน {0}", { 0: j.chat_unread })}</span>
                      </span>
                    )}
                  </button>
                </li>
              ))}
              <li className="foot">{t("คุยได้เฉพาะลูกค้าของงานที่ร้านมอบให้คุณ เจ้าของร้านเห็นแชทนี้ด้วย")}</li>
            </ul>
          </div>
          {!narrow && <div className="shop-chat-room">{room ?? <div className="empty">{t("เลือกแชททางซ้ายเพื่อเปิดอ่าน")}</div>}</div>}
        </div>
      )}
    </div>
  );
}
