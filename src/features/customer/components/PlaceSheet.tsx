/** แตะ "สั่งจาก" → ตั้งชื่อที่นี่ (บันทึกเป็นที่อยู่ส่ง) · ที่ที่เคยบันทึก แก้ชื่อเดิม ไม่สร้างซ้ำ */
import { useCallback, useEffect, useRef, useState } from "react";
import type { LatLng } from "@shared/geo.ts";
import { Link } from "@/app/router.tsx";
import { useSession } from "@/app/session.tsx";
import { MapPicker } from "@/components/MapPicker.tsx";
import { ErrorBox } from "@/components/ui.tsx";
import { api } from "@/lib/api.ts";
import { t } from "@/lib/i18n.ts";
import { toast } from "@/lib/motion.tsx";
import { refreshSpot, type Spot } from "@/lib/spot-name.ts";

export function PlaceSheet({ loc, spot, askLoc, onClose }: { loc: LatLng | null; spot: Spot; askLoc: () => Promise<void>; onClose: () => void }) {
  const { me } = useSession();
  const saved = spot.saved;
  const [name, setName] = useState(saved?.label ?? spot.place ?? "");
  const [note, setNote] = useState(saved?.note ?? "");
  const [pin, setPin] = useState<LatLng | null>(saved ? { lat: saved.lat, lng: saved.lng } : loc);
  const [busy, setBusy] = useState<"save" | "find" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const onPin = useCallback((p: LatLng) => setPin(p), []);
  const box = useRef<HTMLFormElement>(null);
  useEffect(() => {
    const back = document.activeElement as HTMLElement | null;
    box.current?.focus();
    return () => back?.focus?.();
  }, []);
  // หาตำแหน่งได้หลังเปิดแผ่น
  const had = useRef(!!pin);
  useEffect(() => {
    if (loc && !had.current) {
      had.current = true;
      setPin(loc);
    }
  }, [loc]);
  const names = [...new Set([...spot.near, t("หอ"), t("บ้าน"), t("ที่ทำงาน")])].filter((n) => n !== name.trim()).slice(0, 6);

  async function find() {
    setBusy("find");
    setError(null);
    had.current = false;
    await askLoc().catch((e: Error) => setError(e.message));
    setBusy(null);
  }
  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return setError(t("ตั้งชื่อที่นี่ก่อน"));
    if (!pin) return setError(t("ปักหมุดตำแหน่งก่อน"));
    setBusy("save");
    setError(null);
    const json = { label: name.trim(), note: note.trim(), lat: pin.lat, lng: pin.lng };
    try {
      await (saved ? api(`/account/addresses/${saved.id}`, { method: "PATCH", json }) : api("/account/addresses", { method: "POST", json }));
      refreshSpot();
      toast(t("บันทึก {0} แล้ว", { 0: name.trim() }));
      onClose();
    } catch (err: any) {
      setError(err.message);
      setBusy(null);
    }
  }
  return (
    <>
      <div className="sheet-backdrop" onClick={() => !busy && onClose()} aria-hidden="true" />
      <form
        ref={box}
        tabIndex={-1}
        className="sheet bottom-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="place-title"
        onSubmit={save}
        onKeyDown={(e) => {
          if (e.key !== "Escape" || busy) return;
          e.stopPropagation();
          onClose();
        }}
      >
        <span className="sheet-handle" aria-hidden="true" />
        <h2 id="place-title">{saved ? t("แก้ชื่อที่นี่") : t("ที่นี่คือที่ไหน")}</h2>
        {!me?.user ? (
          <>
            <span className="muted">{t("เข้าสู่ระบบเพื่อตั้งชื่อและบันทึกที่นี่ไว้สั่งครั้งหน้า")}</span>
            <Link href="/login?next=%2F" className="btn primary block">
              {t("เข้าสู่ระบบ")}
            </Link>
          </>
        ) : (
          <>
            <label className="field">
              {t("ชื่อที่นี่")}
              <input className="input" value={name} maxLength={40} placeholder={t("เช่น หอ 3 ห้อง 512")} onChange={(e) => setName(e.target.value)} />
            </label>
            {names.length > 0 && (
              <div className="near-names" role="group" aria-label={t("ชื่อที่เลือกได้")}>
                {names.map((n) => (
                  <button key={n} type="button" className="addr-chip" onClick={() => setName(n)}>
                    {n}
                  </button>
                ))}
              </div>
            )}
            <label className="field">
              {t("ชั้น ห้อง หรือจุดสังเกต")}
              <input className="input" value={note} maxLength={160} placeholder={t("ไม่บังคับ")} onChange={(e) => setNote(e.target.value)} />
            </label>
            {/* ตำแหน่งใหม่ = เปิดแผนที่ใหม่ที่จุดนั้น */}
            <MapPicker key={loc ? `${loc.lat},${loc.lng}` : "none"} value={pin} onChange={onPin} onName={setName} height={210} />
            <ErrorBox message={error} />
            <button type="submit" className="btn primary block" disabled={!!busy || !pin}>
              {busy === "save" ? t("กำลังบันทึก…") : saved ? t("บันทึกการแก้ไข") : t("บันทึกที่นี่")}
            </button>
          </>
        )}
        <button type="button" className="btn block" disabled={!!busy} onClick={find}>
          {busy === "find" ? t("กำลังหาตำแหน่ง…") : t("หาตำแหน่งใหม่")}
        </button>
        {!me?.user && <ErrorBox message={error} />}
        <button type="button" className="btn block text-muted" disabled={!!busy} onClick={onClose}>
          {t("ปิด")}
        </button>
      </form>
    </>
  );
}
