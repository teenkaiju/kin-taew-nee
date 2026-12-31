/** ร้านใส่ข้อความของลูกค้าเป็นหมายเหตุในออเดอร์ (#213 แคนวาส "ฟีเจอร์แชทเพิ่ม 4 อย่าง") · แตะบรรทัดในแชท = แก้หรือลบ */
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import type { MenuItem } from "@/components/MessageMenu.tsx";
import { api } from "@/lib/api.ts";
import { haptic } from "@/lib/haptics.ts";
import { t } from "@/lib/i18n.ts";
import { toast } from "@/lib/motion.tsx";

type Item = { id: string; name: string; qty: number; options_text: string | null };
type Data = { code: string; open: boolean; items: Item[]; notes: { id: string; item_id: string | null; body: string }[] };
/** from = ข้อความที่จะใส่ · note = หมายเหตุที่ใส่ไว้แล้ว */
type Start = { from?: { id: string; body: string }; note?: string };
type Said = { id: string; body: string; kind?: string; mine: boolean };

/** ตรงกับเซิร์ฟเวอร์ (NOTE_MAX) */
const MAX = 140;
const nameOf = (i: Item) => [i.name, i.options_text].filter(Boolean).join(" ");
const itemName = (d: Data, id: string | null) => {
  const i = d.items.find((x) => x.id === id);
  return i ? nameOf(i) : t("ทั้งออเดอร์");
};

/** ปิดครัวแล้ว: ให้ตอบลูกค้าแทน */
function TooLate({ onReply }: { onReply?: () => void }) {
  return (
    <>
      <h2 id="kc-note-h">{t("ใส่ในออเดอร์ไม่ได้แล้ว")}</h2>
      <p>{t("ตอบลูกค้าในแชทแทน")}</p>
      {onReply && (
        <button type="button" className="full" onClick={onReply}>
          {t("ตอบกลับ")}
        </button>
      )}
    </>
  );
}

function Form({
  d,
  start,
  busy,
  onSave,
  onCharge,
}: {
  d: Data;
  start: { item: string | null; body: string; id?: string };
  busy: boolean;
  onSave: (item: string | null, body: string) => void;
  /** ลูกค้าขอของเพิ่ม: ไปหน้าส่ง QR พร้อมข้อความนี้ */
  onCharge?: (note: string) => void;
}) {
  const [item, setItem] = useState(start.item);
  const [body, setBody] = useState(start.body);
  const pick = (id: string | null, name: string, qty?: number) => (
    <label key={id ?? "all"} className="opt">
      <input type="radio" name="kc-note-item" checked={item === id} onChange={() => setItem(id)} />
      <span className="n">{name}</span>
      {qty != null && <span className="q">×{qty}</span>}
    </label>
  );
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (body.trim() && !busy) onSave(item, body.trim());
      }}
    >
      <h2 id="kc-note-h">{start.id ? t("แก้หมายเหตุ") : t("ใส่ในออเดอร์ #{0}", { 0: d.code })}</h2>
      {start.id ? (
        <p>{itemName(d, start.item)}</p>
      ) : (
        <fieldset>
          <legend className="sr-only">{t("เป็นของรายการไหน")}</legend>
          {d.items.map((i) => pick(i.id, nameOf(i), i.qty))}
          {pick(null, t("ทั้งออเดอร์"))}
        </fieldset>
      )}
      <label className="fld">
        <b>{t("หมายเหตุถึงครัว")}</b>
        <input className="input" value={body} maxLength={MAX} onChange={(e) => setBody(e.target.value)} />
        <small>{onCharge ? t("หมายเหตุไม่เปลี่ยนราคา ของที่คิดเงินเพิ่ม ให้ส่ง QR เก็บเงินเพิ่มแทน") : t("หมายเหตุไม่เปลี่ยนราคา")}</small>
      </label>
      {onCharge ? (
        <div className="two">
          <button type="submit" disabled={busy || !body.trim()}>
            {t("ใส่ฟรี")}
          </button>
          <button type="button" className="main" onClick={() => onCharge(body.trim())}>
            {t("เก็บเงินเพิ่ม")}
          </button>
        </div>
      ) : (
        <button type="submit" className="full main" disabled={busy || !body.trim()}>
          {start.id ? t("บันทึก") : t("ใส่ในออเดอร์")}
        </button>
      )}
    </form>
  );
}

function Sheet({
  orderId,
  start,
  onReply,
  onSaved,
  onCharge,
  onClose,
}: {
  orderId: string;
  start: Start;
  onReply: (id: string) => void;
  onSaved: () => void;
  onCharge?: (note: string) => void;
  onClose: () => void;
}) {
  const box = useRef<HTMLDialogElement>(null);
  const [d, setD] = useState<Data | null>(null);
  const [edit, setEdit] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const path = `/orders/${orderId}/notes`;
  const load = () => api<Data>(path).then(setD, (e) => setErr(t(e.message)));
  useLayoutEffect(() => box.current?.showModal(), []);
  useEffect(() => void load(), []);
  const close = () => box.current?.close();

  async function save(method: "POST" | "PATCH" | "DELETE", to: string, json?: unknown) {
    setBusy(true);
    setErr("");
    try {
      await api(to, { method, json });
      haptic("success");
      toast(method === "DELETE" ? t("ลบหมายเหตุแล้ว") : t("ใส่ในออเดอร์แล้ว"));
      onSaved();
      close();
    } catch (e: any) {
      haptic("warning");
      setErr(t(e.message));
      // ครัวทำเสร็จไปแล้ว หรือมีคนในร้านลบไปก่อน: ให้เห็นของล่าสุด
      if (e.status === 409 || e.status === 404) await load();
    } finally {
      setBusy(false);
    }
  }

  const note = start.note ? d?.notes.find((n) => n.id === start.note) : undefined;
  let body: ReactNode = <div className="kc-sk" style={{ width: "60%" }} aria-hidden="true" />;
  if (d && start.note && !note) body = <h2 id="kc-note-h">{t("หมายเหตุนี้ถูกลบไปแล้ว")}</h2>;
  else if (d && !d.open) body = <TooLate onReply={start.from && (() => (close(), onReply(start.from!.id)))} />;
  else if (d && note && !edit)
    body = (
      <>
        <h2 id="kc-note-h">{note.body}</h2>
        <p>{itemName(d, note.item_id)}</p>
        <div className="two">
          <button type="button" disabled={busy} onClick={() => setEdit(true)}>
            {t("แก้")}
          </button>
          <button type="button" className="bad" disabled={busy} onClick={() => void save("DELETE", `${path}/${note.id}`)}>
            {t("ลบออก")}
          </button>
        </div>
      </>
    );
  else if (d && note)
    body = (
      <Form
        d={d}
        start={{ item: note.item_id, body: note.body, id: note.id }}
        busy={busy}
        onSave={(_, b) => void save("PATCH", `${path}/${note.id}`, { body: b })}
      />
    );
  else if (d) {
    const said = (start.from?.body ?? "").replace(/\s+/g, " ").trim().slice(0, MAX);
    // ลูกค้าพิมพ์ชื่อเมนูมาด้วย: เลือกให้เลย · ไม่มี = รายการแรก
    const item = d.items.find((i) => said.includes(i.name)) ?? d.items[0];
    // ลูกค้าขอเพิ่มของ: ให้เลือกว่าใส่ฟรีหรือเก็บเงินเพิ่ม
    const charge = onCharge && said.includes("เพิ่ม") ? (n: string) => (close(), onCharge(n)) : undefined;
    body = (
      <Form
        d={d}
        start={{ item: item?.id ?? null, body: said }}
        busy={busy}
        onSave={(i, b) => void save("POST", path, { item_id: i, body: b })}
        onCharge={charge}
      />
    );
  }
  return (
    <dialog ref={box} className="kc-ask kc-note" aria-labelledby="kc-note-h" onClose={onClose} onClick={(e) => e.target === box.current && close()}>
      <div className="in">
        {body}
        {err && (
          <p className="kc-err" role="alert">
            {err}
          </p>
        )}
        {(err || (d && (!d.open || (start.note && !note)))) && (
          <button type="button" className="full" onClick={close}>
            {t("ปิด")}
          </button>
        )}
      </div>
    </dialog>
  );
}

/** ห้องแชทฝั่งร้าน (คนส่งใส่ไม่ได้): รายการในเมนูกดค้าง และหน้าใส่ แก้ ลบ */
export function useOrderNotes({ orderId, on, reload, onCharge }: { orderId: string; on: boolean; reload: () => void; onCharge?: (note: string) => void }) {
  const [start, setStart] = useState<Start | null>(null);
  const menu = (m: Said): MenuItem[] =>
    on && !m.mine && (m.kind ?? "text") === "text" ? [{ icon: "note", label: t("ใส่ในออเดอร์"), run: () => setStart({ from: { id: m.id, body: m.body } }) }] : [];
  return {
    menu,
    edit: on ? (note: string) => setStart({ note }) : undefined,
    layer: (onReply: (id: string) => void): ReactNode =>
      start && <Sheet orderId={orderId} start={start} onReply={onReply} onSaved={reload} onCharge={onCharge} onClose={() => setStart(null)} />,
  };
}
