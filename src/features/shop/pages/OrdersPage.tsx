import { useCallback, useEffect, useRef, useState } from "react";
import { api, baht, METHOD_TH, STATUS_TH } from "@/lib/api.ts";
import { ErrorBox, Loading } from "@/components/ui.tsx";
import { Link } from "@/app/router.tsx";
import type { MyShop, ShopRole } from "@/features/shop/ShopApp.tsx";
import type { Courier } from "@/features/shop/components/OrderCard.tsx";
import { PushCard } from "@/components/PushCard.tsx";
import { chime, soundReady, unlockSound } from "@/lib/push.ts";
import { usePolling } from "@/lib/polling.ts";
import { useNarrow } from "@/lib/use-narrow.ts";
import { SoldOutQuick } from "@/features/shop/components/SoldOutQuick.tsx";
import { OrderCard, orderClockStart, useNow, type ShopOrder } from "@/features/shop/components/OrderCard.tsx";
import { t } from "@/lib/i18n.ts";
import { WalkinPanel, type Walkin } from "@/features/shop/components/WalkinPanel.tsx";

/** พนักงานได้ยอดเงิน/ค่าแพลตฟอร์มเป็น null */
type Stats = {
  today: number;
  sales_today: number | null;
  month_completed: number | null;
  refunds_pending: number;
  platform: { tier: number; fee: number; next_at: number | null; next_fee: number | null } | null;
};

const ACTIVE_LATER = ["ready", "delivering", "delivered", "served"];
type ColKey = "new" | "cooking" | "ready" | "done";

/** หน้าออเดอร์ = แดชบอร์ด: ตัวเลขสรุป + คอลัมน์ตามขั้นตอน (มือถือเป็นแท็บ) */
export default function OrdersPage({ shop, onShopChange, role = "owner" }: { shop: MyShop; onShopChange: (s: MyShop) => void; role?: ShopRole }) {
  const isOwner = role === "owner" || role === "help";
  const [couriers, setCouriers] = useState<Courier[]>([]);
  const [orders, setOrders] = useState<ShopOrder[] | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const [walkins, setWalkins] = useState<Walkin[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [slipFor, setSlipFor] = useState<string | null>(null);
  const seen = useRef<Set<string> | null>(null);
  const unreadSeen = useRef<number | null>(null);
  const [chatFor, setChatFor] = useState<string | null>(() => new URLSearchParams(location.search).get("chat"));
  const [soundOn, setSoundOn] = useState(soundReady());
  const [tab, setTab] = useState<ColKey>("new");
  const narrow = useNarrow();
  const nowS = useNow();

  const load = useCallback(async () => {
    try {
      const r = await api<{ orders: ShopOrder[]; stats: Stats; walkins?: Walkin[] }>("/shop/orders");
      const ids = new Set(r.orders.filter((o) => o.status === "slip_review").map((o) => o.id));
      const unread = r.orders.reduce((s, o) => s + o.chat_unread, 0);
      // ออเดอร์ใหม่รอตรวจสลิป = ดัง 3 รอบ · ข้อความแชทใหม่ = ดัง 1 รอบ
      if (seen.current && [...ids].some((id) => !seen.current!.has(id))) chime(3);
      else if (unreadSeen.current !== null && unread > unreadSeen.current) chime(1);
      seen.current = ids;
      unreadSeen.current = unread;
      setOrders(r.orders);
      setStats(r.stats);
      setWalkins(r.walkins ?? []);
      setError(null);
    } catch (e: any) {
      setError(e.message);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);
  // พนักงานส่งของร้าน (ไว้มอบออเดอร์ส่ง) — ไม่มีพนักงานส่งก็ไม่แสดงตัวเลือก
  useEffect(() => {
    if (role === "help") return;
    api<{ couriers: Courier[] }>("/shop/staff/couriers")
      .then((r) => setCouriers(r.couriers))
      .catch(() => setCouriers([]));
  }, [role, orders?.length]);
  // ร้านต้องเห็นออเดอร์ใหม่เร็ว: เช็กทุก 5 วินาที (หยุดเมื่อซ่อนแท็บ — Push แจ้งแทน)
  usePolling(load, 5000);

  // เปิดแชทแล้ว = อ่านแล้ว ลบตัวเลขค้างในการ์ดทันที
  const markSeen = (id: string) => () => setOrders((list) => list?.map((o) => (o.id === id && o.chat_unread ? { ...o, chat_unread: 0 } : o)) ?? list);

  async function act(id: string, action: string, body?: object) {
    try {
      await api(`/shop/orders/${id}/${action}`, { method: "POST", json: body ?? {} });
      setSlipFor(null);
      load();
    } catch (e: any) {
      setError(e.message);
    }
  }

  async function toggleOpen() {
    try {
      const r = await api<{ shop: MyShop }>("/shop", { method: "PATCH", json: { is_open: !shop.is_open } });
      onShopChange(r.shop);
    } catch (e: any) {
      setError(e.message);
    }
  }

  const list = orders ?? [];
  const cols: { key: ColKey; title: string; list: ShopOrder[] }[] = [
    { key: "new", title: t("ใหม่ · รอตรวจสลิป"), list: list.filter((o) => o.status === "slip_review") },
    { key: "cooking", title: t("กำลังทำ"), list: list.filter((o) => o.status === "preparing") },
    { key: "ready", title: t("พร้อม / กำลังส่ง"), list: list.filter((o) => ACTIVE_LATER.includes(o.status)) },
  ];
  const done = list.filter((o) => ["completed", "rejected"].includes(o.status)).reverse();
  const walkinWaiting = walkins.filter((w) => w.status === "waiting").length;
  const waiting = cols[0].list.length + cols[1].list.length + walkinWaiting;
  const oldest = cols[1].list.reduce<ShopOrder | null>((a, o) => (!a || orderClockStart(o) < orderClockStart(a) ? o : a), null);
  const oldestMin = oldest ? Math.max(0, Math.floor((nowS - orderClockStart(oldest)) / 60)) : null;

  const card = (o: ShopOrder) => (
    <OrderCard
      key={o.id}
      o={o}
      nowS={nowS}
      prepMinutes={shop.prep_minutes}
      chatOpen={chatFor === o.id}
      slipOpen={slipFor === o.id}
      onChat={() => setChatFor(chatFor === o.id ? null : o.id)}
      onSlip={() => setSlipFor(o.id)}
      onSeen={markSeen(o.id)}
      act={act}
      couriers={couriers}
    />
  );

  const doneList = (
    <div className="stack" style={{ gap: 6 }}>
      {done.length === 0 && <div className="small muted">{t("ยังไม่มี")}</div>}
      {done.map((o) => (
        <div key={o.id} className="row between small" style={{ gap: 8, borderBottom: "1px solid var(--line-soft)", paddingBottom: 6 }}>
          <span>
            #{o.code} · {METHOD_TH[o.method]} · {baht(o.total)}
          </span>
          <span className="row" style={{ gap: 6 }}>
            <span className={`badge ${o.status === "completed" ? "ok" : "bad"}`}>{STATUS_TH[o.status]}</span>
            {isOwner && o.paid_at && o.status === "completed" && (
              <button
                className="btn sm"
                onClick={() => {
                  const note = prompt(t("แจ้งแอดมินว่าไม่ได้รับเงินออเดอร์นี้? ใส่รายละเอียด (ถ้ามี)"), "");
                  if (note !== null) act(o.id, "not-paid", { note });
                }}
              >
                {t("ไม่ได้รับเงิน")}
              </button>
            )}
          </span>
        </div>
      ))}
    </div>
  );

  return (
    <>
      <div className="row between wrap">
        <h1 style={{ fontSize: 26 }}>{t("ออเดอร์วันนี้")}</h1>
        <div className="row wrap">
          <span className={`badge ${shop.is_open ? "ok" : "bad"}`}>{shop.is_open ? t("เปิดรับออเดอร์") : t("ปิดร้านอยู่")}</span>
          {shop.hours?.auto && !narrow && <span className="small muted">{t("เปิด-ปิดตามเวลาอัตโนมัติ")}</span>}
          <button className="btn sm" onClick={toggleOpen} hidden={!isOwner}>
            {shop.is_open
              ? shop.hours?.auto
                ? t("ปิดชั่วคราวถึงหมดรอบนี้")
                : t("ปิดร้านชั่วคราว")
              : shop.hours?.auto && shop.closed_until > Date.now() / 1000
                ? t("กลับมาเปิดรับ")
                : t("เปิดร้าน")}
          </button>
        </div>
      </div>
      <ErrorBox message={error} />
      {!soundOn && (
        <button
          className="notice row"
          style={{ border: 0, cursor: "pointer", textAlign: "left", width: "100%" }}
          onClick={() => {
            unlockSound();
            chime(1);
            setSoundOn(true);
          }}
        >
          {t("🔔 แตะที่นี่เพื่อเปิดเสียงแจ้งออเดอร์ใหม่ (เบราว์เซอร์ต้องให้แตะก่อน 1 ครั้ง)")}
        </button>
      )}
      <PushCard purpose={t("แจ้งออเดอร์ใหม่และข้อความจากลูกค้า แม้ปิดหน้าจออยู่")} compact />
      <div className="stat-row dash-stats">
        <div className="stat">
          {isOwner ? (
            <>
              <div className="small muted">{t("ยอดขายวันนี้")}</div>
              <div className="v">{baht(stats?.sales_today ?? 0)}</div>
              <div className="small muted">{t("{n} ออเดอร์", { n: stats?.today ?? 0 })}</div>
            </>
          ) : (
            <>
              <div className="small muted">{t("ออเดอร์วันนี้")}</div>
              <div className="v price">{stats?.today ?? 0}</div>
            </>
          )}
        </div>
        <div className="stat">
          <div className="small muted">{t("กำลังรอ")}</div>
          <div className="v price">{waiting}</div>
          <div className="small muted">
            {t("ใหม่ {0} · ในครัว {1}", { 0: cols[0].list.length, 1: cols[1].list.length })}
            {walkinWaiting ? t(" · หน้าร้าน {0}", { 0: walkinWaiting }) : ""}
          </div>
        </div>
        <div className="stat">
          <div className="small muted">{t("รอนานสุด")}</div>
          <div className="v" style={{ color: oldestMin != null && oldestMin > shop.prep_minutes ? "var(--bad)" : undefined }}>
            {oldestMin == null ? "–" : t("{n} นาที", { n: oldestMin })}
          </div>
          <div className="small muted">{oldest ? `#${oldest.code} · ${t("เป้า {0} นาที", { 0: shop.prep_minutes })}` : t("ไม่มีออเดอร์ในครัว")}</div>
        </div>
        {!narrow && isOwner && stats?.platform && (
          <div className="stat">
            <div className="small muted">{t("ค่าแพลตฟอร์มเดือนนี้")}</div>
            <div style={{ fontSize: 18, fontWeight: 600, paddingTop: 4 }}>{t("ขั้น {0} · {1}฿", { 0: stats.platform.tier, 1: stats.platform.fee })}</div>
            <div className="small muted">
              {t("สำเร็จ {n} ออเดอร์", { n: stats?.month_completed ?? 0 })}
              {stats.platform.next_at ? t(" · อีก {0} ขึ้นขั้นถัดไป", { 0: stats.platform.next_at - (stats.month_completed ?? 0) }) : ""}
            </div>
          </div>
        )}
        {!!stats?.refunds_pending && (
          <Link href="/shop/refunds" className="stat" style={{ borderColor: "var(--brand)", color: "var(--ink)" }}>
            <div className="small muted">{t("ต้องโอนเงินคืน")}</div>
            <div className="v price">{stats.refunds_pending}</div>
          </Link>
        )}
      </div>
      <WalkinPanel walkins={walkins} onChange={load} />
      {isOwner && <SoldOutQuick />}
      {!orders && <Loading />}
      {narrow ? (
        <>
          <div className="seg-tabs" role="tablist" aria-label={t("สถานะออเดอร์")}>
            {[...cols, { key: "done" as const, title: t("เสร็จ"), list: done }].map((c) => (
              <button key={c.key} role="tab" aria-selected={tab === c.key} className={tab === c.key ? "on" : ""} onClick={() => setTab(c.key)}>
                {c.key === "new" ? t("ใหม่") : c.key === "ready" ? t("พร้อม/ส่ง") : c.title}
                {c.key !== "done" && ` ${c.list.length}`}
              </button>
            ))}
          </div>
          {tab === "done" ? (
            doneList
          ) : (
            <div className="stack">
              {cols.find((c) => c.key === tab)!.list.length === 0 && <div className="empty">{t("ไม่มีออเดอร์ในขั้นนี้")}</div>}
              {cols.find((c) => c.key === tab)!.list.map(card)}
            </div>
          )}
        </>
      ) : (
        <div className="board board-4">
          {cols.map((col) => (
            <section key={col.key} className="stack">
              <h2>
                {col.title} · {col.list.length}
              </h2>
              {col.list.length === 0 && <div className="small muted">{t("ไม่มี")}</div>}
              {col.list.map(card)}
            </section>
          ))}
          <section className="stack">
            <h2>
              {t("ปิดแล้ว (6 ชม. ล่าสุด)")} · {done.length}
            </h2>
            {doneList}
            {isOwner && (
              <Link href="/shop/report" className="small">
                {t("ดูทั้งหมดในรายงาน")}
              </Link>
            )}
          </section>
        </div>
      )}
    </>
  );
}
