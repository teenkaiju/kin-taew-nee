import { useCallback, useEffect, useRef, useState } from "react";
import { api, baht, METHOD_TH, STATUS_TH, timeTH } from "@/lib/api.ts";
import { ErrorBox, Loading } from "@/components/ui.tsx";
import { Link } from "@/app/router.tsx";
import type { MyShop } from "@/features/shop/ShopApp.tsx";
import { ChatPanel } from "@/components/ChatPanel.tsx";
import { PushCard } from "@/components/PushCard.tsx";
import { chime, soundReady, unlockSound } from "@/lib/push.ts";
import { usePolling } from "@/lib/polling.ts";
import { SoldOutQuick } from "@/features/shop/components/SoldOutQuick.tsx";
import { t, translated } from "@/lib/i18n.ts";

type ShopOrder = {
  id: string;
  code: string;
  method: "pickup" | "delivery" | "dinein";
  status: string;
  total: number;
  delivery_note: string | null;
  table_label: string | null;
  phone: string | null;
  distance_m: number | null;
  pickup_code: string | null;
  has_slip: boolean;
  slip_check: { qr_read: boolean; trans_ref: string | null; uploaded_after_qr_expiry: boolean; minutes_since_order: number } | null;
  slip_uploaded_at: number | null;
  qr_expires_at: number;
  created_at: number;
  customer_name: string;
  customer_flagged: boolean;
  paid_at: number | null;
  chat_unread: number;
  items: { name: string; qty: number; options_text?: string | null; note?: string | null }[];
};

const NEXT_LABEL: Record<string, Record<string, string>> = translated({
  pickup: { preparing: "อาหารพร้อม", ready: "ลูกค้ารับแล้ว" },
  delivery: { preparing: "ออกไปส่ง", delivering: "ส่งถึงแล้ว", delivered: "ปิดออเดอร์" },
  dinein: { preparing: "เสิร์ฟแล้ว", served: "ปิดออเดอร์" },
});

export default function OrdersPage({ shop, onShopChange }: { shop: MyShop; onShopChange: (s: MyShop) => void }) {
  const [orders, setOrders] = useState<ShopOrder[] | null>(null);
  const [stats, setStats] = useState<{
    today: number;
    month_completed: number;
    refunds_pending: number;
    platform: { tier: number; fee: number; next_at: number | null; next_fee: number | null };
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [slipFor, setSlipFor] = useState<string | null>(null);
  const seen = useRef<Set<string> | null>(null);
  const unreadSeen = useRef<number | null>(null);
  const [chatFor, setChatFor] = useState<string | null>(() => new URLSearchParams(location.search).get("chat"));
  const [soundOn, setSoundOn] = useState(soundReady());

  const load = useCallback(async () => {
    try {
      const r = await api<{ orders: ShopOrder[]; stats: typeof stats }>("/shop/orders");
      const ids = new Set(r.orders.filter((o) => o.status === "slip_review").map((o) => o.id));
      const unread = r.orders.reduce((s, o) => s + o.chat_unread, 0);
      // ออเดอร์ใหม่รอตรวจสลิป = ดัง 3 รอบ · ข้อความแชทใหม่ = ดัง 1 รอบ
      if (seen.current && [...ids].some((id) => !seen.current!.has(id))) chime(3);
      else if (unreadSeen.current !== null && unread > unreadSeen.current) chime(1);
      seen.current = ids;
      unreadSeen.current = unread;
      setOrders(r.orders);
      setStats(r.stats);
      setError(null);
    } catch (e: any) {
      setError(e.message);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);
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

  const cols = [
    { title: t("รอตรวจสลิป"), list: (orders ?? []).filter((o) => o.status === "slip_review") },
    { title: t("กำลังทำ"), list: (orders ?? []).filter((o) => o.status === "preparing") },
    { title: t("พร้อม / กำลังส่ง"), list: (orders ?? []).filter((o) => ["ready", "delivering", "delivered", "served"].includes(o.status)) },
  ];
  const done = (orders ?? []).filter((o) => ["completed", "rejected"].includes(o.status)).reverse();

  return (
    <>
      <div className="row between wrap">
        <h1 style={{ fontSize: 26 }}>{t("ออเดอร์วันนี้")}</h1>
        <div className="row">
          <span className={`badge ${shop.is_open ? "ok" : "bad"}`}>{shop.is_open ? t("เปิดรับออเดอร์") : t("ปิดร้านอยู่")}</span>
          {shop.hours?.auto && <span className="small muted">{t("เปิด-ปิดตามเวลาอัตโนมัติ")}</span>}
          <button className="btn" onClick={toggleOpen}>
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
      <div className="stat-row">
        <div className="stat">
          <div className="small muted">{t("ออเดอร์วันนี้")}</div>
          <div className="v">{stats?.today ?? 0}</div>
        </div>
        <div className="stat">
          <div className="small muted">{t("รอตรวจสลิป")}</div>
          <div className="v price">{cols[0].list.length}</div>
        </div>
        <div className="stat">
          <div className="small muted">{t("ค่าแพลตฟอร์มเดือนนี้")}</div>
          <div style={{ fontSize: 18, fontWeight: 600, paddingTop: 4 }}>
            {stats ? t("ขั้น {0} · {1}฿", { 0: stats.platform.tier, 1: stats.platform.fee }) : "–"}
          </div>
          <div className="small muted">
            {t("สำเร็จ {n} ออเดอร์", { n: stats?.month_completed ?? 0 })}
            {stats?.platform.next_at ? t(" · อีก {0} ขึ้นขั้นถัดไป", { 0: stats.platform.next_at - stats.month_completed }) : ""}
          </div>
        </div>
        {!!stats?.refunds_pending && (
          <Link href="/shop/refunds" className="stat" style={{ borderColor: "var(--brand)", color: "var(--ink)" }}>
            <div className="small muted">{t("ต้องโอนเงินคืน")}</div>
            <div className="v price">{stats.refunds_pending}</div>
          </Link>
        )}
      </div>
      <SoldOutQuick />
      {!orders && <Loading />}
      <div className="board">
        {cols.map((col) => (
          <section key={col.title} className="stack">
            <h2>
              {col.title} · {col.list.length}
            </h2>
            {col.list.length === 0 && <div className="small muted">{t("ไม่มี")}</div>}
            {col.list.map((o) => (
              <div key={o.id} className="card stack" style={{ gap: 8 }}>
                <div className="row between">
                  <strong>
                    #{o.code}
                    {o.table_label ? ` · ${o.table_label}` : ""}
                  </strong>
                  <span className={`badge m-${o.method}`}>
                    {METHOD_TH[o.method]}
                    {o.method === "delivery" && o.distance_m != null ? t(" · {0} กม.", { 0: (o.distance_m / 1000).toFixed(1) }) : ""}
                  </span>
                </div>
                <span className="stack" style={{ fontSize: 14, color: "var(--ink-2)", gap: 2 }}>
                  {o.items.map((i, n) => (
                    <span key={n}>
                      <b style={{ fontWeight: 600 }}>{i.name}</b> x{i.qty}
                      {i.options_text ? ` · ${i.options_text}` : ""}
                      {i.note ? (
                        <span style={{ color: "var(--brand-dark)" }}>
                          {" "}
                          {t("· หมายเหตุ:")} {i.note}
                        </span>
                      ) : null}
                    </span>
                  ))}
                </span>
                <span className="row between small muted">
                  <span>
                    {o.customer_name} · {timeTH(o.created_at)} · {baht(o.total)}
                  </span>
                  <button className="btn sm" onClick={() => setChatFor(chatFor === o.id ? null : o.id)} aria-expanded={chatFor === o.id}>
                    {t("แชท")}
                    {o.chat_unread > 0 && chatFor !== o.id && <span className="unread">{o.chat_unread}</span>}
                  </button>
                </span>
                {chatFor === o.id && <ChatPanel orderId={o.id} peerName={o.customer_name} onSeen={markSeen(o.id)} />}
                {o.customer_flagged && o.status === "slip_review" && (
                  <span className="badge warn" style={{ alignSelf: "flex-start" }}>
                    {t("ลูกค้าเคยมีปัญหาเรื่องเงิน ตรวจในแอปธนาคารให้แน่ใจ")}
                  </span>
                )}
                {o.method === "delivery" && (
                  <span className="small">
                    {t("ส่ง:")} {o.delivery_note || "-"}
                    {o.distance_m != null ? t(" ({0} กม.)", { 0: (o.distance_m / 1000).toFixed(1) }) : ""}
                    {o.phone ? (
                      <>
                        {" · "}
                        <a href={`tel:${o.phone}`}>{o.phone}</a>
                      </>
                    ) : null}
                  </span>
                )}
                {o.method === "pickup" && o.pickup_code && (
                  <span className="small muted">
                    {t("รหัสรับ")} <strong style={{ color: "var(--ink)" }}>{o.pickup_code}</strong>
                  </span>
                )}
                {o.status === "slip_review" && (
                  <>
                    <span className="small" style={{ color: o.slip_check?.qr_read ? "var(--ok)" : "var(--warn)" }}>
                      {o.slip_check?.qr_read ? t("✓ อ่าน QR บนสลิปได้ ไม่ซ้ำ") : t("! อ่าน QR บนสลิปไม่ได้ ตรวจรูปให้ละเอียด")}
                      {o.slip_check?.uploaded_after_qr_expiry ? t(" · แนบหลัง QR หมดอายุ ดูเวลาโอนบนสลิป") : ""}
                    </span>
                    {slipFor === o.id && <img className="slip-img" src={`/api/orders/${o.id}/slip`} alt={t("สลิปออเดอร์ {0}", { 0: o.code })} />}
                    <span className="small muted">
                      {t("เช็กในแอปธนาคารว่าเงิน")} {baht(o.total)} {t("เข้าจริงก่อนกดยืนยัน")}
                    </span>
                    <div className="row wrap">
                      {slipFor === o.id ? (
                        <button className="btn primary spacer" onClick={() => act(o.id, "confirm-payment")}>
                          {t("เงินเข้าแล้ว · เริ่มทำ")}
                        </button>
                      ) : (
                        <button className="btn primary spacer" onClick={() => setSlipFor(o.id)}>
                          {t("ดูสลิป + ยืนยัน")}
                        </button>
                      )}
                      <button
                        className="btn danger"
                        onClick={() => confirm(t("ยืนยันว่าตรวจแล้วไม่พบเงินเข้า? ระบบจะแจ้งแอดมิน")) && act(o.id, "reject", { not_paid: true })}
                      >
                        {t("ไม่พบเงินเข้า")}
                      </button>
                      <button
                        className="btn"
                        onClick={() => {
                          const reason = prompt(t("เหตุผล เช่น ของหมด (ร้านต้องโอนเงินคืนลูกค้า)"), t("ของหมด"));
                          if (reason !== null) act(o.id, "reject", { reason });
                        }}
                      >
                        {t("ทำให้ไม่ได้ · คืนเงิน")}
                      </button>
                    </div>
                  </>
                )}
                {NEXT_LABEL[o.method][o.status] && (
                  <div className="row wrap">
                    <button className={`btn spacer ${o.status === "preparing" ? "dark" : ""}`} onClick={() => act(o.id, "advance")}>
                      {NEXT_LABEL[o.method][o.status]}
                    </button>
                    {o.status === "preparing" && (
                      <button
                        className="btn danger"
                        onClick={() => {
                          const reason = prompt(t("เหตุผลที่ยกเลิก เช่น ของหมด (ร้านต้องโอนเงินคืน)"), t("ของหมด"));
                          if (reason !== null) act(o.id, "reject", { reason });
                        }}
                      >
                        {t("ยกเลิก")}
                      </button>
                    )}
                  </div>
                )}
              </div>
            ))}
          </section>
        ))}
      </div>
      {done.length > 0 && (
        <section className="stack">
          <h2>{t("ปิดแล้ว (6 ชม. ล่าสุด)")}</h2>
          <div className="scroll-x">
            <table className="tbl">
              <tbody>
                {done.map((o) => (
                  <tr key={o.id}>
                    <td>#{o.code}</td>
                    <td>{METHOD_TH[o.method]}</td>
                    <td>{baht(o.total)}</td>
                    <td>
                      <span className={`badge ${o.status === "completed" ? "ok" : "bad"}`}>{STATUS_TH[o.status]}</span>
                    </td>
                    <td style={{ textAlign: "right" }}>
                      {o.paid_at && o.status === "completed" && (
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
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </>
  );
}
