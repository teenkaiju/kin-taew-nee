/** ประวัติการสั่ง (ดีไซน์ iOS AcctHistory): ค้นหาร้าน/เมนู · กรองวิธีรับ/ยกเลิก · แบ่งตามเดือน (เวลาไทย) · โหลดเพิ่มทีละ 20 · แตะแถวไปหน้าออเดอร์ */
import { useEffect, useRef, useState } from "react";
import { api, baht, METHOD_TH, STATUS_TH } from "@/lib/api.ts";
import { Link, navigate } from "@/app/router.tsx";
import { useSession } from "@/app/session.tsx";
import { ErrorBox } from "@/components/ui.tsx";
import { EmptyState, SkeletonList, stagger } from "@/lib/motion.tsx";
import { TabBar } from "@/features/customer/components/TabBar.tsx";
import { locale, t } from "@/lib/i18n.ts";
import { initialOf } from "@/lib/initial.ts";

type Row = {
  id: string;
  code: string;
  status: string;
  method: string;
  total: number;
  shop_name: string;
  created_at: number;
  item_count?: number;
  item_summary?: string | null;
  refund_status?: string | null;
};
type Filter = "" | "pickup" | "delivery" | "dinein" | "cancelled";

const PATH = "/account/history";
const PAGE = 20;
const BKK = "Asia/Bangkok";
const FILTERS: { key: Filter; label: string }[] = [
  { key: "", label: "ทั้งหมด" },
  { key: "pickup", label: "รับที่ร้าน" },
  { key: "delivery", label: "ร้านส่ง" },
  { key: "dinein", label: "กินที่ร้าน" },
  { key: "cancelled", label: "ยกเลิกแล้ว" },
];

const isVoid = (o: Row) => o.status === "cancelled" || o.status === "rejected";

/** ป้ายสถานะ (ข้อความจาก STATUS_TH เดิม + จุดสี) */
function statusTag(o: Row): { text: string; tone: string } {
  if (o.refund_status === "done") return { text: t("คืนเงินแล้ว"), tone: "blue" };
  if (o.refund_status) return { text: t("รอเงินคืน"), tone: "warn" };
  if (o.status === "completed") return { text: STATUS_TH.completed, tone: "" };
  if (o.status === "cancelled") return { text: STATUS_TH.cancelled, tone: "bad" };
  if (o.status === "rejected") return { text: STATUS_TH.rejected, tone: "bad" };
  if (o.status === "pending_payment" || o.status === "awaiting_slip" || o.status === "slip_review") return { text: STATUS_TH[o.status], tone: "warn" };
  if (o.status === "ready" || o.status === "delivered" || o.status === "served") return { text: STATUS_TH[o.status], tone: "ok" };
  return { text: STATUS_TH[o.status] ?? o.status, tone: "brand" };
}

/** "ข้าว x2 · น้ำ x1" (จาก /orders) → "ข้าว ×2, น้ำ" */
function itemsText(summary: string | null | undefined) {
  if (!summary) return "";
  return summary
    .split(" · ")
    .map((s) => s.replace(/ x1$/, "").replace(/ x(\d+)$/, " ×$1"))
    .join(", ");
}

/** วัน "YYYY-MM-DD" และเดือน "YYYY-MM" ตามเวลาไทย */
const bkkDay = (sec: number) => new Date((sec + 7 * 3600) * 1000).toISOString().slice(0, 10);
const bkkMonth = (sec: number) => bkkDay(sec).slice(0, 7);

const monthName = (m: string) => new Date(`${m}-01T00:00:00Z`).toLocaleDateString(locale(), { month: "long", year: "numeric", timeZone: "UTC" });

/** "วันนี้ 12:10" / "เมื่อวาน 12:10" / "13 ธ.ค. 12:10" */
function whenText(sec: number) {
  const time = new Date(sec * 1000).toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit", timeZone: BKK });
  const now = Date.now() / 1000;
  const day = bkkDay(sec);
  if (day === bkkDay(now)) return t("วันนี้ {0}", { 0: time });
  if (day === bkkDay(now - 86400)) return t("เมื่อวาน {0}", { 0: time });
  const date = new Date(sec * 1000).toLocaleDateString(locale(), {
    day: "numeric",
    month: "short",
    timeZone: BKK,
    ...(bkkDay(sec).slice(0, 4) !== bkkDay(now).slice(0, 4) ? { year: "2-digit" as const } : {}),
  });
  return `${date} ${time}`;
}

/** จัดแถวเป็นกลุ่มตามเดือน (เรียงใหม่ไปเก่าตามที่ API ส่งมา) */
function byMonth(rows: Row[]) {
  const groups: { month: string; rows: Row[] }[] = [];
  for (const o of rows) {
    const m = bkkMonth(o.created_at);
    const g = groups[groups.length - 1];
    if (g?.month === m) g.rows.push(o);
    else groups.push({ month: m, rows: [o] });
  }
  return groups;
}

export default function AccountHistoryPage() {
  const { me } = useSession();
  const [input, setInput] = useState("");
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<Filter>("");
  const [rows, setRows] = useState<Row[] | null>(null);
  const [more, setMore] = useState(false);
  const [busy, setBusy] = useState<"" | "list" | "more">("");
  const [error, setError] = useState<string | null>(null);
  // ตัวนับคำขอ: คำตอบของการค้นหา/ตัวกรองเก่าที่มาช้า ไม่ทับผลใหม่
  const req = useRef(0);

  useEffect(() => {
    if (me && !me.user) navigate(`/login?next=${encodeURIComponent(PATH)}`, true);
  }, [me]);

  // พิมพ์ค้นหา: รอหยุดพิมพ์ 300ms ค่อยค้น
  useEffect(() => {
    const id = setTimeout(() => setQ(input.trim()), 300);
    return () => clearTimeout(id);
  }, [input]);

  function load(before?: number) {
    const id = ++req.current;
    const p = new URLSearchParams({ limit: String(PAGE) });
    if (filter) p.set("filter", filter);
    if (q) p.set("q", q);
    if (before) p.set("before", String(before));
    setBusy(before ? "more" : "list");
    setError(null);
    api<{ orders: Row[] }>(`/orders?${p}`)
      .then((r) => {
        if (id !== req.current) return;
        setRows((prev) => (before && prev ? [...prev, ...r.orders] : r.orders));
        setMore(r.orders.length === PAGE);
      })
      .catch((e) => id === req.current && setError(e.message))
      .finally(() => id === req.current && setBusy(""));
  }

  useEffect(() => {
    if (!me?.user) return;
    load();
  }, [me, q, filter]);

  const groups = rows ? byMonth(rows) : [];
  const searching = !!q || !!filter;

  return (
    <div className="phone acb-page">
      <header className="acb-head">
        <Link href="/account" className="acb-back">
          <svg
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="m15 5-7 7 7 7" />
          </svg>
          <span>{t("บัญชี")}</span>
        </Link>
        <h1>{t("ประวัติการสั่ง")}</h1>
      </header>

      <main className="phone-body acb-body" style={{ gap: 12 }}>
        <label className="acb-search">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <path d="M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4" />
          </svg>
          <span className="sr-only">{t("ค้นหาร้านหรือเมนู")}</span>
          <input
            type="search"
            value={input}
            placeholder={t("ค้นหาร้านหรือเมนู")}
            maxLength={40}
            enterKeyHint="search"
            onInput={(e) => setInput(e.currentTarget.value)}
          />
        </label>

        <div className="acb-chips" role="group" aria-label={t("กรองออเดอร์")}>
          {FILTERS.map((f) => (
            <button key={f.key || "all"} type="button" className="acb-chip" aria-pressed={filter === f.key} onClick={() => setFilter(f.key)}>
              {t(f.label)}
            </button>
          ))}
        </div>

        <ErrorBox message={error} />
        {!rows && !error && <SkeletonList rows={4} label={t("กำลังโหลด…")} />}
        <p className="sr-only" role="status">
          {rows && searching ? (rows.length ? t("พบ {0} ออเดอร์", { 0: rows.length + (more ? "+" : "") }) : t("ไม่พบออเดอร์ที่ตรงกัน")) : ""}
        </p>

        {rows?.length === 0 &&
          (searching ? (
            <EmptyState icon={SEARCH_ICON} title={t("ไม่พบออเดอร์ที่ตรงกัน")} sub={t("ลองคำอื่น หรือเลือก ทั้งหมด")}>
              <button
                type="button"
                className="acb-btn"
                onClick={() => {
                  setInput("");
                  setQ("");
                  setFilter("");
                }}
              >
                {t("ล้างการค้นหา")}
              </button>
            </EmptyState>
          ) : (
            <EmptyState icon={BAG_ICON} title={t("ยังไม่มีออเดอร์")} sub={t("หิวแล้วเลือกร้านแถวมอได้เลย")}>
              <Link href="/" className="btn primary sm">
                {t("เลือกร้าน")}
              </Link>
            </EmptyState>
          ))}

        {groups.map((g, gi) => {
          const live = g.rows.filter((o) => !isVoid(o));
          const sum = live.reduce((a, o) => a + o.total, 0);
          const head = [monthName(g.month), t("{0} ออเดอร์", { 0: g.rows.length }), live.length ? baht(sum) : null].filter(Boolean).join(" · ");
          return (
            <section key={g.month} className={`stack${busy === "list" ? " acb-busy" : ""}`} style={{ gap: 10 }} aria-labelledby={`acb-m-${g.month}`}>
              <h2 className="acb-label" id={`acb-m-${g.month}`}>
                {head}
              </h2>
              <ul className="acb-card acb-list">
                {g.rows.map((o, i) => {
                  const tag = statusTag(o);
                  const items = itemsText(o.item_summary);
                  return (
                    <li key={o.id} className="an-up" style={gi === 0 ? stagger(i) : undefined}>
                      <Link href={`/o/${o.id}`} className="acb-order">
                        <span className="acb-avatar" aria-hidden="true">
                          {initialOf(o.shop_name)}
                        </span>
                        <span className="acb-order-text">
                          <span className="acb-order-top">
                            <span className="shop">{o.shop_name}</span>
                            <span className={`sum${isVoid(o) ? " void" : ""}`}>{baht(o.total)}</span>
                          </span>
                          {items && <span className="acb-order-items">{items}</span>}
                          <span className="acb-order-meta">
                            <span className={`acb-tag ${tag.tone}`}>{tag.text}</span>
                            <span>
                              {METHOD_TH[o.method] ?? o.method} · {whenText(o.created_at)}
                            </span>
                          </span>
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}

        {rows && more && (
          <button type="button" className="acb-btn" disabled={!!busy} onClick={() => load(rows[rows.length - 1].created_at)}>
            {busy === "more" ? t("กำลังโหลด…") : t("โหลดเพิ่ม")}
          </button>
        )}

        {!!rows?.length && <p className="acb-foot">{t("แตะออเดอร์เพื่อดูรายละเอียด สั่งอีกครั้ง หรือแจ้งปัญหา")}</p>}
      </main>
      <TabBar active="account" />
    </div>
  );
}

const BAG_ICON = (
  <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
    <path d="M5 8h14l-1 12H6L5 8zM9 8V6a3 3 0 0 1 6 0v2" />
  </svg>
);
const SEARCH_ICON = (
  <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
    <path d="M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4" />
  </svg>
);
