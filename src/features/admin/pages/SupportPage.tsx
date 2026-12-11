import { useCallback, useEffect, useState } from "react";
import { api, timeTH } from "@/lib/api.ts";
import { Link } from "@/app/router.tsx";
import { ErrorBox, Loading } from "@/components/ui.tsx";
import { usePolling } from "@/lib/polling.ts";
import { useNarrow } from "@/lib/use-narrow.ts";
import { HelpEditLog, SupportThread, dayTime, useMinutesLeft, type HelpEdit, type HelpGrant, type SupportMsg } from "@/components/SupportThread.tsx";
import { t } from "@/lib/i18n.ts";

type Thread = {
  shop_id: string;
  shop_name: string;
  last_at: number;
  last_body: string | null;
  unread: number;
  grant_status: "requested" | "granted" | null;
  grant_expires: number | null;
};
type Detail = { shop: { id: string; name: string; status: string }; messages: SupportMsg[]; grant: HelpGrant; edits: HelpEdit[]; now: number };

/** กล่องซัพพอร์ต (แอดมิน): คุยกับร้าน · ขอสิทธิ์ช่วยตั้งค่า 1 ชม. · เข้าโหมดช่วยแก้ร้าน */
export default function SupportPage() {
  const [threads, setThreads] = useState<Thread[] | null>(null);
  const [serverNow, setServerNow] = useState<number>();
  const [open, setOpen] = useState<string | null>(() => new URLSearchParams(location.search).get("shop"));
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [found, setFound] = useState<{ id: string; name: string }[]>([]);
  const narrow = useNarrow();

  const load = useCallback(async () => {
    try {
      const r = await api<{ threads: Thread[]; now: number }>("/admin/support");
      setThreads(r.threads);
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

  const unanswered = threads?.filter((x) => x.unread > 0).length ?? 0;
  const pane = open ? <ThreadPane key={open} shopId={open} onChange={load} /> : <div className="empty">{t("เลือกร้านทางซ้ายเพื่อเปิดอ่าน")}</div>;

  return (
    <div className="stack" style={{ gap: 12 }}>
      <h1 style={{ fontSize: 26 }}>
        {t("กล่องซัพพอร์ต")}
        {unanswered > 0 && <span className="small muted"> · {t("ยังไม่ตอบ {0}", { 0: unanswered })}</span>}
      </h1>
      <ErrorBox message={error} />
      <label className="field" style={{ maxWidth: 360 }}>
        {t("เริ่มคุยกับร้าน")}
        <input className="input" value={q} onChange={(e) => search(e.target.value)} placeholder={t("พิมพ์ชื่อร้าน")} />
      </label>
      {found.length > 0 && (
        <div className="row wrap" style={{ gap: 6 }}>
          {found.map((s) => (
            <button
              key={s.id}
              className="chip"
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
      {!threads ? (
        <Loading />
      ) : (
        <div className="chat-split">
          <ul className="chat-list" aria-label={t("รายการร้าน")}>
            {threads.length === 0 && (
              <li className="small muted" style={{ padding: 12 }}>
                {t("ยังไม่มีร้านทักมา")}
              </li>
            )}
            {threads.map((th) => (
              <li key={th.shop_id}>
                <button
                  className={`chat-row${open === th.shop_id ? " on" : ""}`}
                  onClick={() => setOpen(open === th.shop_id ? null : th.shop_id)}
                  aria-expanded={open === th.shop_id}
                >
                  <span className="stack" style={{ gap: 2, minWidth: 0, flex: 1, textAlign: "left" }}>
                    <strong>{th.shop_name}</strong>
                    <span className="small muted" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {th.grant_status === "granted" && th.grant_expires && serverNow
                        ? t("ร้านอนุญาตแล้ว · เหลือ {0} นาที", { 0: Math.max(0, Math.ceil((th.grant_expires - serverNow) / 60)) })
                        : th.grant_status === "requested"
                          ? t("รอร้านกดอนุญาต")
                          : `${th.last_body ? t(th.last_body) : ""} · ${dayTime(th.last_at)}`}
                    </span>
                  </span>
                  {th.unread > 0 && <span className="unread">{th.unread}</span>}
                </button>
                {narrow && open === th.shop_id && <div className="chat-inline">{pane}</div>}
              </li>
            ))}
          </ul>
          {!narrow && <div className="chat-pane">{pane}</div>}
        </div>
      )}
    </div>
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
    <div className="stack" style={{ gap: 10 }}>
      <ErrorBox message={error} />
      <div className="row between wrap" style={{ gap: 8 }}>
        <span className="small">
          {g?.status === "granted"
            ? t("ร้านอนุญาตแล้ว · เหลือ {0} นาที (ถึง {1})", { 0: left, 1: timeTH(g.expires_at!) })
            : g?.status === "requested"
              ? t("ส่งคำขอแล้ว รอร้านกดอนุญาต")
              : t("ยังไม่มีสิทธิ์ช่วยตั้งค่า")}
        </span>
        <div className="row wrap" style={{ gap: 6 }}>
          {g?.status === "granted" && (
            <Link href={`/admin/help/${shopId}`} className="btn primary sm">
              {t("เข้าโหมดช่วยแก้ร้าน")}
            </Link>
          )}
          {!g && (
            <button className="btn sm" disabled={busy} onClick={() => act(`/admin/support/${shopId}/grant-request`)}>
              {t("ขอสิทธิ์อีก 1 ชั่วโมง")}
            </button>
          )}
          {g && (
            <button className="btn sm" disabled={busy} onClick={() => act(`/admin/support/${shopId}/grant-end`)}>
              {g.status === "requested" ? t("ยกเลิกคำขอ") : t("ปิดสิทธิ์ตอนนี้")}
            </button>
          )}
        </div>
      </div>
      <SupportThread
        title={d.shop.name}
        sub={t("ขอสิทธิ์แล้วร้านต้องกดอนุญาตเอง สิทธิ์อยู่ 1 ชั่วโมง ร้านยกเลิกได้ทุกเมื่อ")}
        messages={d.messages}
        sendPath={`/admin/support/${shopId}/messages`}
        onSent={() => {
          load();
          onChange();
        }}
        placeholder={t("ตอบร้าน")}
      />
      <HelpEditLog edits={d.edits} />
    </div>
  );
}
