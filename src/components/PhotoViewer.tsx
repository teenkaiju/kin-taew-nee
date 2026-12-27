/** รูปในแชทและสลิป: กดแล้วเด้งขึ้นมาในหน้าเดิม ไม่เปิดแท็บใหม่ (เจ้าของสั่ง 28 ธ.ค. 2569) · ใช้ทุกห้องแชททั้งสามเว็บ */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { timeTH } from "@/lib/api.ts";
import { t } from "@/lib/i18n.ts";
import { saveImageFile } from "@/lib/save-image.ts";
import { dayLabel } from "./ChatBits.tsx";

export type Photo = { src: string; alt: string; title: string; at?: number | null; note?: string };

/** หน้าต่างดูรูป + บันทึกลงเครื่อง (iPhone = แผ่นแชร์ "บันทึกรูปภาพ" · อื่น ๆ = ดาวน์โหลด) · ปิดด้วยปุ่ม Esc หรือกดนอกรูป */
function PhotoViewer({ src, alt, title, at, note, onClose }: Photo & { onClose: () => void }) {
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const box = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    box.current?.showModal();
  }, []);
  async function save() {
    setSaving(true);
    setMsg(null);
    try {
      const res = await fetch(src, { credentials: "same-origin" });
      if (!res.ok) throw new Error(String(res.status));
      const blob = await res.blob();
      const ext = blob.type.includes("png") ? "png" : blob.type.includes("jpeg") ? "jpg" : "webp";
      const name = `kintaewnee-${at ?? Math.floor(Date.now() / 1000)}.${ext}`;
      if ((await saveImageFile(new File([blob], name, { type: blob.type || "image/webp" }))) === "downloaded") setMsg(t("บันทึกรูปแล้ว"));
    } catch {
      setMsg(t("บันทึกรูปไม่สำเร็จ ลองใหม่อีกครั้ง"));
    } finally {
      setSaving(false);
    }
  }
  return (
    <dialog ref={box} className="kc-viewer" aria-label={alt} onClose={onClose} onClick={(e) => e.target === e.currentTarget && box.current?.close()}>
      <div className="in">
        <header>
          <span className="kc-head-txt">
            <strong>{title}</strong>
            {!!at && (
              <span>
                {dayLabel(at)} {timeTH(at)}
              </span>
            )}
          </span>
          <button type="button" className="kc-icon-btn" aria-label={t("ปิด")} onClick={() => box.current?.close()}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
        </header>
        <img src={src} alt={alt} />
        <footer>
          {note && <span>{note}</span>}
          <span role="status">{msg}</span>
          <button type="button" className="kc-btn" disabled={saving} onClick={save}>
            {saving ? t("กำลังบันทึก…") : t("บันทึกรูปลงเครื่อง")}
          </button>
        </footer>
      </div>
    </dialog>
  );
}

/** ปุ่มที่กดแล้วรูปเด้งขึ้นมา · children = หน้าตาของปุ่ม */
export function PhotoButton({ children, className, label, ...photo }: Photo & { children: ReactNode; className?: string; label?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={className} aria-label={label} aria-haspopup="dialog" onClick={() => setOpen(true)}>
        {children}
      </button>
      {open && <PhotoViewer {...photo} onClose={() => setOpen(false)} />}
    </>
  );
}

/** รูปในกล่องแชท: เห็นเต็มรูปทั้งแนวตั้งและแนวนอน */
export function ChatPhoto({ src, title, at, note }: Omit<Photo, "alt">) {
  return (
    <PhotoButton className="kc-photo" src={src} alt={t("รูปในแชท")} title={title} at={at} note={note} label={t("เปิดรูปในแชท")}>
      <img
        src={src}
        alt={t("รูปในแชท")}
        onLoad={(e) => {
          // ความสูงรูปรู้ตอนโหลดเสร็จ: อยู่ท้ายห้องอยู่แล้วต้องเห็นท้ายห้องเหมือนเดิม
          const img = e.currentTarget;
          const list = img.closest<HTMLElement>('[role="log"]');
          if (list && list.scrollHeight - list.scrollTop - list.clientHeight < img.offsetHeight + 160) list.scrollTop = list.scrollHeight;
        }}
      />
    </PhotoButton>
  );
}
