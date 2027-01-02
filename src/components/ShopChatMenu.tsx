/** แผง ＋ ในห้องแชทลูกค้า ฝั่งร้าน: รูปภาพ ถ่ายรูป ข้อความด่วน แจ้งเวลา เสนอเมนูแทน จุดรับของ (ไม่มีปุ่มคืนเงินหรือยกเลิกออเดอร์) */
import { useEffect, useState } from "react";
import { api } from "@/lib/api.ts";
import { kcIcon } from "@/components/kc-icons.tsx";
import { t } from "@/lib/i18n.ts";

type Line = { id: string; name: string; price: number; qty: number; choices: { id: string; name: string }[] };
export type ShopSheet = "quick" | "eta" | "swap" | "spot";
const TITLE: Record<ShopSheet, string> = { quick: "ข้อความด่วน", eta: "แจ้งเวลา", swap: "เสนอเมนูแทน", spot: "จุดรับของ" };
const MINUTES = [5, 10, 15, 20];
/** ตรงกับเซิร์ฟเวอร์ (SWAP_OK) */
export const SWAP_OK = ["slip_review", "preparing"];

export function ShopChatMenu({
  orderId,
  status,
  quick,
  rider = false,
  shop,
  busy,
  onPhoto,
  onCamera,
  onCharge,
  onText,
  onCard,
  onSent,
  onError,
}: {
  orderId: string;
  status: string;
  quick: string[];
  /** คนส่ง: ไม่มีเสนอเมนูแทน */
  rider?: boolean;
  shop?: { lat?: number | null; lng?: number | null } | null;
  busy: boolean;
  onPhoto: () => void;
  onCamera: () => void;
  /** เก็บเงินเพิ่มด้วย QR · ไม่ใส่ = ออเดอร์นี้เก็บเพิ่มไม่ได้ */
  onCharge?: () => void;
  onText: (body: string) => void;
  onCard: (json: Record<string, unknown>) => void;
  onSent: () => void;
  onError: (m: string | null) => void;
}) {
  const [sheet, setSheet] = useState<ShopSheet | null>(null);
  const [spot, setSpot] = useState("");
  const [pin, setPin] = useState(false);
  const canSwap = SWAP_OK.includes(status);
  const hasPos = shop?.lat != null && shop?.lng != null;
  const tile = (icon: Parameters<typeof kcIcon>[0], label: string, onClick: () => void, off = false) => (
    <button type="button" className="kc-tile" disabled={busy || off} onClick={onClick}>
      <span>{kcIcon(icon, 24)}</span>
      {t(label)}
    </button>
  );

  if (!sheet)
    return (
      <div className="kc-attach an-up">
        <div className="kc-attach-grid" role="group" aria-label={t("เมนูแชทลูกค้า")}>
          {onCharge && tile("qr", "เก็บเงินเพิ่ม", onCharge)}
          {!rider && tile("swap", "เสนอเมนูแทน", () => setSheet("swap"), !canSwap)}
          {tile("pin", "จุดรับของ", () => setSheet("spot"))}
          {tile("clock", "แจ้งเวลา", () => setSheet("eta"))}
          {tile("photo", "รูปภาพ", onPhoto)}
          {tile("camera", "ถ่ายรูป", onCamera)}
          {tile("chat", "ข้อความด่วน", () => setSheet("quick"))}
        </div>
        {!rider && !canSwap && <p>{t("เสนอเมนูแทนได้หลังลูกค้าจ่าย และก่อนอาหารพร้อม")}</p>}
      </div>
    );
  return (
    <div className="kc-sheet an-up">
      <div className="kc-sheet-h">
        <span>{t(TITLE[sheet])}</span>
        <button type="button" className="kc-icon-btn" aria-label={t("ย้อนกลับ")} onClick={() => setSheet(null)}>
          {kcIcon("close", 20)}
        </button>
      </div>
      {sheet === "quick" && (
        <div className="kc-picks">
          {quick.map((q) => (
            <button key={q} type="button" className="kc-btn" onClick={() => onText(q)}>
              {t(q)}
            </button>
          ))}
        </div>
      )}
      {sheet === "eta" && (
        <>
          <p className="kc-hint">{t("แตะแล้วส่งบอกลูกค้าทันที")}</p>
          <div className="kc-picks four">
            {MINUTES.map((n) => (
              <button key={n} type="button" className="kc-btn" onClick={() => onText(`อาหารเสร็จในอีกประมาณ ${n} นาที`)}>
                {t("{0} นาที", { 0: n })}
              </button>
            ))}
          </div>
        </>
      )}
      {sheet === "swap" && <Swap orderId={orderId} onSent={onSent} onError={onError} />}
      {sheet === "spot" && (
        <div className="stack" style={{ gap: 8 }}>
          <input
            className="input"
            value={spot}
            maxLength={140}
            onChange={(e) => setSpot(e.target.value)}
            placeholder={t("เช่น รับที่เคาน์เตอร์หน้าร้าน")}
            aria-label={t("จุดรับของ")}
          />
          {hasPos && (
            <button type="button" className={`kc-btn${pin ? " ink" : ""}`} aria-pressed={pin} onClick={() => setPin(!pin)}>
              {pin ? t("แนบแผนที่ร้านแล้ว") : t("แนบแผนที่ร้าน")}
            </button>
          )}
          <button
            type="button"
            className="kc-btn primary"
            disabled={busy || (!spot.trim() && !pin)}
            onClick={() => onCard({ kind: "pickup", note: spot.trim(), ...(pin && shop ? { lat: shop.lat, lng: shop.lng } : {}) })}
          >
            {t("ส่งจุดรับของ")}
          </button>
        </div>
      )}
    </div>
  );
}

/** เลือกรายการที่หมด แล้วเลือกเมนูราคาเท่ากัน */
function Swap({ orderId, onSent, onError }: { orderId: string; onSent: () => void; onError: (m: string | null) => void }) {
  const [lines, setLines] = useState<Line[] | null>(null);
  const [line, setLine] = useState<Line | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    api<{ lines: Line[] }>(`/orders/${orderId}/swaps`).then(
      (r) => (setLines(r.lines), setLine(r.lines.length === 1 ? r.lines[0] : null)),
      (e) => onError(t(e.message))
    );
  }, [orderId]);
  async function offer(id: string) {
    setBusy(true);
    onError(null);
    try {
      await api(`/orders/${orderId}/swaps`, { method: "POST", json: { line_id: line!.id, menu_item_id: id } });
      onSent();
    } catch (e: any) {
      onError(t(e.message));
    } finally {
      setBusy(false);
    }
  }
  if (!lines) return <div className="kc-sk" style={{ width: "60%" }} aria-hidden="true" />;
  if (!line)
    return (
      <>
        <p className="kc-hint">{t("รายการไหนหมด")}</p>
        <div className="kc-picks">
          {lines.map((l) => (
            <button key={l.id} type="button" className="kc-btn" onClick={() => setLine(l)}>
              {l.name} ×{l.qty}
            </button>
          ))}
        </div>
      </>
    );
  return (
    <>
      <p className="kc-hint">
        {line.choices.length ? t("ใช้อะไรแทน {0} (ราคาเท่ากัน) ลูกค้าต้องกดตกลงก่อน", { 0: line.name }) : t("ไม่มีเมนูราคาเท่ากับ {0} ให้เสนอแทน", { 0: line.name })}
      </p>
      <div className="kc-picks">
        {line.choices.map((x) => (
          <button key={x.id} type="button" className="kc-btn" disabled={busy} onClick={() => offer(x.id)}>
            {x.name}
          </button>
        ))}
        {lines.length > 1 && (
          <button type="button" className="kc-btn" onClick={() => setLine(null)}>
            {t("เลือกรายการอื่น")}
          </button>
        )}
      </div>
    </>
  );
}
