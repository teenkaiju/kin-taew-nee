/** แผง ＋ ในห้องแชท ฝั่งลูกค้า: รูปภาพ ถ่ายรูป ส่งออเดอร์ ขอเพิ่มเมนู ถึงร้านแล้ว จุดรับของ (ฝั่งร้านอยู่ใน ShopChatMenu.tsx) */
import { useEffect, useState, type ReactNode } from "react";
import { EXTRA_OK } from "@/components/chat/status.ts";
import type { OrderRoom } from "@/components/chat/useOrderRoom.ts";
import { kcIcon, type KcIcon } from "@/components/kc-icons.tsx";
import { api, STATUS_TH } from "@/lib/api.ts";
import { haptic } from "@/lib/haptics.ts";
import { t } from "@/lib/i18n.ts";
import { getLocation } from "@/lib/location.ts";
import { satangText } from "@/components/chat/money.ts";

type Shareable = { id: string; code: string; status: string; total: number; item_summary: string | null };
type MenuItem = { id: string; name: string; price: number; available: boolean };
export type CustomerSheet = "order" | "extra" | "pickup";
const TITLE: Record<CustomerSheet, string> = { order: "ส่งออเดอร์", extra: "ขอเพิ่มเมนู", pickup: "ส่งจุดรับของ" };

type Tile = { icon: KcIcon; label: string; off?: boolean; run: () => void };

export function CustomerTiles({
  room,
  shopId,
  onPhoto,
  onCamera,
  onSheet,
  onSent,
}: {
  room: OrderRoom;
  shopId?: string;
  onPhoto: () => void;
  onCamera: () => void;
  onSheet: (s: CustomerSheet) => void;
  onSent: () => void;
}) {
  const { order, busy } = room;
  const ended = !!room.deletesAt;
  const tiles: Tile[] = [
    { icon: "photo", label: t("รูปภาพ"), off: busy, run: onPhoto },
    { icon: "camera", label: t("ถ่ายรูป"), off: busy, run: onCamera },
    { icon: "receipt", label: t("ส่งออเดอร์"), run: () => onSheet("order") },
    { icon: "addMenu", label: t("ขอเพิ่มเมนู"), off: !shopId || !order || !EXTRA_OK.includes(order.status), run: () => onSheet("extra") },
    { icon: "store", label: t("ถึงร้านแล้ว"), off: busy || ended || order?.method !== "pickup", run: () => room.post("messages", { kind: "arrived" }, onSent) },
    { icon: "pin", label: t("ส่งจุดรับของ"), off: ended || order?.method !== "delivery", run: () => onSheet("pickup") },
  ];
  return (
    <div className="kc-attach an-up">
      <div className="kc-attach-grid" role="group" aria-label={t("แนบในแชท")}>
        {tiles.map((x) => (
          <button key={x.icon} type="button" className="kc-tile" disabled={x.off} onClick={x.run}>
            <span>{kcIcon(x.icon, 24)}</span>
            {x.label}
          </button>
        ))}
      </div>
      <p>{t("ส่งจุดรับของใช้ได้เฉพาะออเดอร์ที่ร้านส่ง · ขอเพิ่มเมนูได้หลังจ่ายเงิน")}</p>
    </div>
  );
}

export function CustomerSheetPanel({
  room,
  sheet,
  shopId,
  onClose,
  onSent,
}: {
  room: OrderRoom;
  sheet: CustomerSheet;
  shopId?: string;
  onClose: () => void;
  onSent: () => void;
}) {
  const { busy, post, ctx } = room;
  const content: Record<CustomerSheet, () => ReactNode> = {
    order: () => <ShareOrder orderId={ctx.orderId} busy={busy} onSend={(id) => post("messages", { kind: "order", order_id: id }, onSent)} />,
    extra: () => shopId && <AddMenu shopId={shopId} busy={busy} onSend={(items, note) => post("extras", { items, note }, onSent)} />,
    pickup: () => <PickupSpot busy={busy} onSend={(json) => post("messages", { kind: "pickup", ...json }, onSent)} />,
  };
  return (
    <div className="kc-sheet an-up">
      <div className="kc-sheet-h">
        <span>{t(TITLE[sheet])}</span>
        <button type="button" className="kc-icon-btn" aria-label={t("ปิด")} onClick={onClose}>
          {kcIcon("close", 20)}
        </button>
      </div>
      {content[sheet]()}
    </div>
  );
}

/** เลือกออเดอร์ของเราที่ร้านนี้เพื่อส่งเป็นการ์ดในแชท */
function ShareOrder({ orderId, busy, onSend }: { orderId: string; busy: boolean; onSend: (id: string) => void }) {
  const [list, setList] = useState<Shareable[] | null>(null);
  useEffect(() => {
    api<{ orders: Shareable[] }>(`/orders/${orderId}/chat/shareable`)
      .then((r) => setList(r.orders))
      .catch(() => setList([]));
  }, [orderId]);
  if (!list) return <span className="small muted">{t("กำลังโหลด…")}</span>;
  if (!list.length) return <span className="small muted">{t("ยังไม่มีออเดอร์ที่ส่งได้")}</span>;
  return (
    <div className="stack" style={{ gap: 6 }}>
      {list.map((o) => (
        <button key={o.id} type="button" className="sheet-row" disabled={busy} onClick={() => onSend(o.id)}>
          <span className="stack" style={{ gap: 2, minWidth: 0, textAlign: "left" }}>
            <strong>#{o.code}</strong>
            <span className="small muted">{[o.item_summary, STATUS_TH[o.status] ?? o.status].filter(Boolean).join(" · ")}</span>
          </span>
          <span className="small">{satangText(o.total)}</span>
        </button>
      ))}
    </div>
  );
}

/** ขอเพิ่มเมนู: เลือกจำนวนจากเมนูที่มีของร้าน + หมายเหตุ → ร้านตอบรับก่อนแล้วค่อยจ่ายส่วนเพิ่ม */
function AddMenu({ shopId, busy, onSend }: { shopId: string; busy: boolean; onSend: (items: { item_id: string; qty: number }[], note: string) => void }) {
  const [menu, setMenu] = useState<MenuItem[] | null>(null);
  const [qty, setQty] = useState<Record<string, number>>({});
  const [note, setNote] = useState("");
  useEffect(() => {
    api<{ items: MenuItem[] }>(`/shops/${shopId}`)
      .then((r) => setMenu(r.items.filter((i) => i.available)))
      .catch(() => setMenu([]));
  }, [shopId]);
  const chosen = Object.entries(qty).filter(([, n]) => n > 0);
  const total = chosen.reduce((s, [id, n]) => s + n * (menu?.find((m) => m.id === id)?.price ?? 0), 0);
  const step = (id: string, d: number) => {
    haptic("select");
    setQty((q) => ({ ...q, [id]: Math.max(0, Math.min(20, (q[id] ?? 0) + d)) }));
  };
  if (!menu) return <span className="small muted">{t("กำลังโหลด…")}</span>;
  if (!menu.length) return <span className="small muted">{t("ตอนนี้ไม่มีเมนูที่สั่งเพิ่มได้")}</span>;
  return (
    <div className="stack" style={{ gap: 8 }}>
      <div className="stack add-menu-list" style={{ gap: 4 }}>
        {menu.map((m) => (
          <div key={m.id} className="row between add-menu-row">
            <span className="stack" style={{ gap: 0, minWidth: 0 }}>
              <span>{m.name}</span>
              <span className="small muted">{satangText(m.price)}</span>
            </span>
            <span className="stepper">
              <button type="button" aria-label={t("ลด {0}", { 0: m.name })} disabled={!qty[m.id]} onClick={() => step(m.id, -1)}>
                −
              </button>
              <span aria-live="polite">{qty[m.id] ?? 0}</span>
              <button type="button" aria-label={t("เพิ่ม {0}", { 0: m.name })} disabled={chosen.length >= 10 && !qty[m.id]} onClick={() => step(m.id, 1)}>
                +
              </button>
            </span>
          </div>
        ))}
      </div>
      <input
        className="input"
        value={note}
        maxLength={140}
        onChange={(e) => setNote(e.target.value)}
        placeholder={t("หมายเหตุถึงร้าน (ไม่บังคับ)")}
        aria-label={t("หมายเหตุถึงร้าน")}
      />
      <span className="small muted">{t("ร้านตอบรับก่อน แล้วค่อยสแกนจ่ายส่วนเพิ่มในแชท")}</span>
      <button
        type="button"
        className="btn primary block"
        disabled={busy || !chosen.length}
        onClick={() =>
          onSend(
            chosen.map(([item_id, n]) => ({ item_id, qty: n })),
            note.trim()
          )
        }
      >
        {chosen.length ? t("ส่งคำขอ · {0}", { 0: satangText(total) }) : t("เลือกเมนูก่อน")}
      </button>
    </div>
  );
}

/** ส่งจุดรับของ (ออเดอร์ร้านส่ง): ข้อความ + แนบตำแหน่งปัจจุบันได้ */
function PickupSpot({ busy, onSend }: { busy: boolean; onSend: (json: { note: string; lat?: number; lng?: number }) => void }) {
  const [note, setNote] = useState("");
  const [pos, setPos] = useState<{ lat: number; lng: number } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  return (
    <div className="stack" style={{ gap: 8 }}>
      <input
        className="input"
        value={note}
        maxLength={140}
        onChange={(e) => setNote(e.target.value)}
        placeholder={t("เช่น หน้าตึก 81 ชั้น 1")}
        aria-label={t("จุดรับของ")}
      />
      <button
        type="button"
        className={`btn sm${pos ? " on" : ""}`}
        onClick={() =>
          pos
            ? setPos(null)
            : getLocation().then(
                (p) => (setPos(p), setErr(null)),
                (e) => setErr(e.message)
              )
        }
      >
        {pos ? t("แนบตำแหน่งแล้ว · แตะเพื่อเอาออก") : t("แนบตำแหน่งปัจจุบัน")}
      </button>
      {err && <span className="small muted">{err}</span>}
      <button
        type="button"
        className="btn primary block"
        disabled={busy || (!note.trim() && !pos)}
        onClick={() => onSend({ note: note.trim(), ...(pos ?? {}) })}
      >
        {t("ส่งจุดรับของ")}
      </button>
    </div>
  );
}
