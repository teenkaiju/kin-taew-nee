import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api.ts";
import { fetchRecent, last } from "@/lib/recent.ts";
import { ErrorBox, Loading } from "@/components/ui.tsx";
import { useLiveRoom, type LiveRoom } from "@/lib/chat-socket.ts";
import {
  GrantEdits,
  HelpEditLog,
  SupportThread,
  grantResult,
  useMinutesLeft,
  type GrantMeta,
  type HelpEdit,
  type HelpGrant,
  type SupportMsg,
} from "@/components/SupportThread.tsx";
import { timeTH } from "@/lib/api.ts";
import type { CaseInfo } from "@/components/CaseHelp.tsx";
import type { HelpTopic } from "../../../../shared/help-topics.ts";
import { AdminPanel } from "@/features/shop/components/AdminPanel.tsx";
import { t } from "@/lib/i18n.ts";
import { AppReport } from "@/components/AppReport.tsx";
import { ChatCard, DoneCard } from "@/components/ChatCards.tsx";

type Data = { messages: SupportMsg[]; peer_seen_at?: number; grant: HelpGrant; edits: HelpEdit[]; case: CaseInfo; help: HelpTopic[] | null; now: number };

const CAN = ["เมนู ตัวเลือก วัตถุดิบ", "รูป", "เวลาเปิด-ปิด", "ค่าส่ง แผนที่"];
const CANNOT = ["พร้อมเพย์ สลิป ยอดเงิน", "Token", "ออเดอร์ของลูกค้า"];

export function useSupport(onChange?: () => void) {
  const [data, setData] = useState<Data | null>(() => last("/shop/support"));
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    try {
      setData(await fetchRecent<Data>("/shop/support"));
      setError(null);
      onChange?.();
    } catch (e: any) {
      setError(e.message);
    }
  }, [onChange]);
  useEffect(() => {
    load();
  }, [load]);
  const live = useLiveRoom("/shop/support/ws", load);
  return { live, data, error, setError, load };
}

/** ห้องแอดมินของร้าน (ใช้ทั้งหน้าแชทและหน้าซัพพอร์ต): เมนูช่วยเหลือ → แชท + แผง ＋ → ให้ดาวหลังปิดเคส */
export function AdminRoom({ data, reload, live, onError }: { data: Data; reload: () => unknown; live: LiveRoom; onError: (m: string) => void }) {
  const [report, setReport] = useState(false);
  if (report)
    return (
      <section className="shop-app-report" aria-label={t("แอปมีปัญหา")}>
        <button type="button" className="ch-back" onClick={() => setReport(false)}>
          ‹ {t("กลับไปแชท")}
        </button>
        <h2>{t("แอปมีปัญหา")}</h2>
        <AppReport
          app="shop"
          sendPath="/shop/support/messages"
          photoPath="/shop/support/photo"
          onDone={() => {
            setReport(false);
            reload();
          }}
        />
      </section>
    );
  return (
    <SupportThread
      onAppReport={() => setReport(true)}
      side="shop"
      title={t("แอดมินกินแถวนี้")}
      sub={data.case?.open ? t("เคส #{0} · {1}", { 0: data.case.no, 1: t(data.case.title) }) : t("ตอบในเวลาทำการ 9:00–21:00")}
      messages={data.messages}
      peerSeen={data.peer_seen_at}
      live={live}
      sendPath="/shop/support/messages"
      onSent={reload}
      placeholder={t("ข้อความถึงทีมงาน")}
      help={data.help}
      caseInfo={data.case}
      ratePath="/shop/support/cases"
      clearPath="/shop/support/chat"
      photoPath="/api/shop/support/photos"
      grantCard={(g) => <GrantCard g={g} reload={reload} onError={onError} />}
      panel={(topic, done, fail, photo) => <AdminPanel topic={topic} onSent={done} onError={fail} onPhoto={photo} />}
    />
  );
}

/** แถบ "แอดมินกำลังช่วยตั้งค่าร้าน" + การ์ดคำขอสิทธิ์ (อนุญาต/ไม่อนุญาต) */
export function GrantBox({ data, reload, onError }: { data: Data; reload: () => void; onError: (m: string) => void }) {
  const g = data.grant;
  const left = useMinutesLeft(g?.status === "granted" ? g.expires_at : null, data.now);
  const [busy, setBusy] = useState(false);
  // หมดชั่วโมง: โหลดใหม่ให้แถบนี้หายไปเอง ไม่ค้างที่ "เหลือ 0 นาที"
  const over = g?.status === "granted" && left === 0;
  useEffect(() => {
    if (over) reload();
  }, [over]);
  async function act(path: string) {
    setBusy(true);
    try {
      await api(path, { method: "POST" });
      reload();
    } catch (e: any) {
      onError(e.message);
    } finally {
      setBusy(false);
    }
  }
  if (g?.status === "granted" && !over)
    return (
      <div className="shop-grant-on" role="status">
        <span className="row" style={{ gap: 10, alignItems: "center" }}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <rect x="5" y="11" width="14" height="9" rx="2" />
            <path d="M8 11V8a4 4 0 0 1 7.5-2" />
          </svg>
          <span className="stack" style={{ gap: 0 }}>
            <strong>{t("แอดมินกำลังช่วยตั้งค่าร้าน")}</strong>
            <span className="small">
              {t("เหลือเวลา {0} นาที · หมดแล้วสิทธิ์ปิดเอง", { 0: left })} ({t("ถึง {0}", { 0: timeTH(g.expires_at!) })})
            </span>
          </span>
        </span>
        <button className="btn danger" disabled={busy} onClick={() => act("/shop/support/grants/revoke")}>
          {t("ยกเลิกสิทธิ์ตอนนี้")}
        </button>
      </div>
    );
  // คำขอที่ส่งก่อนมีการ์ดในแชท (28 ธ.ค. 2569) ยังต้องตอบได้
  if (g?.status === "requested" && !data.messages.some((m) => m.kind === "grant" && m.meta?.grant === g.id))
    return (
      <section className="shop-grant-ask">
        <GrantCard g={{ grant: g.id, status: g.status, expires_at: null, at: null }} reload={reload} onError={onError} />
      </section>
    );
  return null;
}

/** การ์ดในแชท: แอดมินขอสิทธิ์ช่วยตั้งค่า ร้านกดอนุญาตหรือไม่อนุญาตได้เลย (เจ้าของสั่ง 28 ธ.ค. 2569) */
function GrantCard({ g, reload, onError }: { g: GrantMeta; reload: () => unknown; onError: (m: string) => void }) {
  const [busy, setBusy] = useState(false);
  const result = grantResult(g);
  async function answer(yes: boolean) {
    setBusy(true);
    try {
      await api(`/shop/support/grants/${g.grant}/${yes ? "accept" : "decline"}`, { method: "POST" });
    } catch (e: any) {
      onError(e.message);
    } finally {
      await reload();
      setBusy(false);
    }
  }
  return (
    <div role="group" aria-label={t("คำขอเข้าช่วยตั้งค่าร้าน")}>
      {result && !(g.status === "granted" || g.edits?.length) ? (
        <DoneCard tone="off" title={result} />
      ) : (
        <ChatCard
          title={t("คำขอเข้าช่วยตั้งค่าร้าน")}
          sub={result ?? t("ใช้ได้ 1 ชั่วโมงหลังอนุญาต")}
          acts={
            result ? null : (
              <div className="row2">
                <button type="button" className="kc-btn" disabled={busy} onClick={() => answer(false)}>
                  {t("ไม่อนุญาต")}
                </button>
                <button type="button" className="kc-btn primary" disabled={busy} onClick={() => answer(true)}>
                  {t("อนุญาต")}
                </button>
              </div>
            )
          }
        >
          {result ? (
            <GrantEdits g={g} />
          ) : (
            <span>
              {t("แก้ได้")}: {CAN.map((x) => t(x)).join(", ")}
              <br />
              {t("ไม่เห็น")}: {CANNOT.map((x) => t(x)).join(", ")}
            </span>
          )}
        </ChatCard>
      )}
    </div>
  );
}

/** ขอบเขตสิทธิ์: compact = ✓/✗ 2 คอลัมน์ในการ์ดคำขอ · ปกติ = หัวข้อสีเขียว/แดง (Shop-Access) */
function Scope() {
  return (
    <div className="shop-scope">
      <div>
        <strong className="ok">{t("แก้ได้")}</strong>
        {CAN.map((x) => (
          <span key={x}>{t(x)}</span>
        ))}
      </div>
      <div>
        <strong className="no">{t("ไม่เห็นและแก้ไม่ได้")}</strong>
        {CANNOT.map((x) => (
          <span key={x}>{t(x)}</span>
        ))}
      </div>
    </div>
  );
}

/** หน้า "ซัพพอร์ต" ของร้าน (Shop-Access): คุยกับทีมงาน · อนุญาตให้ช่วยตั้งค่า 1 ชม. · ดูทุกการแก้ */
export default function SupportPage() {
  const { data, error, setError, load, live } = useSupport();
  return (
    <div className="stack shop-support" style={{ gap: 20 }}>
      {data?.grant?.status === "granted" && <GrantBox data={data} reload={load} onError={setError} />}
      <h1 style={{ fontSize: 26 }}>{t("ซัพพอร์ต")}</h1>
      <ErrorBox message={error} />
      {!data ? (
        <Loading />
      ) : (
        <>
          <div className="shop-support-grid">
            <section className="shop-panel">
              <h2>{t("คุยกับทีมงาน")}</h2>
              {data.grant?.status === "requested" && <GrantBox data={data} reload={load} onError={setError} />}
              <AdminRoom data={data} reload={load} live={live} onError={setError} />
            </section>
            <section className="shop-panel">
              <h2>{t("อนุญาตให้แอดมินช่วยตั้งค่า")}</h2>
              <span className="small muted" style={{ lineHeight: 1.55 }}>
                {t("ครั้งละ 1 ชั่วโมง ยกเลิกได้ทุกเมื่อ ทุกการแก้ถูกบันทึกด้านล่าง")}
              </span>
              <Scope />
              <span className="small muted">{t("ทีมงานจะส่งคำขอในแชทนี้ คุณกดอนุญาตเองเท่านั้น")}</span>
            </section>
          </div>
          <HelpEditLog edits={data.edits} />
        </>
      )}
    </div>
  );
}
