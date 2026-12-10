import { useCallback, useEffect, useState } from "react";
import { api, baht } from "@/lib/api.ts";
import { ErrorBox } from "@/components/ui.tsx";
import { t } from "@/lib/i18n.ts";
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

/** คิวลูกค้าหน้าร้าน: ออกเลขคิวแบบกดเร็ว (คิวเดียวกับออนไลน์) + รายการคิวที่รอ/เรียกแล้ว */
export function WalkinPanel({ walkins, onChange }: { walkins: Walkin[]; onChange: () => void }) {
  const [open, setOpen] = useState(false);
  const [menu, setMenu] = useState<MenuItem[] | null>(null);
  const [picked, setPicked] = useState<Record<string, number>>({});
  const [dineIn, setDineIn] = useState(false);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [issued, setIssued] = useState<number | null>(null);

  const loadMenu = useCallback(
    () =>
      api<{ items: MenuItem[] }>("/shop/menu")
        .then((r) => setMenu(r.items))
        .catch((e) => setError(e.message)),
    []
  );
  useEffect(() => {
    if (open && !menu) loadMenu();
  }, [open, menu, loadMenu]);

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
      onChange();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function act(id: string, action: "advance" | "cancel") {
    try {
      await api(`/shop/walkins/${id}/${action}`, { method: "POST", json: {} });
      onChange();
    } catch (e: any) {
      setError(e.message);
    }
  }

  const active = walkins.filter((w) => w.status === "waiting" || w.status === "ready");

  return (
    <section className="card stack" style={{ gap: 10 }}>
      <div className="row between">
        <strong>{t("คิวลูกค้าหน้าร้าน")}</strong>
        <button
          className={`btn sm${open ? "" : " primary"}`}
          onClick={() => {
            setOpen(!open);
            setIssued(null);
          }}
          aria-expanded={open}
        >
          {open ? t("ซ่อน") : t("+ ออกคิวหน้าร้าน")}
        </button>
      </div>
      <ErrorBox message={error} />
      {issued != null && (
        <div className="badge ok" role="status" style={{ alignSelf: "flex-start", fontSize: 15 }}>
          {t("ออกคิว {0} แล้ว", { 0: queueLabel(issued) })}
        </div>
      )}
      {open && (
        <div className="stack" style={{ gap: 10 }}>
          {!menu && <span className="small muted">{t("กำลังโหลด…")}</span>}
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
          <button className="btn primary block" disabled={!lines.length || busy} onClick={issue}>
            {busy ? t("กำลังออกคิว…") : t("ออกเลขคิว · {0}", { 0: baht(total) })}
          </button>
          <span className="small muted">{t("ลูกค้าหน้าร้านจ่ายที่ร้านตามปกติ ระบบแค่ใส่เข้าคิวเดียวกับออนไลน์")}</span>
        </div>
      )}
      {active.length === 0 ? (
        <span className="small muted">{t("ไม่มีคิวหน้าร้านที่รออยู่")}</span>
      ) : (
        <div className="stack" style={{ gap: 6 }}>
          {active.map((w) => (
            <div key={w.id} className="row between wrap" style={{ gap: 8, borderTop: "1px solid var(--line-soft)", paddingTop: 6 }}>
              <span className="stack" style={{ gap: 0, minWidth: 0 }}>
                <span>
                  <span className="q-no">{t("คิว {0}", { 0: queueLabel(w.queue_no) })}</span> · {w.dine_in ? t("กินที่ร้าน") : t("กลับบ้าน")}
                  {w.status === "ready" && (
                    <span className="badge ok" style={{ marginLeft: 6 }}>
                      {t("เรียกแล้ว")}
                    </span>
                  )}
                </span>
                <span className="small muted">
                  {w.items.map((i) => `${i.name} ×${i.qty}`).join(" · ")}
                  {w.note ? ` · ${w.note}` : ""}
                </span>
              </span>
              <span className="row" style={{ gap: 6 }}>
                <button className="btn sm primary" onClick={() => act(w.id, "advance")}>
                  {w.status === "waiting" ? t("เสร็จ · เรียกคิว") : t("ลูกค้ารับแล้ว")}
                </button>
                <button className="btn sm" onClick={() => confirm(t("ยกเลิกคิว {0}?", { 0: queueLabel(w.queue_no) })) && act(w.id, "cancel")}>
                  {t("ยกเลิก")}
                </button>
              </span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
