import { useCallback, useEffect, useState } from "react";
import { api, timeTH } from "@/lib/api.ts";
import { Link } from "@/app/router.tsx";
import { ErrorBox } from "@/components/ui.tsx";
import { Loading } from "../components/Skeleton.tsx";
import { usePolling } from "@/lib/polling.ts";
import { useNarrow } from "@/lib/use-narrow.ts";
import { HelpEditLog, SupportThread, dayTime, useMinutesLeft, type HelpEdit, type HelpGrant, type SupportMsg } from "@/components/SupportThread.tsx";
import { t } from "@/lib/i18n.ts";
import { PageHead } from "../components/AdminLayout.tsx";
import { span } from "../components/Overview.tsx";
import type { CaseInfo } from "@/components/CaseHelp.tsx";
import { BoxPills, CaseBar, CaseTag, inBox, type Box, type CaseCols } from "../components/CaseBits.tsx";
import { ChatTools } from "../components/ChatTools.tsx";
import { CustomerInbox, type CustomerThread } from "./CustomerInbox.tsx";

type Thread = {
  shop_id: string;
  shop_name: string;
  last_at: number;
  last_body: string | null;
  unread: number;
  grant_status: "requested" | "granted" | null;
  grant_expires: number | null;
} & CaseCols;
type Detail = { shop: { id: string; name: string; status: string }; messages: SupportMsg[]; grant: HelpGrant; edits: HelpEdit[]; case?: CaseInfo; now: number };

/** กล่องซัพพอร์ต (แอดมิน): คุยกับร้านหรือลูกค้า (คนละแท็บ) · ขอสิทธิ์ช่วยตั้งค่า 1 ชม. · เข้าโหมดช่วยแก้ร้าน */
export default function SupportPage() {
  const [threads, setThreads] = useState<Thread[] | null>(null);
  const [serverNow, setServerNow] = useState<number>();
  const [customers, setCustomers] = useState<CustomerThread[] | null>(null);
  // แจ้งเตือน "ลูกค้าทักทีมงาน" พามาที่ ?user=… · ร้านทัก ?shop=…
  const [tab, setTab] = useState<"shop" | "customer">(() => (new URLSearchParams(location.search).get("user") ? "customer" : "shop"));
  const [open, setOpen] = useState<string | null>(() => new URLSearchParams(location.search).get("shop"));
  const [box, setBox] = useState<Box>("open");
  const [score, setScore] = useState<{ avg: number | null; count: number }>();
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [found, setFound] = useState<{ id: string; name: string }[]>([]);
  const narrow = useNarrow();

  const load = useCallback(async () => {
    try {
      const [r, cu] = await Promise.all([
        api<{ threads: Thread[]; score?: { avg: number | null; count: number }; now: number }>("/admin/support"),
        api<{ threads: CustomerThread[] }>("/admin/team-chats"),
      ]);
      setThreads(r.threads);
      setScore(r.score);
      setCustomers(cu.threads);
      setServerNow(r.now);
      setError(null);
    } catch (e: any) {
      setError(e.message);
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);
  usePolling(load, 10000);

  async function search(v: string) {
    setQ(v);
    if (v.trim().length < 2) return setFound([]);
    try {
      const r = await api<{ shops: { id: string; name: string }[] }>(`/admin/support/shops?q=${encodeURIComponent(v.trim())}`);
      setFound(r.shops);
    } catch {}
  }

  const waitingShops = threads?.filter((x) => x.unread > 0).length ?? 0;
  const waitingCustomers = customers?.filter((x) => x.unread > 0).length ?? 0;
  const unanswered = waitingShops + waitingCustomers;
  const shown = threads?.filter((x) => inBox(x, box)) ?? [];
  const pane = open ? <ThreadPane key={open} shopId={open} onChange={load} /> : <div className="empty">{t("เลือกร้านทางซ้ายเพื่อเปิดอ่าน")}</div>;

  return (
    <>
      <PageHead title={unanswered > 0 ? t("กล่องซัพพอร์ต · ยังไม่ตอบ {0}", { 0: unanswered }) : t("กล่องซัพพอร์ต")} />
      <ErrorBox message={error} />
      <div className="adm-pills" role="group" aria-label={t("คุยกับใคร")}>
        {(
          [
            ["shop", t("ร้านค้า"), waitingShops],
            ["customer", t("ลูกค้า"), waitingCustomers],
          ] as const
        ).map(([k, label, n]) => (
          <button key={k} className={tab === k ? "on" : ""} aria-pressed={tab === k} onClick={() => setTab(k)}>
            {label}
            {n > 0 && <span className="adm-count">{n}</span>}
          </button>
        ))}
      </div>
      {threads && customers && (
        <BoxPills box={box} onChange={setBox} rows={tab === "shop" ? threads : customers}>
          {!!score?.count && <span className="adm-help">{t("คะแนน 30 วัน {0} ★ จาก {1} เคส", { 0: score.avg ?? "-", 1: score.count })}</span>}
        </BoxPills>
      )}
      {!threads || !customers ? (
        <Loading />
      ) : tab === "customer" ? (
        <CustomerInbox threads={customers.filter((x) => inBox(x, box))} serverNow={serverNow} onChange={load} />
      ) : (
        <div className="adm-split">
          <div className="stack" style={{ gap: 8, minWidth: 0 }}>
            <label className="field">
              {t("เริ่มคุยกับร้าน")}
              <input className="input" type="search" value={q} onChange={(e) => search(e.target.value)} placeholder={t("พิมพ์ชื่อร้าน")} />
            </label>
            {found.length > 0 && (
              <div className="adm-pills sm">
                {found.map((s) => (
                  <button
                    key={s.id}
                    onClick={() => {
                      setOpen(s.id);
                      setFound([]);
                      setQ("");
                    }}
                  >
                    {s.name}
                  </button>
                ))}
              </div>
            )}
            {narrow && open && !shown.some((x) => x.shop_id === open) && <div className="adm-inline">{pane}</div>}
            <ul className="adm-picks" aria-label={t("รายการร้าน")}>
              {shown.length === 0 && <li className="empty">{box === "open" ? t("ไม่มีเคสที่เปิดอยู่") : t("ยังไม่มีเคสที่ปิดแล้ว")}</li>}
              {shown.map((th) => (
                <li key={th.shop_id}>
                  <button
                    className={`adm-pick${open === th.shop_id ? " on" : ""}`}
                    onClick={() => setOpen(open === th.shop_id && narrow ? null : th.shop_id)}
                    aria-expanded={open === th.shop_id}
                  >
                    <span className="name">
                      <span>
                        {th.shop_name}
                        <CaseTag c={th} />
                      </span>
                      {th.unread > 0 && <span className="adm-count">{th.unread}</span>}
                    </span>
                    <span className="meta">
                      {th.grant_status === "granted" && th.grant_expires && serverNow
                        ? t("ร้านอนุญาตแล้ว · เหลือ {0} นาที", { 0: Math.max(0, Math.ceil((th.grant_expires - serverNow) / 60)) })
                        : th.grant_status === "requested"
                          ? t("รอร้านกดอนุญาต")
                          : `${th.last_body ? t(th.last_body) : ""} · ${serverNow ? span(serverNow - th.last_at) : dayTime(th.last_at)}`}
                    </span>
                  </button>
                  {narrow && open === th.shop_id && <div className="adm-inline">{pane}</div>}
                </li>
              ))}
            </ul>
          </div>
          {!narrow && pane}
        </div>
      )}
    </>
  );
}

function ThreadPane({ shopId, onChange }: { shopId: string; onChange: () => void }) {
  const [d, setD] = useState<Detail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    try {
      setD(await api<Detail>(`/admin/support/${shopId}`));
      setError(null);
    } catch (e: any) {
      setError(e.message);
    }
  }, [shopId]);
  useEffect(() => {
    load();
  }, [load]);
  usePolling(load, 6000);
  const g = d?.grant;
  const left = useMinutesLeft(g?.status === "granted" ? g.expires_at : null, d?.now);

  async function act(path: string) {
    setBusy(true);
    setError(null);
    try {
      await api(path, { method: "POST" });
      await load();
      onChange();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  if (!d) return error ? <ErrorBox message={error} /> : <Loading />;
  return (
    <div className="stack" style={{ gap: 16, minWidth: 0 }}>
      <section className="adm-card adm-thread" aria-labelledby="thread-h">
        <div className="adm-card-head">
          <h2 id="thread-h">{d.shop.name}</h2>
          {g?.status === "granted" ? (
            <span className="adm-tag info" title={t("ถึง {0}", { 0: timeTH(g.expires_at!) })}>
              {t("ร้านอนุญาตแล้ว · เหลือ {0} นาที", { 0: left })}
            </span>
          ) : g?.status === "requested" ? (
            <span className="adm-tag warn">{t("ส่งคำขอแล้ว รอร้านกดอนุญาต")}</span>
          ) : (
            <span className="adm-tag">{t("ยังไม่มีสิทธิ์ช่วยตั้งค่า")}</span>
          )}
        </div>
        <CaseBar k={d.case} busy={busy} onClose={() => act(`/admin/support/${shopId}/close`)} note={g ? t("สิทธิ์ช่วยตั้งค่าจะปิดตามไปด้วย") : undefined} />
        <ErrorBox message={error} />
        <SupportThread
          title={d.shop.name}
          messages={d.messages}
          photoPath={`/api/admin/support/${shopId}/photos`}
          sendPath={`/admin/support/${shopId}/messages`}
          onSent={() => {
            load();
            onChange();
          }}
          placeholder={t("พิมพ์ตอบร้าน")}
          panelLabel={t("เปิดเมนู ส่งรูป ข้อความสำเร็จรูป และเครื่องมือ")}
          panel={(_, done, fail, write) => (
            <ChatTools side="shop" id={shopId} done={done} fail={fail} write={write} grant={g?.status ?? null} caseOpen={!!d.case?.open} act={act} />
          )}
        />
        <div className="adm-actions top-line">
          {g?.status === "granted" && (
            <Link href={`/admin/help/${shopId}`} className="btn primary">
              {t("เข้าโหมดช่วยแก้ร้าน")}
            </Link>
          )}
          {!g && (
            <button className="btn" disabled={busy} onClick={() => act(`/admin/support/${shopId}/grant-request`)}>
              {t("ขอสิทธิ์อีก 1 ชั่วโมง")}
            </button>
          )}
          {g && (
            <button className="btn" disabled={busy} onClick={() => act(`/admin/support/${shopId}/grant-end`)}>
              {g.status === "requested" ? t("ยกเลิกคำขอ") : t("ปิดสิทธิ์ตอนนี้")}
            </button>
          )}
        </div>
        <span className="adm-help">{t("ขอสิทธิ์แล้วร้านต้องกดอนุญาตเอง สิทธิ์อยู่ 1 ชั่วโมง ร้านยกเลิกได้ทุกเมื่อ")}</span>
      </section>
      <HelpEditLog edits={d.edits} />
    </div>
  );
}
