import { waitText } from "@/lib/duration.ts";
import { useCallback, useEffect, useState } from "react";
import { api, baht } from "@/lib/api.ts";
import { fetchRecent, last } from "@/lib/recent.ts";
import { ErrorBox, Loading } from "@/components/ui.tsx";
import { t } from "@/lib/i18n.ts";
import { toast } from "@/lib/motion.tsx";
import { Glyph } from "@/features/shop/icons.tsx";
import { shopAsk } from "@/features/shop/components/ShopAsk.tsx";
import { queueLabel } from "@shared/queue.ts";

export type Walkin = {
  id: string;
  queue_no: number;
  dine_in: boolean;
  items: { name: string; qty: number }[];
  total: number;
  note: string | null;
  status: "waiting" | "ready" | "done" | "cancelled";
  created_at: number;
  updated_at: number;
};

type MenuItem = { id: string; name: string; price: number; sellable: number };

/** ออกคิว/เปลี่ยนคิวแล้ว → หน้าออเดอร์โหลดใหม่ทันที */
export const BOARD_EVENT = "ktn-board";
const boardChanged = () => window.dispatchEvent(new Event(BOARD_EVENT));

/** ขายหน้าร้าน: ออกเลขคิวแบบกดเร็ว (คิวเดียวกับออนไลน์) */
export function WalkinForm() {
  const [menu, setMenu] = useState<MenuItem[] | null>(() => last<{ items: MenuItem[] }>("/shop/menu")?.items ?? null);
  const [picked, setPicked] = useState<Record<string, number>>({});
  const [dineIn, setDineIn] = useState(false);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [issued, setIssued] = useState<number | null>(null);

  const loadMenu = useCallback(
    () =>
      fetchRecent<{ items: MenuItem[] }>("/shop/menu")
        .then((r) => setMenu(r.items))
        .catch((e) => setError(e.message)),
    []
  );
  useEffect(() => {
    loadMenu();
  }, [loadMenu]);

  const lines = Object.entries(picked).filter(([, q]) => q > 0);
  const total = lines.reduce((s, [id, q]) => s + (menu?.find((m) => m.id === id)?.price ?? 0) * q, 0);

  async function issue() {
    setBusy(true);
    setError(null);
    try {
      const r = await api<{ walkin: Walkin | null }>("/shop/walkins", {
        method: "POST",
        json: { items: lines.map(([id, qty]) => ({ id, qty })), dine_in: dineIn, note },
      });
      setIssued(r.walkin?.queue_no ?? null);
      setPicked({});
      setNote("");
      boardChanged();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="stack" style={{ gap: 12 }}>
      <ErrorBox message={error} />
      {issued != null && (
        <div className="sa-note ok" role="status">
          <strong>{t("ออกคิว {0} แล้ว", { 0: queueLabel(issued) })}</strong>
        </div>
      )}
      {!menu && <Loading />}
      {menu && (
        <div className="walkin-menu">
          {menu.map((m) => {
            const q = picked[m.id] ?? 0;
            return (
              <button
                key={m.id}
                className={`walkin-item${q ? " on" : ""}`}
                disabled={!m.sellable}
                onClick={() => setPicked({ ...picked, [m.id]: Math.min(50, q + 1) })}
                aria-label={t("เพิ่ม {0}", { 0: m.name })}
              >
                <span style={{ fontWeight: 500 }}>{m.name}</span>
                <span className="small muted">{m.sellable ? baht(m.price) : t("หมด")}</span>
                {q > 0 && <span className="qty">{q}</span>}
              </button>
            );
          })}
        </div>
      )}
      {lines.length > 0 && (
        <div className="chips">
          {lines.map(([id, q]) => (
            <button
              key={id}
              className="chip"
              onClick={() => setPicked({ ...picked, [id]: q - 1 })}
              aria-label={t("ลด {0}", { 0: menu?.find((m) => m.id === id)?.name ?? "" })}
            >
              {menu?.find((m) => m.id === id)?.name} ×{q} −
            </button>
          ))}
        </div>
      )}
      <div className="seg-tabs" role="tablist" aria-label={t("กินที่ร้านหรือกลับบ้าน")}>
        <button role="tab" aria-selected={dineIn} className={dineIn ? "on" : ""} onClick={() => setDineIn(true)}>
          {t("กินที่ร้าน")}
        </button>
        <button role="tab" aria-selected={!dineIn} className={!dineIn ? "on" : ""} onClick={() => setDineIn(false)}>
          {t("กลับบ้าน")}
        </button>
      </div>
      <input className="input" placeholder={t("หมายเหตุ (ถ้ามี) เช่น ไม่เอาหนัง")} value={note} onChange={(e) => setNote(e.target.value)} />
      <button className="sv2-btn primary sa-block" disabled={!lines.length || busy} onClick={issue}>
        {busy ? t("กำลังออกคิว…") : t("ออกเลขคิว · {0}", { 0: baht(total) })}
      </button>
      <span className="small muted">{t("ลูกค้าหน้าร้านจ่ายที่ร้านตามปกติ ระบบแค่ใส่เข้าคิวเดียวกับออนไลน์")}</span>
    </div>
  );
}

/** คิวหน้าร้านบนบอร์ด อยู่ช่องเดียวกับออเดอร์ออนไลน์ */
export function WalkinCard({ w, nowS }: { w: Walkin; nowS: number }) {
  const [busy, setBusy] = useState(false);
  const mins = Math.max(0, Math.floor((nowS - (w.status === "ready" ? w.updated_at : w.created_at)) / 60));
  async function act(action: "advance" | "cancel") {
    setBusy(true);
    try {
      await api(`/shop/walkins/${w.id}/${action}`, { method: "POST", json: {} });
      boardChanged();
    } catch (e: any) {
      toast(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function cancel() {
    if (await shopAsk({ title: t("ยกเลิกคิว {0}?", { 0: queueLabel(w.queue_no) }), ok: t("ยกเลิกคิว"), cancel: t("ไม่ยกเลิก"), danger: true })) act("cancel");
  }
  return (
    <article className="sa-oc" aria-busy={busy} aria-label={t("คิว {0}", { 0: queueLabel(w.queue_no) })}>
      <div className="sa-oc-head">
        <span className="id">
          <strong>{t("คิว {0}", { 0: queueLabel(w.queue_no) })}</strong>
          <span className="where">
            <Glyph name={w.dine_in ? "bowl" : "bag"} size={16} />
            {w.dine_in ? t("หน้าร้าน กินที่ร้าน") : t("หน้าร้าน กลับบ้าน")}
          </span>
        </span>
        <span className="clock">{mins < 1 ? t("เมื่อกี้") : waitText(mins)}</span>
      </div>
      <ul className="sa-lines">
        {w.items.map((i, n) => (
          <li key={n}>
            <span className="q">{i.qty}</span>
            <span className="txt">
              <b>{i.name}</b>
            </span>
          </li>
        ))}
        {w.note && <li className="tag">{w.note}</li>}
      </ul>
      <div className="sa-oc-foot">
        <div className="sa-acts">
          <button className="sa-go" disabled={busy} onClick={() => act("advance")}>
            {w.status === "waiting" ? t("เรียกคิว") : t("ลูกค้ารับแล้ว")}
          </button>
          <button className="sa-sq" disabled={busy} onClick={cancel} aria-label={t("ยกเลิกคิว {0}?", { 0: queueLabel(w.queue_no) })}>
            <Glyph name="x" />
          </button>
        </div>
      </div>
    </article>
  );
}
