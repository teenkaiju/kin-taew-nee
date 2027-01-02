import { isMuted } from "@/features/shop/muted.ts";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, baht, METHOD_TH, STATUS_TH, timeTH } from "@/lib/api.ts";
import { apiOnce } from "@/lib/prefetch.ts";
import { BOARD_MS, fetchRecent, last } from "@/lib/recent.ts";
import { ErrorBox, Loading } from "@/components/ui.tsx";
import { Link, navigate } from "@/app/router.tsx";
import type { MyShop, ShopRole } from "@/features/shop/ShopApp.tsx";
import type { Courier } from "@/features/shop/components/OrderCard.tsx";
import { PushCard } from "@/components/PushCard.tsx";
import { playSound } from "@/lib/sound.ts";
import { dueReminders } from "@shared/order-sounds.ts";
import { useShopPolling } from "@/features/shop/live.ts";
import { useWide } from "@/lib/use-wide.ts";
import { OrderCard, orderClockStart, STALE_SLIP_SEC, useNow, type ShopOrder } from "@/features/shop/components/OrderCard.tsx";
import { shopAsk } from "@/features/shop/components/ShopAsk.tsx";
import { Glyph } from "@/features/shop/icons.tsx";
import { SetupCard } from "@/features/shop/components/SetupCard.tsx";
import { ShopNotices } from "@/features/shop/components/BusyBar.tsx";
import { PintoEmpty, Sheet } from "@/features/shop/components/Sheet.tsx";
import type { Today } from "@/features/shop/ShopLayout.tsx";
import { t } from "@/lib/i18n.ts";
import { BOARD_EVENT, WalkinCard, type Walkin } from "@/features/shop/components/WalkinPanel.tsx";
import { hold, stepBody } from "@/features/shop/undo.ts";
import { BumpCount, reducedMotion, toast } from "@/lib/motion.tsx";

/** พนักงานได้ยอดเงิน/ค่าแพลตฟอร์มเป็น null */
type Stats = {
  today: number;
  sales_today: number | null;
  month_completed: number | null;
  refunds_pending: number;
  platform: { tier: number; fee: number; next_at: number | null; next_fee: number | null } | null;
};

const ACTIVE_LATER = ["ready", "delivering", "delivered", "served"];
const ACTIVE_NOW = ["slip_review", "preparing", ...ACTIVE_LATER];
type ColKey = "new" | "cooking" | "ready" | "done";

const NO_WALKINS: Walkin[] = [];
type Board = { orders: ShopOrder[]; chats?: ShopOrder[]; asks?: { unread: number }[]; stats: Stats; walkins?: Walkin[] };
/** ไม่มีอะไรเปลี่ยน = คืนก้อนเดิม ไม่ต้องวาดบอร์ดใหม่ทุกรอบเช็ก */
const keepEmpty = (next: Set<string>) => (prev: Set<string>) => (next.size || prev.size ? next : prev);

/** หน้าออเดอร์แบบเดียวกับแอป: มือถือ = ช่องเลือก ใหม่/กำลังทำ/พร้อม/เสร็จ · 700 ขึ้นไป = บอร์ดสามช่อง เลื่อนแยกกัน */
export default function OrdersPage({
  shop,
  onShopChange,
  role = "owner",
  onToday,
}: {
  shop: MyShop;
  onShopChange: (s: MyShop) => void;
  role?: ShopRole;
  /** ยอดวันนี้ขึ้นที่หัวแอป */
  onToday?: (t: Today) => void;
}) {
  const isOwner = role === "owner" || role === "help";
  const [kept] = useState(() => last<Board>("/shop/orders", BOARD_MS));
  const [couriers, setCouriers] = useState<Courier[]>([]);
  const [orders, setOrders] = useState<ShopOrder[] | null>(kept?.orders ?? null);
  const [stats, setStats] = useState<Stats | null>(kept?.stats ?? null);
  const [walkins, setWalkins] = useState<Walkin[]>(kept?.walkins ?? NO_WALKINS);
  const [error, setError] = useState<string | null>(null);
  const [slipFor, setSlipFor] = useState<string | null>(null);
  const seen = useRef<Set<string> | null>(null);
  const unreadSeen = useRef<number | null>(null);
  const reminded = useRef(new Map<string, number>());
  // ออเดอร์ที่ปิดแล้วทั้งวัน (GET /shop/orders/done) · null = ยังไม่ได้โหลด ใช้ 6 ชม. ล่าสุดจากหน้าออเดอร์ไปก่อน
  const [doneToday, setDoneToday] = useState<ShopOrder[] | null>(() => last<{ orders: ShopOrder[] }>("/shop/orders/done")?.orders ?? null);
  // อนิเมชันบอร์ด: ออเดอร์ใหม่ไฮไลต์ส้ม · การ์ดที่ย้ายคอลัมน์เลื่อนเข้าพร้อมไฮไลต์ · การ์ดที่กดแล้วเลื่อนออก
  const lastStatus = useRef<Map<string, string> | null>(null);
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  const [moved, setMoved] = useState<Set<string>>(new Set());
  const [leaving, setLeaving] = useState<Record<string, string>>({});
  const [tab, setTab] = useState<ColKey>("new");
  const narrow = !useWide();
  const [showDone, setShowDone] = useState(false);
  const [doneRound, setDoneRound] = useState(0);
  const acting = useRef(new Set<string>());
  const [busyIds, setBusyIds] = useState<Set<string>>(new Set());
  const nowS = useNow();

  // คำตอบที่มาช้ากว่ารอบใหม่ = ทิ้ง (ไม่ให้การ์ดที่เพิ่งกดเด้งกลับที่เดิม)
  const asked = useRef(0);
  const shown = useRef(0);
  const fetchBoard = useCallback(async () => {
    const n = ++asked.current;
    return { n, r: await fetchRecent<Board>("/shop/orders", apiOnce) };
  }, []);
  const load = useCallback(
    async (early?: ReturnType<typeof fetchBoard>) => {
      try {
        const { n, r } = await (early ?? fetchBoard());
        if (n < shown.current) return;
        shown.current = n;
        const ids = new Set(r.orders.filter((o) => o.status === "slip_review").map((o) => o.id));
        // ข้อความใหม่ในเมนูแชทดังด้วย ทั้งของออเดอร์บนหน้านี้และแชทที่ยังไม่จ่าย
        const unread = [...r.orders, ...(r.chats ?? [])].reduce((s, o) => s + o.chat_unread, 0) + (r.asks ?? []).reduce((s, a) => s + a.unread, 0);
        // ออเดอร์รอตรวจสลิปนาน: เตือนที่ 5 นาที แล้วทุก 10 นาที
        const now = Math.floor(Date.now() / 1000);
        const late = dueReminders(
          r.orders.filter((o) => ids.has(o.id)).map((o) => ({ id: o.id, since: orderClockStart(o) })),
          reminded.current,
          now
        );
        reminded.current = new Map([...reminded.current].filter(([id]) => ids.has(id)));
        late.forEach((id) => reminded.current.set(id, now));
        // ออเดอร์ใหม่รอตรวจสลิป = ดัง 3 รอบ · รอนาน = เสียงเร่ง · ข้อความแชทใหม่ = ดังครั้งเดียว
        const newOnes = seen.current ? r.orders.filter((o) => ids.has(o.id) && !seen.current!.has(o.id)) : [];
        if (newOnes.length) {
          playSound("shop-new-order");
          toast(newOnes.length === 1 ? t("ออเดอร์ใหม่ #{0} · รอตรวจสลิป", { 0: newOnes[0].code }) : t("ออเดอร์ใหม่ {n} รายการ · รอตรวจสลิป", { n: newOnes.length }), {
            top: true,
          });
        } else if (late.length) playSound("shop-waiting");
        else if (unreadSeen.current !== null && unread > unreadSeen.current && !isMuted("chat")) playSound("shop-chat");
        const before = lastStatus.current;
        setFresh(keepEmpty(new Set(newOnes.map((o) => o.id))));
        setMoved(keepEmpty(new Set(before ? r.orders.filter((o) => before.has(o.id) && before.get(o.id) !== o.status).map((o) => o.id) : [])));
        lastStatus.current = new Map(r.orders.map((o) => [o.id, o.status]));
        seen.current = ids;
        unreadSeen.current = unread;
        setOrders(r.orders);
        setStats(r.stats);
        setWalkins(r.walkins ?? NO_WALKINS);
        setError(null);
      } catch (e: any) {
        setError(e.message);
      }
    },
    [fetchBoard]
  );

  useEffect(() => {
    // เปิดจากแจ้งเตือนแชท (?chat=) → ห้องแชทในเมนูแชท เหมือนในแอป (ออเดอร์อาจไม่อยู่หน้านี้ เช่นลูกค้ายังไม่จ่าย)
    const chat = new URLSearchParams(location.search).get("chat");
    if (chat) navigate(`/shop/chat?chat=${encodeURIComponent(chat)}`, true);
  }, []);
  useEffect(() => {
    load();
  }, [load]);
  // พนักงานส่งของร้าน (ไว้มอบออเดอร์ส่ง) — ไม่มีพนักงานส่งก็ไม่แสดงตัวเลือก
  // เห็นออเดอร์แล้ว แจ้งเตือนหมวดออเดอร์ถือว่าอ่าน
  useEffect(() => {
    if (role !== "help") api("/notifications/read", { method: "POST", json: { category: "order" } }).catch(() => {});
  }, [role]);
  const loadCouriers = useCallback(async () => {
    if (role === "help") return;
    await api<{ couriers: Courier[] }>("/shop/staff/couriers").then(
      (r) => setCouriers(r.couriers),
      () => {}
    );
  }, [role]);
  // รอบอร์ดมาก่อนแล้วถามรอบเดียว · จำนวนออเดอร์เปลี่ยน = งานค้างของคนส่งอาจเปลี่ยน
  const orderCount = orders?.length;
  useEffect(() => {
    if (orderCount !== undefined) loadCouriers();
  }, [loadCouriers, orderCount]);
  useShopPolling(loadCouriers, 30000, couriers.length > 0);
  // ร้านต้องเห็นออเดอร์ใหม่เร็ว: เช็กทุก 5 วินาที (หยุดเมื่อซ่อนแท็บ — Push แจ้งแทน)
  useShopPolling(() => load(), 5000);

  async function act(id: string, action: string, body?: object) {
    if (acting.current.has(id)) return; // กันกดซ้ำระหว่างรอ
    acting.current.add(id);
    setBusyIds(new Set(acting.current));
    try {
      const at = orders?.find((x) => x.id === id);
      // รับออเดอร์และเลื่อนสถานะ: ย้อนกลับได้ 10 วินาทีก่อนลูกค้ารู้
      const step = at && (action === "confirm-payment" || action === "advance");
      const r = await api(`/shop/orders/${id}/${action}`, { method: "POST", json: step ? stepBody(at.status) : (body ?? {}) });
      if (step) hold(at, r);
      if (action === "confirm-payment" || action === "advance") playSound("shop-done");
      setSlipFor(null);
      // โหลดบอร์ดใหม่ไปพร้อมอนิเมชัน ไม่ต้องรอต่อกัน
      const next = fetchBoard();
      next.catch(() => {});
      // การ์ดเลื่อนออกทางขวา 200ms · ออเดอร์ที่จบแล้วหรือถูกปฏิเสธ จางออก
      const o = orders?.find((x) => x.id === id);
      const ending =
        action === "reject" || (action === "advance" && !!o && (["delivered", "served"].includes(o.status) || (o.status === "ready" && o.method === "pickup")));
      if (action !== "assign") {
        setLeaving((m) => ({ ...m, [id]: ending ? "an-out" : "an-out-right" }));
        await new Promise((r) => setTimeout(r, reducedMotion() ? 120 : 200));
      }
      await load(next);
      setLeaving((m) => Object.fromEntries(Object.entries(m).filter(([k]) => k !== id)));
    } catch (e: any) {
      playSound("error");
      setError(e.message);
    } finally {
      acting.current.delete(id);
      setBusyIds(new Set(acting.current));
    }
  }

  useEffect(() => {
    if (stats) onToday?.({ n: stats.today, sales: stats.sales_today });
  }, [stats, onToday]);
  // ออกคิว/เปลี่ยนคิวหน้าร้าน
  useEffect(() => {
    const again = () => void load();
    window.addEventListener(BOARD_EVENT, again);
    return () => window.removeEventListener(BOARD_EVENT, again);
  }, [load]);

  const all = orders ?? [];
  const recentDone = all.filter((o) => ["completed", "rejected"].includes(o.status));
  // โหลดทั้งวันเฉพาะตอนเห็นรายการนี้ และโหลดใหม่เมื่อมีออเดอร์ปิดเพิ่ม (ไม่ดึงซ้ำทุก 5 วินาที)
  const showsDone = narrow ? tab === "done" : true;
  const ready = orders !== null; // รอบอร์ดก่อน ไม่อย่างนั้นโหลดซ้ำสองรอบตอนเปิดหน้า
  const newestDone = recentDone.reduce((m, o) => Math.max(m, o.updated_at), 0);
  const day = Math.floor((nowS + 7 * 3600) / 86400); // ข้ามเที่ยงคืนไทย = เริ่มวันใหม่
  useEffect(() => {
    if (!ready || !showsDone || role === "help") return;
    let live = true;
    fetchRecent<{ orders: ShopOrder[] }>("/shop/orders/done")
      .then((r) => live && setDoneToday(r.orders))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [ready, showsDone, newestDone, day, role, doneRound]);
  const done = [...new Map([...(doneToday ?? []), ...recentDone].map((o) => [o.id, o])).values()].sort((a, b) => b.updated_at - a.updated_at);
  type Item = { at: number; order?: ShopOrder; walkin?: Walkin };
  /** ออเดอร์ออนไลน์กับคิวหน้าร้านอยู่ช่องเดียวกัน รอนานสุดก่อน */
  const lane = (keep: (o: ShopOrder) => boolean, walkin?: Walkin["status"]): Item[] =>
    [
      ...all.filter(keep).map((order) => ({ at: orderClockStart(order), order })),
      ...walkins.filter((w) => w.status === walkin).map((w) => ({ at: w.status === "ready" ? w.updated_at : w.created_at, walkin: w })),
    ].sort((a, b) => a.at - b.at);
  const cols: { key: ColKey; title: string; empty: string; list: Item[] }[] = [
    { key: "new", title: t("ใหม่"), empty: t("ออเดอร์ใหม่จะขึ้นที่นี่พร้อมเสียงเตือน"), list: lane((o) => o.status === "slip_review") },
    { key: "cooking", title: t("กำลังทำ"), empty: t("กดรับออเดอร์แล้วจะย้ายมาที่นี่"), list: lane((o) => o.status === "preparing", "waiting") },
    { key: "ready", title: t("พร้อมแล้ว"), empty: t("ทำเสร็จแล้วจะย้ายมาที่นี่"), list: lane((o) => ACTIVE_LATER.includes(o.status), "ready") },
  ];
  const card = ({ order: o, walkin: w }: Item) =>
    w ? (
      <WalkinCard key={`w${w.id}`} w={w} nowS={nowS} />
    ) : o ? (
      <OrderCard
        key={o.id}
        o={o}
        nowS={nowS}
        prepMinutes={shop.prep_minutes}
        slipOpen={slipFor === o.id}
        onSlip={(open) => setSlipFor(open ? o.id : null)}
        act={act}
        busy={busyIds.has(o.id)}
        couriers={couriers}
        shopAt={shop.lat != null && shop.lng != null ? { lat: shop.lat, lng: shop.lng } : null}
        anim={leaving[o.id] ?? (fresh.has(o.id) ? "flash" : moved.has(o.id) ? "entered" : "")}
      />
    ) : null;

  // สลิปค้างตรวจเกิน 5 นาที → แถบเตือน (มือถือดูช่องอื่นอยู่จะไม่เห็นการ์ดใหม่)
  const stale = all.filter((o) => o.status === "slip_review" && nowS - orderClockStart(o) >= STALE_SLIP_SEC);
  const notices = (
    <>
      <ShopNotices shop={shop} role={role} onShopChange={onShopChange} />
      <ErrorBox message={error} />
      {narrow && tab !== "new" && stale.length > 0 && (
        <button className="sa-note bad" onClick={() => setTab("new")}>
          <Glyph name="slip" />
          <span>{t("สลิปค้างตรวจ {0} ออเดอร์", { 0: stale.length })}</span>
          <Glyph name="chev-r" size={18} />
        </button>
      )}
      {!!stats?.refunds_pending && (
        <Link className="sa-note bad" href="/shop/refunds">
          <Glyph name="back" />
          <span>{t("ต้องโอนเงินคืน {0} รายการ", { 0: stats.refunds_pending })}</span>
          <Glyph name="chev-r" size={18} />
        </Link>
      )}
      {/* ชวนตั้งร้านเฉพาะตอนว่าง: มีออเดอร์ใหม่หรือดูช่องอื่นอยู่ไม่ขึ้นมาดันการ์ด */}
      {role === "owner" && !!orders && (!narrow || tab === "new") && !all.some((o) => o.status === "slip_review") && <SetupCard shopId={shop.id} />}
    </>
  );
  // มีออเดอร์อยู่: การ์ดชวนเปิดแจ้งเตือนลงไปท้ายรายการ ไม่ดันปุ่มของออเดอร์ตกจอ
  const push = <PushCard purpose={t("แจ้งออเดอร์ใหม่และข้อความจากลูกค้า แม้ปิดหน้าจออยู่")} compact />;
  const quiet = !!orders && !all.some((o) => ACTIVE_NOW.includes(o.status));

  async function notPaid(o: ShopOrder) {
    const r = await shopAsk({
      title: t("แจ้งแอดมินว่าไม่ได้รับเงิน #{0}?", { 0: o.code }),
      body: t("ใช้เมื่อยืนยันเงินเข้าไปแล้ว แต่ภายหลังพบว่าเงินไม่เข้าบัญชีร้าน ทีมงานจะติดต่อกลับ"),
      reason: { label: t("รายละเอียด (ถ้ามี)") },
      ok: t("แจ้งแอดมิน"),
    });
    if (!r) return;
    await act(o.id, "not-paid", { note: r.reason });
    setDoneRound((n) => n + 1); // ออเดอร์ที่ปิดนานแล้วมาจากรายการทั้งวัน ไม่ได้มากับหน้าออเดอร์
  }

  const doneList =
    done.length === 0 ? (
      <PintoEmpty title={t("วันนี้ยังไม่มีออเดอร์ที่ปิด")} />
    ) : (
      <ul className="sa-group sa-done">
        {done.map((o) => (
          <li key={o.id}>
            <strong>#{o.code}</strong>
            <span className="txt">
              <span className="lbl">
                {o.customer_name} · {METHOD_TH[o.method]}
              </span>
              <span className={`sub${o.status === "rejected" ? " bad" : ""}`}>
                {STATUS_TH[o.status]} {timeTH(o.updated_at)}
                {isOwner && o.not_paid_report && ` · ${o.not_paid_report === "open" ? t("แจ้งแอดมินแล้ว") : t("แอดมินตรวจแล้ว")}`}
              </span>
            </span>
            {isOwner && <span className={`sum${o.status === "rejected" ? " off" : ""}`}>{baht(o.total)}</span>}
            {isOwner && o.paid_at && o.status === "completed" && !o.not_paid_report && (
              <button
                className="sv2-btn sm"
                onClick={() => {
                  setShowDone(false);
                  void notPaid(o);
                }}
              >
                {t("ไม่ได้รับเงิน")}
              </button>
            )}
          </li>
        ))}
      </ul>
    );

  if (narrow)
    return (
      <>
        <h1 className="sr-only">{t("ออเดอร์")}</h1>
        <div className="sa-segs" role="tablist" aria-label={t("สถานะออเดอร์")}>
          {[...cols, { key: "done" as const, title: t("เสร็จ"), list: null }].map((c) => (
            <button key={c.key} role="tab" aria-selected={tab === c.key} onClick={() => setTab(c.key)}>
              {c.key === "ready" ? t("พร้อม") : c.title} {c.list && <BumpCount value={c.list.length} />}
            </button>
          ))}
        </div>
        {notices}
        {quiet && push}
        {!orders ? (
          !error && <Loading />
        ) : tab === "done" ? (
          doneList
        ) : (
          <div className="sa-list">
            {cols.find((c) => c.key === tab)!.list.length === 0 && <PintoEmpty title={t("ไม่มีออเดอร์ในช่องนี้")} sub={cols.find((c) => c.key === tab)!.empty} />}
            {cols.find((c) => c.key === tab)!.list.map(card)}
          </div>
        )}
        {!quiet && push}
      </>
    );

  return (
    <>
      <h1 className="sr-only">{t("ออเดอร์")}</h1>
      {notices}
      {quiet && push}
      {!orders && !error && <Loading />}
      {orders && (
        <div className="sa-board">
          {cols.map((col) => (
            <section key={col.key} className={`sa-lane ${col.key}`} aria-labelledby={`col-${col.key}`}>
              <header>
                <h2 id={`col-${col.key}`}>
                  {col.title}{" "}
                  <span className="n">
                    <BumpCount value={col.list.length} />
                  </span>
                </h2>
                {col.key === "ready" && done.length > 0 && <button onClick={() => setShowDone(true)}>{t("เสร็จแล้ว {0}", { 0: done.length })}</button>}
              </header>
              <div className="sa-lane-scroll" tabIndex={0} role="group" aria-label={col.title}>
                {col.list.length === 0 && <p className="sa-lane-empty">{col.empty}</p>}
                {col.list.map(card)}
              </div>
            </section>
          ))}
        </div>
      )}
      {!quiet && push}
      {showDone && (
        <Sheet title={t("ปิดแล้ววันนี้")} sub={t("{n} ออเดอร์", { n: done.length })} wide onClose={() => setShowDone(false)}>
          {doneList}
        </Sheet>
      )}
    </>
  );
}
