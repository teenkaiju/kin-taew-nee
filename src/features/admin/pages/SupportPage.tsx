import { useCallback, useEffect, useState, type ReactNode } from "react";
import { LastLine } from "@/components/ChatBits.tsx";
import { api, timeTH } from "@/lib/api.ts";
import { Link } from "@/app/router.tsx";
import { ErrorBox } from "@/components/ui.tsx";
import { Loading } from "../components/Skeleton.tsx";
import { usePolling } from "@/lib/polling.ts";
import { useLiveRoom } from "@/lib/chat-socket.ts";
import { INBOX_EVENT } from "../lib/inbox.ts";
import { useNarrow } from "@/lib/use-narrow.ts";
import { SupportThread, dayTime, useMinutesLeft, type HelpEdit, type HelpGrant, type SupportMsg } from "@/components/SupportThread.tsx";
import { t } from "@/lib/i18n.ts";
import { Icon, PageHead } from "../components/AdminLayout.tsx";
import { span } from "../components/Overview.tsx";
import type { CaseInfo } from "@/components/CaseHelp.tsx";
import { BoxPills, CaseBar, CaseTag, inBox, type Box, type CaseCols } from "../components/CaseBits.tsx";
import { TeamNotes } from "../components/TeamNotes.tsx";
import { SuggestInput } from "../components/SuggestInput.tsx";
import { DeleteChat, unsend } from "../components/RoomActions.tsx";
import { GrantStatus, OrderPopup, SetupPopup } from "../components/ChatPopups.tsx";
import { ChatTools } from "../components/ChatTools.tsx";
import { CustomerPane, type CustomerThread } from "./CustomerInbox.tsx";

type Thread = {
  shop_id: string;
  shop_name: string;
  last_at: number;
  last_body: string | null;
  last_mine?: number;
  last_read?: number;
  unread: number;
  grant_status: "requested" | "granted" | null;
  grant_expires: number | null;
} & CaseCols;
type Detail = {
  shop: { id: string; name: string; status: string };
  messages: SupportMsg[];
  peer_seen_at?: number;
  grant: HelpGrant;
  edits: HelpEdit[];
  case?: CaseInfo;
  now: number;
};

type Tab = "all" | "shop" | "customer";
/** ห้องแชทหนึ่งแถว · key = "shop:<id>" หรือ "customer:<id>" */
type Room = { key: string; side: "shop" | "customer"; name: string; last: ReactNode; help?: ReactNode; at: number; unread: number } & CaseCols;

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
  const [appOnly, setAppOnly] = useState(false);
  const [score, setScore] = useState<{ avg: number | null; count: number }>();
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState("");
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
  // มีใครทักมา: AdminApp ถือสายสดไว้แล้วบอกหน้านี้
  useEffect(() => {
    addEventListener(INBOX_EVENT, load);
    return () => removeEventListener(INBOX_EVENT, load);
  }, [load]);
  usePolling(load, 60_000);

  if (!threads || !customers)
    return (
      <>
        <PageHead title={t("กล่องซัพพอร์ต")} />
        <ErrorBox message={error} />
        {!error && <Loading />}
      </>
    );

  /** สถานะช่วยตั้งค่าอยู่คนละบรรทัดกับข้อความล่าสุด: ร้านทักมาต้องเห็นเสมอ */
  const helpLine = (th: Thread) =>
    th.grant_status === "granted" && th.grant_expires && serverNow ? (
      <span className="adm-tag info">{t("ช่วยตั้งค่าอยู่ · เหลือ {0} นาที", { 0: Math.max(0, Math.ceil((th.grant_expires - serverNow) / 60)) })}</span>
    ) : th.grant_status === "requested" ? (
      <span className="adm-tag warn">{t("รอร้านกดอนุญาต")}</span>
    ) : null;
  const rooms: Room[] = [
    ...threads.map((th) => ({
      ...th,
      key: `shop:${th.shop_id}`,
      side: "shop" as const,
      name: th.shop_name,
      last: lastSaid(th, t("ร้าน")),
      help: helpLine(th),
      at: th.last_at,
    })),
    ...customers.map((th) => ({
      ...th,
      key: `customer:${th.user_id}`,
      side: "customer" as const,
      name: th.user_name,
      last: lastSaid(th, t("ลูกค้า")),
      at: th.last_at,
    })),
  ].sort((a, b) => b.at - a.at);
  const waiting = (side?: Room["side"]) => rooms.filter((r) => r.unread > 0 && (!side || r.side === side)).length;
  const inTab = rooms.filter((r) => tab === "all" || r.side === tab);
  const appCases = inTab.filter((r) => inBox(r, box) && r.case_topic === "app");
  const shown = appOnly ? appCases : inTab.filter((r) => inBox(r, box));
  const [side, id] = open ? [open.slice(0, open.indexOf(":")), open.slice(open.indexOf(":") + 1)] : [];
  const gone = () => {
    setOpen(null);
    load();
  };
  const pane = !id ? (
    <div className="empty adm-roomless">{t("เลือกห้องทางซ้ายเพื่อเปิดอ่าน")}</div>
  ) : side === "shop" ? (
    <ThreadPane key={open} shopId={id} onChange={load} onGone={gone} />
  ) : (
    <CustomerPane key={open} userId={id} onChange={load} onGone={gone} />
  );
  const TABS: [Tab, string, number][] = [
    ["all", t("ทั้งหมด"), waiting()],
    ["shop", t("ร้านค้า"), waiting("shop")],
    ["customer", t("ลูกค้า"), waiting("customer")],
  ];

  const notes = id && <TeamNotes key={open} compact={narrow} side={side === "shop" ? "shop" : "customer"} id={id} />;
  // มือถือ: เปิดห้องแล้วเห็นห้องเดียวเต็มจอ
  if (narrow && open)
    return (
      <div className="adm-chat one">
        <button className="adm-back" onClick={() => setOpen(null)}>
          <Icon name="back" size={20} /> {t("แชททั้งหมด")}
        </button>
        {notes}
        {pane}
      </div>
    );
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
          <div className="start">
            <SuggestInput
              value={q}
              label={t("เริ่มคุยกับร้านหรือลูกค้า")}
              placeholder={t("ค้นหาร้านหรือลูกค้าเพื่อเริ่มคุย")}
              onChange={setQ}
              onPick={(g) => {
                setOpen(`${g.kind === "shop" ? "shop" : "customer"}:${g.id}`);
                setQ("");
              }}
            />
          </div>
          <BoxPills box={box} onChange={setBox} rows={inTab}>
            {(appOnly || appCases.length > 0) && (
              <button type="button" className={appOnly ? "on" : ""} aria-pressed={appOnly} onClick={() => setAppOnly(!appOnly)}>
                {t("แอปมีปัญหา")} {appCases.length}
              </button>
            )}
          </BoxPills>
          <ul className="adm-picks" aria-label={t("ห้องแชท")}>
            {shown.length === 0 && <li className="empty">{box === "open" ? t("ไม่มีเคสที่เปิดอยู่") : t("ยังไม่มีเคสที่ปิดแล้ว")}</li>}
            {shown.map((r) => (
              <li key={r.key}>
                <button className={`adm-pick room${open === r.key ? " on" : ""}`} onClick={() => setOpen(r.key)} aria-expanded={open === r.key}>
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
                    {r.help}
                  </span>
                  <span className="at">
                    {serverNow ? span(serverNow - r.at) : dayTime(r.at)}
                    {r.unread > 0 && <span className="adm-count">{r.unread}</span>}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {!!score?.count && <span className="adm-help">{t("คะแนน 30 วัน {0} ★ จาก {1} เคส", { 0: score.avg ?? "-", 1: score.count })}</span>}
          {!narrow && notes}
        </div>
        {!narrow && pane}
      </div>
    </>
  );
}

/** ข้อความล่าสุด บอกว่าใครพิมพ์ และของเราถูกอ่านหรือยัง */
const lastSaid = (th: { last_body: string | null; last_mine?: number; last_read?: number }, peer: string) =>
  th.last_body ? <LastLine last={{ body: t(th.last_body), mine: !!th.last_mine, read: !!th.last_read }} peer={peer} /> : "";

/** ตัวอักษรแรกที่อ่านออก: ข้ามสระหน้า (เ แ โ ใ ไ) และเครื่องหมาย */
const faceOf = (name: string) => name.match(/[ก-ฮA-Za-z0-9]/)?.[0].toUpperCase() ?? "?";

function ThreadPane({ shopId, onChange, onGone }: { shopId: string; onChange: () => void; onGone: () => void }) {
  const [d, setD] = useState<Detail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  /** การ์ดที่กดดูรายละเอียด */
  const [card, setCard] = useState<{ kind: "order"; id: string; code: string } | { kind: "setup"; note?: string } | null>(null);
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
  const live = useLiveRoom(`/admin/support/${encodeURIComponent(shopId)}/ws`, load);
  const g = d?.grant;
  const left = useMinutesLeft(g?.status === "granted" ? g.expires_at : null, d?.now);

  // หมดชั่วโมงแล้ว: หัวห้องกลับเป็นปุ่มขอใหม่เอง
  const over = g?.status === "granted" && left === 0;
  useEffect(() => {
    if (over) load();
  }, [over]);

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
  const cancel = () => act(`/admin/support/${shopId}/grant-end`);
  /** คำขอมีการ์ดในแชทแล้ว: ยกเลิกที่การ์ด ไม่ต้องมีปุ่มซ้ำที่หัวห้อง */
  const asked = g?.status === "requested" && d.messages.some((m) => m.kind === "grant" && m.meta?.grant === g.id);
  return (
    <section className="adm-card adm-thread" aria-labelledby="thread-h">
      <div className="adm-card-head">
        <h2 id="thread-h">
          <Link href={`/admin/shop/${shopId}`} className="adm-name">
            {d.shop.name}
          </Link>
        </h2>
        {g?.status === "granted" ? (
          <span className="adm-tag info" title={t("ถึง {0}", { 0: timeTH(g.expires_at!) })}>
            {t("ร้านอนุญาตแล้ว · เหลือ {0} นาที", { 0: left })}
          </span>
        ) : g?.status === "requested" ? (
          <span className="adm-tag warn">{t("ส่งคำขอแล้ว รอร้านกดอนุญาต")}</span>
        ) : (
          <span className="adm-muted hide-narrow">{t("ยังไม่มีสิทธิ์ช่วยตั้งค่า")}</span>
        )}
        <div className="adm-actions grant">
          {g?.status === "granted" && (
            <Link href={`/admin/help/${shopId}`} className="btn sm primary">
              {t("เข้าโหมดช่วยแก้ร้าน")}
            </Link>
          )}
          {asked ? null : g ? (
            <button className="btn sm" disabled={busy} onClick={cancel}>
              {g.status === "requested" ? t("ยกเลิกคำขอ") : t("ปิดสิทธิ์ตอนนี้")}
            </button>
          ) : (
            <button
              className="btn sm"
              disabled={busy}
              title={t("ขอสิทธิ์แล้วร้านต้องกดอนุญาตเอง สิทธิ์อยู่ 1 ชั่วโมง ร้านยกเลิกได้ทุกเมื่อ")}
              onClick={() => act(`/admin/support/${shopId}/grant-request`)}
            >
              {t("ขอช่วยตั้งค่า")}
            </button>
          )}
          {d.edits.length > 0 && (
            <Link href={`/admin/shop/${shopId}?tab=log`} className="btn sm">
              {t("ประวัติการแก้ไข")}
            </Link>
          )}
          {d.messages.length > 0 && <DeleteChat path={`/admin/support/${shopId}`} side="shop" caseOpen={!!d.case?.open} onDone={onGone} />}
        </div>
      </div>
      <CaseBar k={d.case} busy={busy} onClose={() => act(`/admin/support/${shopId}/close`)} note={g ? t("สิทธิ์ช่วยตั้งค่าจะปิดตามไปด้วย") : undefined} />
      <ErrorBox message={error} />
      <SupportThread
        side="team"
        title={d.shop.name}
        messages={d.messages}
        peerSeen={d.peer_seen_at}
        live={live}
        photoPath={`/api/admin/support/${shopId}/photos`}
        sendPath={`/admin/support/${shopId}/messages`}
        onSent={() => {
          onChange();
          return load();
        }}
        placeholder={t("พิมพ์ตอบร้าน")}
        onUnsend={(m) => unsend(`/admin/support/${shopId}`, m, load)}
        grantCard={(x) => <GrantStatus g={x} busy={busy} onCancel={cancel} onOpen={() => setCard({ kind: "setup" })} />}
        onCalled={(m) => act(`/admin/support/${shopId}/messages/${m.id}/called`)}
        onOpenCard={(m) => setCard(m.kind === "order" ? { kind: "order", id: m.id, code: m.meta.code } : { kind: "setup", note: m.meta.note })}
        tools={(photo, write) => <ChatTools side="shop" id={shopId} onPhoto={photo} write={write} />}
      />
      {card?.kind === "order" && <OrderPopup shopId={shopId} messageId={card.id} code={card.code} onClose={() => setCard(null)} />}
      {card?.kind === "setup" && (
        <SetupPopup
          shopId={shopId}
          name={d.shop.name}
          note={card.note}
          grant={g ?? null}
          edits={d.edits}
          busy={busy}
          onAsk={() => {
            setCard(null);
            act(`/admin/support/${shopId}/grant-request`);
          }}
          onClose={() => setCard(null)}
        />
      )}
    </section>
  );
}
