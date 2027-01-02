/** หน้าแรกบนจอกว้าง (แบบ C2-HomeB): ร้านทางซ้าย · ออเดอร์ที่กำลังทำ จับฉลาก และสั่งอีกครั้งทางขวา */
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Link } from "@/app/router.tsx";
import { useSession } from "@/app/session.tsx";
import { api, baht } from "@/lib/api.ts";
import { t } from "@/lib/i18n.ts";
import { usePolling } from "@/lib/polling.ts";
import { aheadText, queueLabel } from "@/lib/queue-text.ts";
import { Fold } from "@/lib/transitions.tsx";
import { useRoomy } from "@/lib/use-wide.ts";
import { OrderAgain, type Again } from "@/features/customer/components/OrderAgain.tsx";
import { CUISINE_ICONS, FILTERS, HOME_CUISINES, SpinEntry, type Filter } from "@/features/customer/pages/HomePage.tsx";
import type { OrderData } from "@/features/customer/pages/OrderPage.tsx";
import { Pinto, WideIcon, shopLabel } from "./kit.tsx";

type Props = {
  openCount: number | null;
  demo: boolean;
  filter: Filter;
  onFilter: (f: Filter) => void;
  sorting: boolean;
  sorts: [label: string, on: boolean, toggle: () => void][];
  cuisine: string | null;
  onCuisine: (c: string | null) => void;
  searching: boolean;
  note: string | null;
  located: boolean;
  onLocate: () => void;
  banner: ReactNode;
  pin: ReactNode;
  groups: ReactNode;
  again: Again[];
  hits: ReactNode;
  state: ReactNode;
  cards: ReactNode;
};

export default function WideHome(p: Props) {
  const { me } = useSession();
  const roomy = useRoomy();
  const [more, setMore] = useState(false);
  const user = me?.user;
  const extras = (
    <div className="w-extras">
      {user && <LiveOrder />}
      <SpinEntry />
    </div>
  );
  return (
    <div className="w-home">
      <main className="w-home-main">
        {p.demo && (
          <div className="notice demo-notice">
            {t("คุณใช้บัญชีทดลอง สั่งได้เฉพาะร้านทดลอง ออเดอร์ไม่ใช่ของจริง")} <Link href="/account">{t("ออกจากโหมดทดลอง")}</Link>
          </div>
        )}
        {p.pin}
        <div className="w-home-head">
          <h1>
            {t("ร้านแถวนี้")} {p.openCount != null && (p.openCount ? t("เปิดอยู่ {n} ร้าน", { n: p.openCount }) : t("ตอนนี้ร้านปิดหมด"))}
          </h1>
          <div className="chips" role="group" aria-label={t("กรองวิธีรับอาหาร")}>
            {FILTERS.map(([k, label]) => (
              <button key={k} className={`chip${p.filter === k ? " on" : ""}`} aria-pressed={p.filter === k} onClick={() => p.onFilter(k)}>
                {t(label)}
              </button>
            ))}
          </div>
          <button
            type="button"
            className={`w-round s44${more ? " on" : ""}`}
            aria-expanded={more}
            aria-label={p.sorting ? t("ตัวกรองและการเรียง (เลือกไว้แล้ว)") : t("ตัวกรองและการเรียง")}
            onClick={() => setMore(!more)}
          >
            <WideIcon name="filter" />
            {p.sorting && <span className="dot" aria-hidden="true" />}
          </button>
        </div>
        <Fold open={more}>
          <div className="chips w-sorts" role="group" aria-label={t("กรองและเรียงร้าน")}>
            {p.sorts.map(([label, on, toggle]) => (
              <button key={label} className={`chip${on ? " on" : ""}`} aria-pressed={on} onClick={toggle}>
                {label}
              </button>
            ))}
          </div>
        </Fold>
        {p.note && <span className="small muted">{p.note}</span>}
        {p.searching ? (
          p.hits
        ) : (
          <>
            {!roomy && extras}
            <div className="w-home-top">
              <section aria-labelledby="w-cuisine-h">
                <h2 id="w-cuisine-h">{t("หมวดหมู่")}</h2>
                <div className="cat-row cat-icons" role="group" aria-label={t("หมวดอาหาร")}>
                  {HOME_CUISINES.map((c) => (
                    <button key={c} aria-pressed={p.cuisine === c} onClick={() => p.onCuisine(p.cuisine === c ? null : c)}>
                      <span className="cat-ic" aria-hidden="true">
                        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                          <path d={CUISINE_ICONS[c] ?? CUISINE_ICONS["ตามสั่ง"]} />
                        </svg>
                      </span>
                      <span className="cat-label">{t(c)}</span>
                    </button>
                  ))}
                </div>
              </section>
              {p.banner}
            </div>
            {!roomy && user && <OrderAgain list={p.again} />}
            {p.groups}
          </>
        )}
        {!p.searching && (
          <div className="section-head">
            <h2>{t("ร้านทั้งหมด")}</h2>
            {p.located ? (
              <span className="small muted">{t("เรียงตามระยะ")}</span>
            ) : (
              <button type="button" className="w-link" onClick={p.onLocate}>
                {t("แสดงระยะทาง")}
              </button>
            )}
          </div>
        )}
        {p.state}
        <div className="w-shops">{p.cards}</div>
      </main>
      {roomy && (
        <aside className="w-home-side">
          {extras}
          {user && <OrderAgain list={p.again} />}
        </aside>
      )}
    </div>
  );
}

type LiveRow = { id: string; status: string };
/** ใบที่ใกล้ได้ของที่สุดขึ้นก่อน */
const RANK = ["ready", "delivering", "delivered", "served", "pending_payment", "preparing", "slip_review", "awaiting_slip"];

/** แถบออเดอร์ที่กำลังทำ แตะแล้วไปหน้าออเดอร์ */
function LiveOrder() {
  const [d, setD] = useState<OrderData | null>(null);
  const load = useCallback(async () => {
    try {
      const { orders } = await api<{ orders: LiveRow[] }>("/orders");
      const row = RANK.map((s) => orders.find((o) => o.status === s)).find(Boolean);
      setD(row ? await api<OrderData>(`/orders/${row.id}`) : null);
    } catch {}
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  usePolling(load, 15_000);
  if (!d) return null;
  const o = d.order;
  const paying = o.status === "pending_payment" || o.status === "awaiting_slip";
  const what: Record<string, string> = {
    pending_payment: t("รอจ่ายเงิน"),
    awaiting_slip: t("รอแนบสลิป"),
    slip_review: t("รอร้านรับ"),
    preparing: t("กำลังทำ"),
    delivering: t("กำลังไปส่ง"),
    delivered: t("ส่งถึงแล้ว"),
    served: t("เสิร์ฟแล้ว"),
    ready: t("อาหารพร้อมแล้ว"),
  };
  const wait = o.status === "preparing" && d.queue ? ` ${aheadText(d.queue)}` : "";
  const sub = paying
    ? `#${o.code} ${baht(o.total)}`
    : o.status === "ready" && o.pickup_code
      ? t("รหัสรับ {0}", { 0: o.pickup_code })
      : (d.queue ? t("คิว {0}", { 0: queueLabel(d.queue.no) }) : `#${o.code}`) + wait;
  return (
    <Link href={`/o/${o.id}`} className="w-live an-up">
      <Pinto level={["ready", "delivering", "delivered", "served"].includes(o.status) ? 3 : o.status === "preparing" ? 2 : 1} color="#fff" mark="#fb923c" />
      <span className="txt">
        <strong>
          {shopLabel(d.shop.name)} {what[o.status]}
        </strong>
        <span>{sub}</span>
      </span>
      <b>{paying ? t("จ่ายเงิน") : t("ดู")}</b>
    </Link>
  );
}
