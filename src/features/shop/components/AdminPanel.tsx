/** แผงเมนู ＋ ในห้องแอดมินของร้าน: รูปภาพ ถ่ายรูป ส่งออเดอร์ แจ้งปัญหา ให้ทีมช่วยตั้งค่า ขอให้โทรกลับ */
import { useEffect, useRef, useState } from "react";
import { api, STATUS_TH, timeTH } from "@/lib/api.ts";
import { fetchRecent } from "@/lib/recent.ts";
import { compressChatPhoto } from "@/lib/image.ts";
import { kcIcon } from "@/components/ChatPanel.tsx";
import { Loading } from "@/components/ui.tsx";
import { Glyph } from "@/features/shop/icons.tsx";
import { Sheet } from "@/features/shop/components/Sheet.tsx";
import { SHOP_HELP } from "../../../../shared/help-topics.ts";
import { t } from "@/lib/i18n.ts";

type Row = { id: string; code: string; customer_name: string; status: string; created_at: number };
type Kind = "order" | "problem" | "setup" | "callback";
const TIMES = ["โทรได้เลย", "ช่วงเช้า 9:00–12:00", "ช่วงบ่าย 13:00–17:00", "ช่วงเย็น 17:00–21:00"];

export function AdminPanel({ topic, onSent, onError }: { topic?: string; onSent: () => void; onError: (m: string | null) => void }) {
  const [sheet, setSheet] = useState<Kind | null>(null);
  const [busy, setBusy] = useState(false);
  const photo = useRef<HTMLInputElement>(null);
  const camera = useRef<HTMLInputElement>(null);

  async function run(work: () => Promise<unknown>) {
    setBusy(true);
    onError(null);
    try {
      await work();
      setSheet(null);
      onSent();
    } catch (e: any) {
      setSheet(null);
      onError(t(e.message));
    } finally {
      setBusy(false);
    }
  }
  const send = (json: Record<string, unknown>) => run(() => api("/shop/support/messages", { method: "POST", json: { topic, ...json } }));
  const upload = (input: HTMLInputElement) => {
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    run(async () => {
      const form = new FormData();
      form.append("file", await compressChatPhoto(file));
      const res = await fetch(`/api/shop/support/photo?topic=${encodeURIComponent(topic ?? "")}`, { method: "POST", body: form, credentials: "same-origin" });
      if (!res.ok) throw new Error(((await res.json().catch(() => ({}))) as { error?: string }).error ?? "ส่งรูปไม่สำเร็จ");
    });
  };

  return (
    <div className="kc-attach">
      <input ref={photo} type="file" accept="image/*" hidden onChange={(e) => upload(e.currentTarget)} />
      <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={(e) => upload(e.currentTarget)} />
      <div className="kc-attach-grid" role="group" aria-label={t("เมนูในห้องแอดมิน")}>
        <button type="button" className="kc-tile" disabled={busy} onClick={() => photo.current?.click()}>
          <span>{kcIcon("photo", 24)}</span>
          {t("รูปภาพ")}
        </button>
        <button type="button" className="kc-tile" disabled={busy} onClick={() => camera.current?.click()}>
          <span>{kcIcon("camera", 24)}</span>
          {t("ถ่ายรูป")}
        </button>
        <button type="button" className="kc-tile" disabled={busy} onClick={() => setSheet("order")}>
          <span>{kcIcon("receipt", 24)}</span>
          {t("ส่งออเดอร์")}
        </button>
        <button type="button" className="kc-tile" disabled={busy} onClick={() => setSheet("problem")}>
          <span>
            <Glyph name="warn" size={24} />
          </span>
          {t("แจ้งปัญหา")}
        </button>
        <button type="button" className="kc-tile" disabled={busy} onClick={() => setSheet("setup")}>
          <span>
            <Glyph name="sliders" size={24} />
          </span>
          {t("ให้ทีมช่วยตั้งค่า")}
        </button>
        <button type="button" className="kc-tile" disabled={busy} onClick={() => setSheet("callback")}>
          <span>
            <Glyph name="phone" size={24} />
          </span>
          {t("ขอให้โทรกลับ")}
        </button>
      </div>
      <p>{busy ? t("กำลังส่ง…") : t("รูปในห้องนี้ลบเอง 48 ชม. หลังปิดเคส")}</p>
      {sheet === "order" && <OrderSheet busy={busy} onClose={() => setSheet(null)} onSend={send} />}
      {sheet && sheet !== "order" && <FormSheet key={sheet} kind={sheet} busy={busy} onClose={() => setSheet(null)} onSend={send} />}
    </div>
  );
}

type SheetProps = { busy: boolean; onClose: () => void; onSend: (json: Record<string, unknown>) => void };

function OrderSheet({ busy, onClose, onSend }: SheetProps) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    fetchRecent<{ orders: Row[]; chats?: Row[] }>("/shop/orders").then(
      (r) => setRows([...r.orders, ...(r.chats ?? [])].sort((a, b) => b.created_at - a.created_at).slice(0, 40)),
      (e) => setError(t(e.message))
    );
  }, []);
  return (
    <Sheet title={t("ส่งออเดอร์ให้แอดมินดู")} sub={t("แอดมินเห็นเลขออเดอร์ รายการ และสถานะ ไม่เห็นยอดเงินหรือข้อมูลลูกค้า")} onClose={onClose}>
      {error && (
        <div className="error" role="alert">
          {error}
        </div>
      )}
      {!rows && !error && <Loading />}
      {rows?.length === 0 && <div className="empty">{t("ยังไม่มีออเดอร์วันนี้")}</div>}
      <div className="sa-group">
        {rows?.map((o) => (
          <button key={o.id} type="button" className="sa-row" disabled={busy} onClick={() => onSend({ kind: "order", order_id: o.id })}>
            <span className="txt">
              <span className="lbl">
                #{o.code} · {o.customer_name}
              </span>
              <span className="sub">
                {STATUS_TH[o.status] ?? o.status} · {timeTH(o.created_at)}
              </span>
            </span>
          </button>
        ))}
      </div>
    </Sheet>
  );
}

const COPY: Record<Exclude<Kind, "order">, { title: string; note: string; hint: string; send: string }> = {
  problem: { title: "แจ้งปัญหา", note: "เกิดอะไรขึ้น", hint: "เช่น ออเดอร์เข้าแล้วไม่มีเสียงตั้งแต่เมื่อเช้า", send: "ส่งให้แอดมิน" },
  setup: { title: "ให้ทีมช่วยตั้งค่า", note: "อยากให้ช่วยตั้งอะไร", hint: "เช่น ตั้งค่าส่งตามระยะ หรือใส่เมนูให้", send: "ส่งคำขอ" },
  callback: { title: "ขอให้โทรกลับ", note: "เรื่องที่อยากคุย (ไม่บังคับ)", hint: "", send: "ขอให้โทรกลับ" },
};

function FormSheet({ kind, busy, onClose, onSend }: SheetProps & { kind: Exclude<Kind, "order"> }) {
  const [note, setNote] = useState("");
  const [topic, setTopic] = useState("other");
  const [phone, setPhone] = useState("");
  const [when, setWhen] = useState(TIMES[0]);
  const c = COPY[kind];
  const digits = phone.replace(/\D/g, "");
  const ready = kind === "callback" ? /^0\d{8,9}$/.test(digits) : !!note.trim();
  return (
    <Sheet
      title={t(c.title)}
      sub={kind === "setup" ? t("แอดมินจะส่งคำขอสิทธิ์ 1 ชั่วโมงมาในแชท คุณกดอนุญาตเอง แอดมินไม่เห็นพร้อมเพย์ สลิป และยอดเงิน") : undefined}
      onClose={onClose}
    >
      <form
        className="stack"
        style={{ gap: 14 }}
        onSubmit={(e) => {
          e.preventDefault();
          if (ready) onSend(kind === "callback" ? { kind, phone: digits, when, note } : { kind, note, ...(kind === "problem" ? { topic } : {}) });
        }}
      >
        {kind === "problem" && (
          <div className="ch-chips" role="group" aria-label={t("เรื่องอะไร")}>
            {SHOP_HELP.map((x) => (
              <button key={x.id} type="button" className={topic === x.id ? "on" : ""} aria-pressed={topic === x.id} onClick={() => setTopic(x.id)}>
                {t(x.title)}
              </button>
            ))}
          </div>
        )}
        {kind === "callback" && (
          <>
            <label className="field">
              {t("เบอร์โทร")}
              <input className="input" type="tel" inputMode="tel" autoComplete="tel" maxLength={14} value={phone} onChange={(e) => setPhone(e.target.value)} />
            </label>
            <div className="ch-chips" role="group" aria-label={t("สะดวกคุยตอนไหน")}>
              {TIMES.map((x) => (
                <button key={x} type="button" className={when === x ? "on" : ""} aria-pressed={when === x} onClick={() => setWhen(x)}>
                  {t(x)}
                </button>
              ))}
            </div>
          </>
        )}
        <label className="field">
          {t(c.note)}
          <textarea
            className="input"
            rows={3}
            maxLength={500}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={c.hint ? t(c.hint) : undefined}
          />
        </label>
        <button className="btn primary" disabled={busy || !ready}>
          {busy ? t("กำลังส่ง…") : t(c.send)}
        </button>
      </form>
    </Sheet>
  );
}
