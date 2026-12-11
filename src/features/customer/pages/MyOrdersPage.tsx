import { useEffect, useState } from "react";
import { api, baht, METHOD_TH, STATUS_TH } from "@/lib/api.ts";
import { Link, navigate } from "@/app/router.tsx";
import { useSession } from "@/app/session.tsx";
import { ErrorBox } from "@/components/ui.tsx";
import { EmptyState, SkeletonList, stagger } from "@/lib/motion.tsx";
import { TabBar } from "@/features/customer/components/TabBar.tsx";
import { PageHead } from "@/features/customer/components/kit.tsx";
import { reorder } from "@/features/customer/pages/OrderPage.tsx";
import { locale, t } from "@/lib/i18n.ts";

type Row = {
  id: string;
  code: string;
  status: string;
  method: string;
  total: number;
  shop_name: string;
  created_at: number;
  pickup_code: string | null;
  reject_reason: string | null;
  item_count?: number;
  item_summary?: string | null;
  refund_status?: string | null;
};

const TERMINAL = ["completed", "cancelled", "rejected"];
const PAYING = ["pending_payment", "awaiting_slip"];
/** รีวิวได้ภายใน 7 วัน (ฝั่งเซิร์ฟเวอร์ตรวจซ้ำ) */
const REVIEW_SEC = 7 * 86400;

const isActive = (o: Row) => !TERMINAL.includes(o.status) || (!!o.refund_status && o.refund_status !== "done");

function pill(o: Row): { text: string; tone: string } {
  if (o.refund_status === "done") return { text: t("คืนเงินแล้ว"), tone: "blue" };
  if (o.refund_status) return { text: t("รอเงินคืน"), tone: "warn" };
  if (o.status === "completed") return { text: t("เสร็จแล้ว"), tone: "" };
  if (o.status === "cancelled" || o.status === "rejected") return { text: STATUS_TH[o.status], tone: "bad" };
  if (["ready", "delivered", "served"].includes(o.status)) return { text: o.method === "pickup" ? t("พร้อมรับ") : STATUS_TH[o.status], tone: "ok" };
  if (PAYING.includes(o.status) || o.status === "slip_review") return { text: STATUS_TH[o.status], tone: "warn" };
  return { text: STATUS_TH[o.status] ?? o.status, tone: "brand" };
}

function action(o: Row) {
  if (o.refund_status && o.refund_status !== "done") return t("ดูเงินคืน");
  if (PAYING.includes(o.status)) return t("จ่ายเงิน");
  if (o.method === "pickup" && o.status === "ready") return t("ดูรหัสรับ");
  return t("ดูสถานะ");
}

export default function MyOrdersPage() {
  const { me } = useSession();
  const [orders, setOrders] = useState<Row[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<"active" | "past" | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    if (me && !me.user) navigate("/login?next=/orders", true);
    if (me?.user)
      api<{ orders: Row[] }>("/orders")
        .then((r) => setOrders(r.orders))
        .catch((e) => setError(e.message));
  }, [me]);

  const active = orders?.filter(isActive) ?? [];
  const past = orders?.filter((o) => !isActive(o)) ?? [];
  const shown = tab ?? (active.length ? "active" : "past");
  const list = shown === "active" ? active : past;
  const nowSec = Date.now() / 1000;

  async function again(id: string) {
    setBusy(id);
    setError(null);
    try {
      reorder(await api(`/orders/${id}`));
    } catch (e: any) {
      setError(e.message);
      setBusy(null);
    }
  }

  return (
    <div className="phone">
      <PageHead title={t("ออเดอร์ของฉัน")} />
      {!!orders?.length && (
        <div role="tablist" aria-label={t("ประเภทออเดอร์")} className="chip-tabs">
          <button role="tab" aria-selected={shown === "active"} className={`chip${shown === "active" ? " on" : ""}`} onClick={() => setTab("active")}>
            {active.length ? t("กำลังดำเนินการ {0}", { 0: active.length }) : t("กำลังดำเนินการ")}
          </button>
          <button role="tab" aria-selected={shown === "past"} className={`chip${shown === "past" ? " on" : ""}`} onClick={() => setTab("past")}>
            {t("ที่ผ่านมา")}
          </button>
        </div>
      )}
      <div className="phone-body" style={{ paddingTop: 4, gap: 10 }}>
        <ErrorBox message={error} />
        {!orders && !error && <SkeletonList label={t("กำลังโหลด…")} />}
        {orders?.length === 0 && (
          <EmptyState icon={BAG_ICON} title={t("ยังไม่มีออเดอร์")} sub={t("หิวแล้วเลือกร้านแถวมอได้เลย")}>
            <Link href="/" className="btn primary sm">
              {t("เลือกร้าน")}
            </Link>
          </EmptyState>
        )}
        {!!orders?.length && list.length === 0 && (
          <span className="muted small" style={{ textAlign: "center", padding: "24px 0" }}>
            {shown === "active" ? t("ไม่มีออเดอร์ที่กำลังดำเนินการ") : t("ยังไม่มีออเดอร์ที่ผ่านมา")}
          </span>
        )}
        {list.map((o, i) => {
          const p = pill(o);
          const head = (
            <div className="row between" style={{ gap: 8 }}>
              <strong style={{ fontSize: 15 }}>{o.shop_name}</strong>
              <span className={`pill ${p.tone}`}>{p.text}</span>
            </div>
          );
          if (shown === "active")
            return (
              <Link key={o.id} href={`/o/${o.id}`} className="line-card order-card an-up" style={{ gap: 6, ...stagger(i) }}>
                {head}
                <span className="small muted">
                  #{o.code} · {METHOD_TH[o.method]}
                  {o.method === "pickup" && o.status === "ready" && o.pickup_code
                    ? ` · ${t("รหัส {0}", { 0: o.pickup_code })}`
                    : o.item_count
                      ? ` · ${t("{0} รายการ", { 0: o.item_count })}`
                      : ""}
                </span>
                <div className="row between">
                  <span style={{ fontSize: 14, fontWeight: 600 }}>{baht(o.total)}</span>
                  <span className="price" style={{ fontSize: 14, fontWeight: 600 }}>
                    {action(o)}
                  </span>
                </div>
              </Link>
            );
          const date = new Date(o.created_at * 1000).toLocaleDateString(locale(), { day: "numeric", month: "short" });
          const detail = o.status === "completed" ? o.item_summary : o.reject_reason || STATUS_TH[o.status];
          const canReview = o.status === "completed" && nowSec - o.created_at < REVIEW_SEC;
          return (
            <div key={o.id} className="line-card order-card an-up" style={{ gap: 6, ...stagger(i) }}>
              <Link href={`/o/${o.id}`} className="stack" style={{ gap: 6, color: "inherit" }}>
                {head}
                <span className="small muted">
                  #{o.code} · {date}
                  {detail ? ` · ${detail}` : ""}
                </span>
              </Link>
              <div className="row" style={{ gap: 8 }}>
                <button className="btn spacer" disabled={busy === o.id} onClick={() => again(o.id)}>
                  {t("สั่งอีกครั้ง")}
                </button>
                {canReview && (
                  <Link href={`/o/${o.id}`} className="btn spacer">
                    {t("ให้คะแนน")}
                  </Link>
                )}
              </div>
            </div>
          );
        })}
      </div>
      <TabBar active="orders" />
    </div>
  );
}

const BAG_ICON = (
  <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
    <path d="M5 8h14l-1 12H6L5 8zM9 8V6a3 3 0 0 1 6 0v2" />
  </svg>
);
