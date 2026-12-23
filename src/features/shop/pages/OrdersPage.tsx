import { useCallback, useEffect, useRef, useState } from "react";
import { api, baht, METHOD_TH, STATUS_TH, timeTH } from "@/lib/api.ts";
import { apiOnce } from "@/lib/prefetch.ts";
import { BOARD_MS, fetchRecent, last } from "@/lib/recent.ts";
import { ErrorBox, Loading } from "@/components/ui.tsx";
import { Link, navigate } from "@/app/router.tsx";
import type { MyShop, ShopRole } from "@/features/shop/ShopApp.tsx";
import type { Courier } from "@/features/shop/components/OrderCard.tsx";
import { PushCard } from "@/components/PushCard.tsx";
import { playSound, soundReady, unlockShopSound } from "@/lib/sound.ts";
import { dueReminders } from "@shared/order-sounds.ts";
import { usePolling } from "@/lib/polling.ts";
import { useNarrow } from "@/lib/use-narrow.ts";
import { SoldOutQuick } from "@/features/shop/components/SoldOutQuick.tsx";
import { OrderCard, orderClockStart, STALE_SLIP_SEC, useNow, type ShopOrder } from "@/features/shop/components/OrderCard.tsx";
import { shopAsk } from "@/features/shop/components/ShopAsk.tsx";
import { Glyph } from "@/features/shop/icons.tsx";
import { toggleShopOpen } from "@/features/shop/ShopLayout.tsx";
import { useBusy } from "@/features/shop/components/BusyBar.tsx";
import { t } from "@/lib/i18n.ts";
import { WalkinPanel, type Walkin } from "@/features/shop/components/WalkinPanel.tsx";
import { BumpCount, reducedMotion, toast } from "@/lib/motion.tsx";
import { currentSlot, fmtMinute } from "@shared/hours.ts";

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
type MethodFilter = "all" | "pickup" | "delivery" | "dinein";

const NO_WALKINS: Walkin[] = [];
type Board = { orders: ShopOrder[]; chats?: ShopOrder[]; stats: Stats; walkins?: Walkin[] };
/** ไม่มีอะไรเปลี่ยน = คืนก้อนเดิม ไม่ต้องวาดบอร์ดใหม่ทุกรอบเช็ก */
const keepEmpty = (next: Set<string>) => (prev: Set<string>) => (next.size || prev.size ? next : prev);

/** หน้าออเดอร์ = แดชบอร์ด: ตัวเลขสรุป + คอลัมน์ตามขั้นตอน (มือถือเป็นแท็บ) */
export default function OrdersPage({ shop, onShopChange, role = "owner" }: { shop: MyShop; onShopChange: (s: MyShop) => void; role?: ShopRole }) {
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
  const [chatFor, setChatFor] = useState<string | null>(null);
  const [soundOn, setSoundOn] = useState(soundReady());
  const [tab, setTab] = useState<ColKey>("new");
  const [method, setMethod] = useState<MethodFilter>("all");
  const narrow = useNarrow();
  const acting = useRef(new Set<string>());
  const [busyIds, setBusyIds] = useState<Set<string>>(new Set());
  const nowS = useNow();
  // โหมดยุ่ง: เจ้าของ + พนักงานหน้าร้าน (โหมดช่วยแก้ของแอดมินไม่มี)
  const busy = useBusy(shop, onShopChange, nowS);
  const canBusy = role === "owner" || role === "front";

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
        const unread = [...r.orders, ...(r.chats ?? [])].reduce((s, o) => s + o.chat_unread, 0);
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
        else if (unreadSeen.current !== null && unread > unreadSeen.current) playSound("shop-chat");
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
  useEffect(() => {
    if (role === "help") return;
    api<{ couriers: Courier[] }>("/shop/staff/couriers")
      .then((r) => setCouriers(r.couriers))
      .catch(() => setCouriers([]));
  }, [role, orders?.length]);
  // ร้านต้องเห็นออเดอร์ใหม่เร็ว: เช็กทุก 5 วินาที (หยุดเมื่อซ่อนแท็บ — Push แจ้งแทน)
  usePolling(() => load(), 5000);

  // เปิดแชทแล้ว = อ่านแล้ว ลบตัวเลขค้างในการ์ดทันที
  const markSeen = (id: string) => () => setOrders((list) => list?.map((o) => (o.id === id && o.chat_unread ? { ...o, chat_unread: 0 } : o)) ?? list);

  async function act(id: string, action: string, body?: object) {
    if (acting.current.has(id)) return; // กันกดซ้ำระหว่างรอ
    acting.current.add(id);
    setBusyIds(new Set(acting.current));
    try {
      await api(`/shop/orders/${id}/${action}`, { method: "POST", json: body ?? {} });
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

  const toggleOpen = () => toggleShopOpen(shop, onShopChange);

  const all = orders ?? [];
  // ตัวเลขสรุปนับทุกวิธีรับ · บอร์ดกรองตามชิปวิธีรับ และเรียงจากรอนานสุดก่อน
  const list = (method === "all" ? all : all.filter((o) => o.method === method)).slice().sort((a, b) => orderClockStart(a) - orderClockStart(b));
  const cols: { key: ColKey; title: string; empty: string; list: ShopOrder[] }[] = [
    { key: "new", title: t("ใหม่ · รอตรวจสลิป"), empty: t("ออเดอร์ใหม่จะขึ้นที่นี่พร้อมเสียงเตือน"), list: list.filter((o) => o.status === "slip_review") },
    {
      key: "cooking",
      title: t("กำลังทำ"),
      empty: t('กด "รับออเดอร์ · เริ่มทำ" แล้วออเดอร์จะย้ายมาที่นี่'),
      list: list.filter((o) => o.status === "preparing"),
    },
    { key: "ready", title: t("พร้อม / กำลังส่ง"), empty: t("ยังไม่มีออเดอร์ที่ทำเสร็จ"), list: list.filter((o) => ACTIVE_LATER.includes(o.status)) },
  ];
  const newAll = all.filter((o) => o.status === "slip_review");
  const cookAll = all.filter((o) => o.status === "preparing");
  const recentDone = all.filter((o) => ["completed", "rejected"].includes(o.status));
  // โหลดทั้งวันเฉพาะตอนเห็นรายการนี้ และโหลดใหม่เมื่อมีออเดอร์ปิดเพิ่ม (ไม่ดึงซ้ำทุก 5 วินาที)
  const showsDone = !narrow || tab === "done";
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
  }, [ready, showsDone, newestDone, day, role]);
  const done = [...new Map([...(doneToday ?? []), ...recentDone].map((o) => [o.id, o])).values()].sort((a, b) => b.updated_at - a.updated_at);
  const walkinWaiting = walkins.filter((w) => w.status === "waiting").length;
  const waiting = newAll.length + cookAll.length + walkinWaiting;
  // รอนานสุด: นับทั้งออเดอร์ที่รอตรวจสลิปและที่กำลังทำ (สลิปค้าง = ลูกค้ารออยู่เหมือนกัน)
  const oldest = [...newAll, ...cookAll].reduce<ShopOrder | null>((a, o) => (!a || orderClockStart(o) < orderClockStart(a) ? o : a), null);
  // สลิปค้างตรวจเกิน 5 นาที → แถบเตือนด้านบน
  const staleSlips = newAll.filter((o) => nowS - orderClockStart(o) >= STALE_SLIP_SEC);
  const staleMin = staleSlips.length ? Math.floor((nowS - Math.min(...staleSlips.map(orderClockStart))) / 60) : 0;
  const oldestMin = oldest ? Math.max(0, Math.floor((nowS - orderClockStart(oldest)) / 60)) : null;
  const slot = shop.hours?.auto ? currentSlot(shop.hours, nowS) : null;
  const closeAt = slot ? fmtMinute(slot[1] % 1440) : null;
  const paused = !!shop.hours?.auto && shop.closed_until > nowS;
  const avgMin = shop.queue_minutes_auto ?? null;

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
      busy={busyIds.has(o.id)}
      couriers={couriers}
      anim={
        leaving[o.id] ?? [o.status === "slip_review" ? "waiting" : "", fresh.has(o.id) ? "flash" : moved.has(o.id) ? "entered" : ""].filter(Boolean).join(" ")
      }
    />
  );

  async function notPaid(o: ShopOrder) {
    const r = await shopAsk({
      title: t("แจ้งแอดมินว่าไม่ได้รับเงิน #{0}?", { 0: o.code }),
      body: t("ใช้เมื่อยืนยันเงินเข้าไปแล้ว แต่ภายหลังพบว่าเงินไม่เข้าบัญชีร้าน ทีมงานจะติดต่อกลับ"),
      reason: { label: t("รายละเอียด (ถ้ามี)") },
      ok: t("แจ้งแอดมิน"),
    });
    if (r) act(o.id, "not-paid", { note: r.reason });
  }

  const doneList = (
    <div className="sv2-done">
      {done.length === 0 ? (
        <div className="sv2-empty">{t("วันนี้ยังไม่มีออเดอร์ที่ปิด")}</div>
      ) : (
        <table className="sv2-tbl">
          <thead>
            <tr>
              <th>{t("ออเดอร์")}</th>
              <th>{t("ลูกค้า")}</th>
              {!narrow && <th>{t("วิธีรับ")}</th>}
              <th className="r">{t("ยอด")}</th>
              <th>{t("สถานะ")}</th>
            </tr>
          </thead>
          <tbody>
            {done.map((o) => (
              <tr key={o.id}>
                <td>
                  <strong>#{o.code}</strong>
                </td>
                <td>{o.customer_name}</td>
                {!narrow && (
                  <td>
                    <span className="sv2-pill gray">{METHOD_TH[o.method]}</span>
                  </td>
                )}
                <td className="r">{baht(o.total)}</td>
                <td>
                  <span className="row wrap" style={{ gap: 6 }}>
                    <span className={`sv2-pill ${o.status === "completed" ? "ok" : "gray"}`}>
                      {STATUS_TH[o.status]} {timeTH(o.updated_at)}
                    </span>
                    {isOwner && o.paid_at && o.status === "completed" && (
                      <button className="sv2-btn sm" onClick={() => notPaid(o)}>
                        {t("ไม่ได้รับเงิน")}
                      </button>
                    )}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );

  const chips: [MethodFilter, string][] = [
    ["all", t("ทั้งหมด")],
    ["pickup", t("รับที่ร้าน")],
    ["delivery", t("ร้านส่ง")],
    ["dinein", t("กินที่ร้าน")],
  ];
  const kpi = (label: string, value: string, sub: string, icon: string, hot = false) => (
    <div className={`sv2-kpi${hot ? " hot" : ""}`}>
      <div className="top">
        <span className="lbl">{label}</span>
        <span className="ic">
          <Glyph name={icon} />
        </span>
      </div>
      <span className="v">{value}</span>
      <span className="sub">{sub}</span>
    </div>
  );
  const over = oldestMin != null && (oldest?.status === "slip_review" ? oldestMin * 60 >= STALE_SLIP_SEC : oldestMin > shop.prep_minutes);

  return (
    <>
      <header className="sv2-head">
        <div className="txt">
          <h1>{t("ออเดอร์")}</h1>
          <p>
            {t("วันนี้ {n} ออเดอร์", { n: stats?.today ?? 0 })}
            {shop.hours?.auto
              ? paused
                ? ` · ${t("ปิดชั่วคราวถึงหมดรอบนี้")}`
                : closeAt
                  ? ` · ${t("รับใหม่ได้จนถึง {0} แล้วปิดอัตโนมัติ", { 0: closeAt })}`
                  : ` · ${t("เปิด-ปิดตามเวลาอัตโนมัติ")}`
              : ""}
          </p>
        </div>
        <div className="sv2-head-right">
          <button
            className="sv2-btn"
            aria-pressed={soundOn}
            onClick={() => {
              unlockShopSound();
              setSoundOn(true);
              // รอเบราว์เซอร์ปลดล็อกก่อน แล้วค่อยลองเสียงให้ฟัง
              setTimeout(() => playSound("shop-new-order"), 150);
            }}
          >
            <Glyph name={soundOn ? "sound" : "mute"} size={18} />
            {soundOn ? t("เสียงเตือน: เปิด") : t("แตะเพื่อเปิดเสียงเตือน")}
          </button>
          {canBusy && busy.button}
          {isOwner && !narrow && shop.is_open ? (
            <button className="sv2-btn" onClick={toggleOpen}>
              <Glyph name="clock" size={18} />
              {shop.hours?.auto ? t("ปิดรับชั่วคราวถึงหมดรอบนี้") : t("ปิดรับชั่วคราว")}
            </button>
          ) : null}
        </div>
      </header>
      {!shop.is_open && (
        <div className="sv2-note grey an-down">
          <Glyph name="lock" />
          <span>{t("ร้านปิดรับออเดอร์อยู่ ลูกค้าเห็นร้านแต่สั่งไม่ได้ ออเดอร์ที่รับไว้แล้วยังทำต่อได้ตามปกติ")}</span>
          {isOwner && (
            <button className="sv2-btn primary" onClick={toggleOpen}>
              {t("เปิดรับออเดอร์")}
            </button>
          )}
        </div>
      )}
      {canBusy && busy.bar}
      <ErrorBox message={error} />
      {staleSlips.length > 0 && (
        <div className="sv2-note hot" role="alert">
          <Glyph name="slip" />
          <span>
            <strong>{t("สลิปค้างตรวจ {0} ออเดอร์", { 0: staleSlips.length })}</strong> · {t("นานสุด {0} นาที · ลูกค้ากำลังรอ", { 0: staleMin })}
          </span>
          <button
            className="sv2-btn primary"
            onClick={() => {
              setMethod("all");
              setTab("new");
              document.getElementById("col-new")?.scrollIntoView({ behavior: reducedMotion() ? "auto" : "smooth", block: "start" });
            }}
          >
            {t("ตรวจเลย")}
          </button>
        </div>
      )}
      <PushCard purpose={t("แจ้งออเดอร์ใหม่และข้อความจากลูกค้า แม้ปิดหน้าจออยู่")} compact />
      <div className="sv2-kpis">
        {isOwner
          ? kpi(narrow ? t("ยอดวันนี้") : t("ยอดขายวันนี้"), baht(stats?.sales_today ?? 0), t("{n} ออเดอร์", { n: stats?.today ?? 0 }), "coin")
          : kpi(t("ออเดอร์วันนี้"), String(stats?.today ?? 0), t("นับทุกวิธีรับ"), "orders")}
        {kpi(
          t("กำลังรอ"),
          String(waiting),
          t("ใหม่ {0} · ในครัว {1}", { 0: newAll.length, 1: cookAll.length }) + (walkinWaiting ? t(" · หน้าร้าน {0}", { 0: walkinWaiting }) : ""),
          "clock"
        )}
        {!narrow && kpi(t("เวลาทำเฉลี่ย"), t("{n} นาที", { n: avgMin ?? shop.prep_minutes }), avgMin != null ? t("7 วันล่าสุด") : t("ตามที่ร้านตั้ง"), "bowl")}
        {kpi(
          t("รอนานสุด"),
          oldestMin == null ? "–" : narrow ? t("{n} น.", { n: oldestMin }) : t("{n} นาที", { n: oldestMin }),
          oldest
            ? `#${oldest.code} · ${
                oldest.status === "slip_review" ? t("รอตรวจสลิป") : oldestMin! > shop.prep_minutes ? t("เกินเป้า") : t("เป้า {0} นาที", { 0: shop.prep_minutes })
              }`
            : t("ไม่มีออเดอร์ในครัว"),
          "warn",
          over
        )}
        {!narrow &&
          isOwner &&
          stats?.platform &&
          kpi(
            t("ค่าแพลตฟอร์มเดือนนี้"),
            `${stats.platform.fee}฿`,
            t("ขั้น {0} · สำเร็จ {1} ออเดอร์", { 0: stats.platform.tier, 1: stats?.month_completed ?? 0 }) +
              (stats.platform.next_at ? t(" · อีก {0} ขึ้นขั้นถัดไป", { 0: stats.platform.next_at - (stats.month_completed ?? 0) }) : ""),
            "tag"
          )}
      </div>
      <div className="sv2-filter">
        <div className="sv2-chips" role="group" aria-label={t("วิธีรับ")}>
          {chips.map(([k, label]) => (
            <button key={k} aria-pressed={method === k} onClick={() => setMethod(k)}>
              {label}
            </button>
          ))}
        </div>
        {!narrow && <span className="small muted">{t("เรียงจากรอนานสุดก่อน · อัปเดตเองทุก 5 วินาที")}</span>}
      </div>
      {!orders && <Loading />}
      {narrow ? (
        <>
          <div className="seg-tabs shop-seg sv2-seg" role="tablist" aria-label={t("สถานะออเดอร์")} id="col-new">
            {[...cols, { key: "done" as const, title: t("เสร็จ"), empty: "", list: done }].map((c) => (
              <button key={c.key} role="tab" aria-selected={tab === c.key} className={tab === c.key ? "on" : ""} onClick={() => setTab(c.key)}>
                {c.key === "new" ? t("ใหม่") : c.key === "ready" ? t("พร้อม/ส่ง") : c.title}
                {c.key !== "done" && (
                  <>
                    {" "}
                    <BumpCount value={c.list.length} />
                  </>
                )}
              </button>
            ))}
          </div>
          {tab === "done" ? (
            doneList
          ) : (
            <div className="sv2-col-list">
              {cols.find((c) => c.key === tab)!.list.length === 0 && <div className="sv2-empty">{cols.find((c) => c.key === tab)!.empty}</div>}
              {cols.find((c) => c.key === tab)!.list.map(card)}
            </div>
          )}
        </>
      ) : (
        <div className="sv2-board">
          {cols.map((col) => (
            <section key={col.key} className={`sv2-col col-${col.key}`} aria-labelledby={`col-${col.key}`}>
              <div className="sv2-col-head">
                <h2 id={`col-${col.key}`}>{col.title}</h2>
                <span className={`sv2-colcount${col.key === "new" && col.list.length ? " hot" : ""}`}>
                  <BumpCount value={col.list.length} />
                </span>
              </div>
              {col.list.length === 0 && <div className="sv2-empty">{col.empty}</div>}
              {col.list.map(card)}
            </section>
          ))}
        </div>
      )}
      <div className="sv2-panels">
        {isOwner && <SoldOutQuick />}
        <WalkinPanel walkins={walkins} onChange={() => load()} />
        {!!stats?.refunds_pending && (
          <section className="sv2-card sv2-refund" aria-labelledby="h-ref">
            <div className="sv2-card-head">
              <div>
                <h2 id="h-ref">{t("ต้องโอนเงินคืน")}</h2>
                <span className="sub">{t("ออเดอร์ที่ยกเลิกหลังลูกค้าจ่ายแล้ว")}</span>
              </div>
              <span className="sv2-pill hot">{t("{n} รายการ", { n: stats.refunds_pending })}</span>
            </div>
            <div className="sv2-card-body">
              <span className="small muted">{t("โอนคืนภายใน 24 ชม. หลังลูกค้าส่งบัญชีรับเงินคืน แล้วแนบสลิปโอนคืน")}</span>
              <Link href="/shop/refunds" className="sv2-btn primary">
                {t("ไปหน้าคืนเงิน")}
              </Link>
            </div>
          </section>
        )}
      </div>
      {!narrow && (
        <section className="sv2-card" aria-labelledby="h-closed">
          <div className="sv2-card-head">
            <div>
              <h2 id="h-closed">{t("ปิดแล้ววันนี้")}</h2>
              {isOwner && <span className="sub">{t("ดูย้อนหลังทั้งหมดได้ที่รายงานยอดขาย")}</span>}
            </div>
            {isOwner && (
              <Link href="/shop/report" className="sv2-btn ghost">
                {t("ดูทั้งหมด")}
              </Link>
            )}
          </div>
          {doneList}
        </section>
      )}
    </>
  );
}
