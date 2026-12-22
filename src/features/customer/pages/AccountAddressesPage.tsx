/** ที่อยู่ที่บันทึกไว้ (สูงสุด 10 ที่): ชื่อเรียก หมุดบนแผนที่ ข้อความฝากถึงร้าน ที่ส่งประจำ · เพิ่ม/แก้ในแผ่นล่าง ลบต้องยืนยัน */
import { useCallback, useEffect, useRef, useState } from "react";
import type { LatLng } from "@shared/geo.ts";
import { api } from "@/lib/api.ts";
import { Link, navigate } from "@/app/router.tsx";
import { useSession } from "@/app/session.tsx";
import { ErrorBox, Loading } from "@/components/ui.tsx";
import { MapPicker, MapView } from "@/components/MapPicker.tsx";
import { TabBar } from "@/features/customer/components/TabBar.tsx";
import { toast } from "@/lib/motion.tsx";
import { FoldRow, useRows } from "@/lib/transitions.tsx";
import { t } from "@/lib/i18n.ts";

const PATH = "/account/addresses";

type Address = { id: string; label: string; note: string | null; lat: number; lng: number; is_default: boolean; created_at: number };
type Data = { addresses: Address[]; max: number };
/** แผ่นล่างที่เปิดอยู่: เพิ่มใหม่ / แก้ (มี id) / ยืนยันลบ */
type Sheet = { kind: "edit"; addr: Address | null } | { kind: "delete"; addr: Address };

const PIN = "M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11z";

function SubHead({ title }: { title: string }) {
  return (
    <header className="ac3-head">
      <Link href="/account" className="ac3-back">
        <svg
          width="24"
          height="24"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="m15 5-7 7 7 7" />
        </svg>
        <span>{t("บัญชี")}</span>
      </Link>
      <h1>{title}</h1>
      <span aria-hidden="true" />
    </header>
  );
}

const PinIcon = () => (
  <svg
    width="22"
    height="22"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d={PIN} />
    <circle cx="12" cy="10" r="2.3" />
  </svg>
);
const PencilIcon = () => (
  <svg
    width="20"
    height="20"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M4 20h4L19 9l-4-4L4 16z" />
  </svg>
);

export default function AccountAddressesPage() {
  const { me } = useSession();
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const signedIn = Boolean(me?.user);

  const load = useCallback(
    () =>
      api<Data>("/account/addresses")
        .then((d) => {
          setData(d);
          setError(null);
        })
        .catch((e) => setError(e.message)),
    []
  );

  useEffect(() => {
    if (me && !me.user) navigate(`/login?next=${encodeURIComponent(PATH)}`, true);
  }, [me]);
  useEffect(() => {
    if (signedIn) load();
  }, [signedIn, load]);

  const list = data?.addresses ?? [];
  const rows = useRows(list, (a) => a.id);
  if (!me?.user) return <Loading />;
  const full = !!data && list.length >= data.max;

  return (
    <div className="phone ac3 ac3-addresses">
      <SubHead title={t("ที่อยู่ที่บันทึกไว้")} />
      <div className="phone-body">
        <ErrorBox message={error} />
        {!data ? (
          !error && <Loading />
        ) : (
          <>
            {rows.length === 0 && (
              <div className="ac3-empty">
                <strong>{t("ยังไม่มีที่อยู่ที่บันทึกไว้")}</strong>
                <span className="ac3-sub">{t("บันทึกหอหรือที่เรียนไว้ ตอนสั่งให้ร้านส่งจะเลือกได้เลย ไม่ต้องปักหมุดใหม่")}</span>
              </div>
            )}
            {rows.length > 0 && (
              <div className="fold-list">
                {rows.map(({ item: a, key, leaving }) => (
                  <FoldRow key={key} leaving={leaving}>
                    <section className="ac3-card" aria-label={a.label}>
                      {a.is_default && (
                        <div className="ac3-addr-map">
                          <MapView point={{ lat: a.lat, lng: a.lng }} height={110} label={t("แผนที่ตำแหน่ง {0}", { 0: a.label })} />
                        </div>
                      )}
                      <div className="ac3-addr-row">
                        {!a.is_default && <PinIcon />}
                        <span className="ac3-addr-text">
                          <span className="ac3-addr-title">
                            <strong>{a.label}</strong>
                            {a.is_default && <span className="ac3-pill">{t("ที่ส่งประจำ")}</span>}
                          </span>
                          {a.note ? (
                            <span className="ac3-sub">{t("ฝากถึงร้าน: {0}", { 0: a.note })}</span>
                          ) : (
                            <span className="ac3-sub">{t("ไม่มีข้อความฝากถึงร้าน")}</span>
                          )}
                        </span>
                        <button
                          type="button"
                          className="ac3-icon-btn"
                          aria-label={t("แก้ไข {0}", { 0: a.label })}
                          onClick={() => setSheet({ kind: "edit", addr: a })}
                        >
                          <PencilIcon />
                        </button>
                      </div>
                    </section>
                  </FoldRow>
                ))}
              </div>
            )}
            <button
              type="button"
              className="ac3-wide-btn"
              disabled={full}
              aria-describedby={full ? "ac3-addr-full" : undefined}
              onClick={() => setSheet({ kind: "edit", addr: null })}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                <path d="M12 5v14M5 12h14" />
              </svg>
              {t("เพิ่มที่อยู่ใหม่")}
            </button>
            {full && (
              <p id="ac3-addr-full" className="ac3-foot" style={{ margin: "-6px 0 0" }}>
                {t("บันทึกได้สูงสุด {0} ที่ ลบที่อยู่ที่ไม่ใช้แล้วก่อนเพิ่มใหม่", { 0: data.max })}
              </p>
            )}
            <p className="ac3-foot">{t("ใช้กับร้านที่ส่งเองเท่านั้น ร้านเห็นที่อยู่และข้อความฝากถึงร้าน แต่ไม่เห็นเบอร์โทร ติดต่อกันผ่านแชทของออเดอร์")}</p>
          </>
        )}
      </div>
      <TabBar active="account" />
      {sheet?.kind === "edit" && (
        <EditSheet
          addr={sheet.addr}
          onClose={() => setSheet(null)}
          onSaved={(msg) => {
            setSheet(null);
            toast(msg);
            load();
          }}
          onDelete={(a) => setSheet({ kind: "delete", addr: a })}
        />
      )}
      {sheet?.kind === "delete" && (
        <DeleteSheet
          addr={sheet.addr}
          onClose={() => setSheet({ kind: "edit", addr: sheet.addr })}
          onDeleted={() => {
            setSheet(null);
            toast(t("ลบที่อยู่แล้ว"));
            load();
          }}
        />
      )}
    </div>
  );
}

/** ปิดด้วย Esc · คืนโฟกัสให้ปุ่มที่เปิด */
function useSheetKeys(onClose: () => void, busy: boolean) {
  const opener = useRef<Element | null>(document.activeElement);
  useEffect(() => {
    const back = opener.current;
    return () => {
      if (back instanceof HTMLElement && back.isConnected) back.focus();
    };
  }, []);
  return (e: React.KeyboardEvent) => {
    if (e.key === "Escape" && !busy) {
      e.stopPropagation();
      onClose();
    }
  };
}

function EditSheet({
  addr,
  onClose,
  onSaved,
  onDelete,
}: {
  addr: Address | null;
  onClose: () => void;
  onSaved: (msg: string) => void;
  onDelete: (a: Address) => void;
}) {
  const [label, setLabel] = useState(addr?.label ?? "");
  const [note, setNote] = useState(addr?.note ?? "");
  const [pin, setPin] = useState<LatLng | null>(addr ? { lat: addr.lat, lng: addr.lng } : null);
  const [isDefault, setIsDefault] = useState(addr?.is_default ?? false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const onPin = useCallback((p: LatLng) => setPin(p), []);
  const onKey = useSheetKeys(onClose, busy);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!label.trim()) return setError("ตั้งชื่อที่อยู่ก่อน เช่น หอ หรือ ที่ทำงาน");
    if (!pin) return setError("ปักหมุดตำแหน่งก่อน");
    setBusy(true);
    setError(null);
    const json = { label: label.trim(), note: note.trim(), lat: pin.lat, lng: pin.lng, is_default: isDefault };
    try {
      if (addr) await api(`/account/addresses/${addr.id}`, { method: "PATCH", json });
      else await api("/account/addresses", { method: "POST", json });
      onSaved(addr ? t("บันทึกการแก้ไขแล้ว") : t("เพิ่มที่อยู่แล้ว"));
    } catch (err: any) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <>
      <div className="sheet-backdrop" onClick={() => !busy && onClose()} aria-hidden="true" />
      <form className="sheet bottom-sheet ac3-sheet" role="dialog" aria-modal="true" aria-labelledby="ac3-addr-title" onSubmit={save} onKeyDown={onKey}>
        <span className="sheet-handle" aria-hidden="true" />
        <h2 id="ac3-addr-title">{addr ? t("แก้ไขที่อยู่") : t("เพิ่มที่อยู่ใหม่")}</h2>
        <label className="field">
          <span>{t("ชื่อเรียก")}</span>
          <input
            className="input"
            value={label}
            maxLength={40}
            required
            autoFocus
            placeholder={t("เช่น หอ 3 ห้อง 512")}
            onChange={(e) => setLabel(e.target.value)}
          />
        </label>
        <div className="stack" style={{ gap: 4 }} role="group" aria-labelledby="ac3-addr-pin">
          <span id="ac3-addr-pin" className="small" style={{ color: "var(--ink-2)", fontWeight: 600 }}>
            {t("ตำแหน่งบนแผนที่")}
          </span>
          <MapPicker value={pin} onChange={onPin} height={200} />
          {!pin && <span className="ac3-hint">{t("เลื่อนแผนที่หรือกดใช้ตำแหน่งปัจจุบันเพื่อปักหมุด")}</span>}
        </div>
        <label className="field">
          <span>{t("ฝากถึงร้าน (ไม่บังคับ)")}</span>
          <textarea
            className="input"
            rows={2}
            maxLength={160}
            value={note}
            placeholder={t("เช่น วางหน้าห้อง แล้วแชทบอก")}
            onChange={(e) => setNote(e.target.value)}
          />
        </label>
        <label className="check">
          <input type="checkbox" checked={isDefault} disabled={addr?.is_default} onChange={(e) => setIsDefault(e.target.checked)} />
          <span className="stack" style={{ gap: 0 }}>
            <span>{t("ตั้งเป็นที่ส่งประจำ")}</span>
            {addr?.is_default && <span className="ac3-hint">{t("ที่นี่เป็นที่ส่งประจำอยู่แล้ว เปลี่ยนได้โดยตั้งที่อื่นแทน")}</span>}
          </span>
        </label>
        <ErrorBox message={error} />
        <button type="submit" className="btn primary block" disabled={busy}>
          {busy ? t("กำลังบันทึก…") : addr ? t("บันทึกการแก้ไข") : t("บันทึกที่อยู่")}
        </button>
        {addr && (
          <button type="button" className="ac3-danger-link" disabled={busy} onClick={() => onDelete(addr)}>
            {t("ลบที่อยู่นี้")}
          </button>
        )}
        <button type="button" className="btn block text-muted" disabled={busy} onClick={onClose}>
          {t("ยกเลิก")}
        </button>
      </form>
    </>
  );
}

function DeleteSheet({ addr, onClose, onDeleted }: { addr: Address; onClose: () => void; onDeleted: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const onKey = useSheetKeys(onClose, busy);
  async function remove() {
    setBusy(true);
    setError(null);
    try {
      await api(`/account/addresses/${addr.id}`, { method: "DELETE" });
      onDeleted();
    } catch (e: any) {
      setError(e.message);
      setBusy(false);
    }
  }
  return (
    <>
      <div className="sheet-backdrop" onClick={() => !busy && onClose()} aria-hidden="true" />
      <div
        className="sheet bottom-sheet ac3-sheet"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="ac3-del-q"
        aria-describedby="ac3-del-d"
        onKeyDown={onKey}
      >
        <span className="sheet-handle" aria-hidden="true" />
        <h2 id="ac3-del-q">{t("ลบ “{0}”?", { 0: addr.label })}</h2>
        <span id="ac3-del-d" style={{ fontSize: 14, color: "var(--ink-2)", lineHeight: 1.6 }}>
          {addr.is_default ? t("ที่นี่เป็นที่ส่งประจำ ลบแล้วต้องเลือกที่ส่งประจำใหม่เอง ออเดอร์ที่สั่งไปแล้วไม่เปลี่ยน") : t("ออเดอร์ที่สั่งไปแล้วไม่เปลี่ยน")}
        </span>
        <ErrorBox message={error} />
        <button type="button" className="btn block xl danger-solid" disabled={busy} onClick={remove}>
          {t("ลบที่อยู่")}
        </button>
        <button type="button" className="btn block xl text-muted" disabled={busy} onClick={onClose} autoFocus>
          {t("ยกเลิก")}
        </button>
      </div>
    </>
  );
}
