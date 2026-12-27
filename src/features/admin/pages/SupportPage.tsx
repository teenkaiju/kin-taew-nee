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
import { CustomerPane, type CustomerThread } from "./CustomerInbox.tsx";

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

type Tab = "all" | "shop" | "customer";
/** ห้องแชทหนึ่งแถว · key = "shop:<id>" หรือ "customer:<id>" */
type Room = { key: string; side: "shop" | "customer"; name: string; last: string; at: number; unread: number } & CaseCols;

/** กล่องซัพพอร์ต (แคนวาส AD-Chat): ห้องของร้านและลูกค้าในรายการเดียว เรียงตามข้อความล่าสุด · ขอสิทธิ์ช่วยตั้งค่า 1 ชม. */
export default function SupportPage() {
  const [threads, setThreads] = useState<Thread[] | null>(null);
  const [serverNow, setServerNow] = useState<number>();
  const [customers, setCustomers] = useState<CustomerThread[] | null>(null);
  // แจ้งเตือน "ลูกค้าทักทีมงาน" พามาที่ ?user=… · ร้านทัก ?shop=…
  const [open, setOpen] = useState<string | null>(() => {
    const p = new URLSearchParams(location.search);
    const user = p.get("user");
    const shop = p.get("shop");
    return user ? `customer:${user}` : shop ? `shop:${shop}` : null;
  });
  const [tab, setTab] = useState<Tab>("all");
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

  if (!threads || !customers)
    return (
      <>
        <PageHead title={t("กล่องซัพพอร์ต")} />
        <ErrorBox message={error} />
        {!error && <Loading />}
      </>
    );

  const helpLine = (th: Thread) =>
    th.grant_status === "granted" && th.grant_expires && serverNow
      ? t("ร้านอนุญาตแล้ว · เหลือ {0} นาที", { 0: Math.max(0, Math.ceil((th.grant_expires - serverNow) / 60)) })
      : th.grant_status === "requested"
        ? t("รอร้านกดอนุญาต")
        : th.last_body
          ? t(th.last_body)
          : "";
  const rooms: Room[] = [
    ...threads.map((th) => ({ ...th, key: `shop:${th.shop_id}`, side: "shop" as const, name: th.shop_name, last: helpLine(th), at: th.last_at })),
    ...customers.map((th) => ({
      ...th,
      key: `customer:${th.user_id}`,
      side: "customer" as const,
      name: th.user_name,
      last: th.last_body ?? "",
      at: th.last_at,
    })),
  ].sort((a, b) => b.at - a.at);
  const waiting = (side?: Room["side"]) => rooms.filter((r) => r.unread > 0 && (!side || r.side === side)).length;
  const inTab = rooms.filter((r) => tab === "all" || r.side === tab);
  const shown = inTab.filter((r) => inBox(r, box));
  const [side, id] = open ? [open.slice(0, open.indexOf(":")), open.slice(open.indexOf(":") + 1)] : [];
  const pane = !id ? (
    <div className="empty adm-roomless">{t("เลือกห้องทางซ้ายเพื่อเปิดอ่าน")}</div>
  ) : side === "shop" ? (
    <ThreadPane key={open} shopId={id} onChange={load} />
  ) : (
    <CustomerPane key={open} userId={id} onChange={load} />
  );
  const TABS: [Tab, string, number][] = [
    ["all", t("ทั้งหมด"), waiting()],
    ["shop", t("ร้านค้า"), waiting("shop")],
    ["customer", t("ลูกค้า"), waiting("customer")],
  ];

  return (
    <>
      <PageHead title={waiting() > 0 ? t("กล่องซัพพอร์ต · ยังไม่ตอบ {0}", { 0: waiting() }) : t("กล่องซัพพอร์ต")} />
      <ErrorBox message={error} />
      <div className="adm-chat">
        <div className="adm-rooms">
          <div className="adm-tabs" role="group" aria-label={t("คุยกับใคร")}>
            {TABS.map(([k, label, n]) => (
              <button key={k} className={tab === k ? "on" : ""} aria-pressed={tab === k} onClick={() => setTab(k)}>
                {label}
                {n > 0 && <span className="n">{n}</span>}
              </button>
            ))}
          </div>
          <BoxPills box={box} onChange={setBox} rows={inTab} />
          {narrow && open && !shown.some((r) => r.key === open) && <div className="adm-inline">{pane}</div>}
          <ul className="adm-picks" aria-label={t("ห้องแชท")}>
            {shown.length === 0 && <li className="empty">{box === "open" ? t("ไม่มีเคสที่เปิดอยู่") : t("ยังไม่มีเคสที่ปิดแล้ว")}</li>}
            {shown.map((r) => (
              <li key={r.key}>
                <button
                  className={`adm-pick room${open === r.key ? " on" : ""}`}
                  onClick={() => setOpen(open === r.key && narrow ? null : r.key)}
                  aria-expanded={open === r.key}
                >
                  <span className={`face ${r.side}`} aria-hidden="true">
                    {faceOf(r.name)}
                  </span>
                  <span className="who">
                    <span className="name">
                      <span>
                        {r.name}
                        <CaseTag c={r} />
                      </span>
                    </span>
                    <span className="meta">
                      <span className="sr-only">{r.side === "shop" ? t("ร้านค้า") : t("ลูกค้า")} </span>
                      {r.last}
                    </span>
                  </span>
                  <span className="at">
                    {serverNow ? span(serverNow - r.at) : dayTime(r.at)}
                    {r.unread > 0 && <span className="adm-count">{r.unread}</span>}
                  </span>
                </button>
                {narrow && open === r.key && <div className="adm-inline">{pane}</div>}
              </li>
            ))}
          </ul>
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
                    setOpen(`shop:${s.id}`);
                    setFound([]);
                    setQ("");
                  }}
                >
                  {s.name}
                </button>
              ))}
            </div>
          )}
          {!!score?.count && <span className="adm-help">{t("คะแนน 30 วัน {0} ★ จาก {1} เคส", { 0: score.avg ?? "-", 1: score.count })}</span>}
        </div>
        {!narrow && pane}
      </div>
    </>
  );
}

/** ตัวอักษรแรกที่อ่านออก: ข้ามสระหน้า (เ แ โ ใ ไ) และเครื่องหมาย */
const faceOf = (name: string) => name.match(/[ก-ฮA-Za-z0-9]/)?.[0].toUpperCase() ?? "?";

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
