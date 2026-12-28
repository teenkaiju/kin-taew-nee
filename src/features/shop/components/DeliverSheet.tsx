import { useEffect, useRef, useState } from "react";
import { api, baht } from "@/lib/api.ts";
import { uploadPhoto } from "@/lib/image.ts";
import { haptic } from "@/lib/haptics.ts";
import { t } from "@/lib/i18n.ts";
import { ErrorBox } from "@/components/ui.tsx";
import { Glyph } from "@/features/shop/icons.tsx";
import type { Job } from "@/features/shop/jobs.ts";
import { Sheet } from "./Sheet.tsx";

/** ส่งถึงแล้ว: ถ่ายหรือเลือกรูปแล้วจบงานในครั้งเดียว · again = จบงานไปแล้ว ส่งรูปตามหลัง */
export function DeliverSheet({ job, again, onClose, onDone }: { job: Job; again: boolean; onClose: () => void; onDone: () => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const camera = useRef<HTMLInputElement>(null);
  const album = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!file) return setPreview(null);
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const pick = (input: HTMLInputElement) => {
    const f = input.files?.[0];
    input.value = "";
    if (!f) return;
    setError(null);
    setFile(f);
  };
  async function send(photo: File | null) {
    setBusy(true);
    setError(null);
    const path = `/shop/deliveries/${job.id}/${again ? "photo" : "done"}`;
    try {
      await (photo ? uploadPhoto(path, photo) : api(path, { method: "POST", json: {} }));
      haptic("success");
      onDone();
    } catch (e: any) {
      haptic("warning");
      setError(t(e.message));
      setBusy(false);
    }
  }

  return (
    <Sheet
      title={again ? t("ส่งรูป #{0}", { 0: job.code }) : t("ส่งถึงแล้ว #{0}", { 0: job.code })}
      sub={t("ถ่ายจุดที่วางของหรือตอนส่งให้ลูกค้า ลูกค้าจะเห็นรูปนี้")}
      onClose={onClose}
    >
      <div className="shop-deliver">
        {!again && !job.paid && (
          <span className="sa-note bad" role="note">
            <Glyph name="warn" />
            <strong>{t("ยังไม่จ่าย {0}", { 0: baht(job.total) })}</strong>
          </span>
        )}
        {preview && <img src={preview} alt={t("รูปที่จะส่ง")} />}
        <ErrorBox message={error} />
        <div className="sa-sheet-btns">
          <button className={`btn${file ? "" : " primary"}`} disabled={busy} onClick={() => camera.current?.click()}>
            <Glyph name="camera" />
            {file ? t("ถ่ายใหม่") : t("ถ่ายรูป")}
          </button>
          <button className="btn" disabled={busy} onClick={() => album.current?.click()}>
            {t("เลือกจากเครื่อง")}
          </button>
        </div>
        {file && (
          <button className="btn primary" disabled={busy} aria-busy={busy} onClick={() => send(file)}>
            {busy ? t("กำลังส่ง…") : again ? t("ส่งรูปให้ลูกค้า") : t("ส่งรูปและจบงาน")}
          </button>
        )}
        {!again && !file && (
          <button className="btn plain" disabled={busy} onClick={() => send(null)}>
            {t("จบงานโดยไม่มีรูป")}
          </button>
        )}
        <span className="small muted">{t("เห็นเฉพาะลูกค้ากับร้าน ลบเอง 24 ชม. หลังออเดอร์จบ")}</span>
        <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={(e) => pick(e.currentTarget)} />
        <input ref={album} type="file" accept="image/*" hidden onChange={(e) => pick(e.currentTarget)} />
      </div>
    </Sheet>
  );
}
