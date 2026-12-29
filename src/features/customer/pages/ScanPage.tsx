/** สแกน QR ของร้านจากในเว็บ: เจอแล้วเปิดเมนูและใส่เลขโต๊ะให้ · ลิงก์ที่ไม่ใช่ของเราไม่เปิด (shared/table.ts parseShopQr) */
import { useEffect, useRef, useState } from "react";
import { navigate } from "@/app/router.tsx";
import { qrReader } from "@/lib/qr-reader.ts";
import { t } from "@/lib/i18n.ts";
import { parseShopQr } from "@shared/table.ts";
import { PhIcon } from "@/features/customer/phone/kit.tsx";

const NOT_OURS = "QR นี้ไม่ใช่ของร้านในกินแถวนี้ จึงไม่เปิดให้";

export default function ScanPage() {
  const video = useRef<HTMLVideoElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const [state, setState] = useState<"wait" | "on" | "denied" | "none">("wait");
  const [note, setNote] = useState<string | null>(null);
  const [round, setRound] = useState(0);

  /** true = ใช้ได้ กำลังเปิดหน้าร้าน */
  function use(text: string): boolean {
    const hit = parseShopQr(text, location.origin);
    if (!hit) {
      setNote(t(NOT_OURS));
      return false;
    }
    navigator.vibrate?.(40);
    navigate(`/s/${encodeURIComponent(hit.shopId)}?${hit.table ? `table=${encodeURIComponent(hit.table)}` : "qr=1"}`, true);
    return true;
  }

  useEffect(() => {
    let live = true;
    let timer = 0;
    let stream: MediaStream | null = null;
    const stop = () => stream?.getTracks().forEach((x) => x.stop());
    if (!navigator.mediaDevices?.getUserMedia) return setState("none");
    setState("wait");
    Promise.all([
      navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 } }, audio: false }),
      qrReader(),
    ]).then(
      async ([s, read]) => {
        stream = s;
        const v = video.current;
        if (!live || !v) return stop();
        v.srcObject = s;
        await v.play().catch(() => {});
        if (!live) return;
        setState("on");
        const look = async () => {
          if (!live) return;
          const text = document.visibilityState === "visible" ? await read(v).catch(() => null) : null;
          if (live && text && use(text)) return;
          timer = window.setTimeout(look, 160);
        };
        void look();
      },
      (e: DOMException) => live && setState(e?.name === "NotAllowedError" || e?.name === "SecurityError" ? "denied" : "none")
    );
    return () => {
      live = false;
      clearTimeout(timer);
      stop();
    };
  }, [round]);

  // บอกว่าไม่ใช่ QR ของเราแล้วกลับไปสแกนต่อ
  useEffect(() => {
    if (!note) return;
    const id = setTimeout(() => setNote(null), 4000);
    return () => clearTimeout(id);
  }, [note]);

  async function fromPhoto(f: File | undefined) {
    if (!f) return;
    try {
      const text = await (await qrReader())(await createImageBitmap(f));
      if (text) use(text);
      else setNote(t("ไม่เจอ QR ในรูปนี้ ลองรูปที่ชัดกว่า"));
    } catch {
      setNote(t("เปิดรูปนี้ไม่ได้"));
    }
  }

  return (
    <div className="ph-scan">
      <video ref={video} playsInline muted aria-hidden="true" />
      <header>
        <button type="button" className="ph-round solid" aria-label={t("ปิด")} onClick={() => (history.length > 1 ? history.back() : navigate("/"))}>
          <PhIcon name="close" size={22} />
        </button>
        <h1>{t("สแกน QR ของร้าน")}</h1>
        <button type="button" className="ph-round solid" aria-label={t("เลือกจากรูป")} onClick={() => file.current?.click()}>
          <PhIcon name="photo" size={22} />
        </button>
        <input ref={file} type="file" accept="image/*" hidden onChange={(e) => (fromPhoto(e.target.files?.[0]), (e.target.value = ""))} />
      </header>
      {state === "denied" || state === "none" ? (
        <div className="off">
          <strong>{state === "denied" ? t("ยังไม่ได้ให้ใช้กล้อง") : t("เปิดกล้องไม่ได้")}</strong>
          <p>{state === "denied" ? t("เปิดสิทธิ์กล้องของเว็บนี้ในตั้งค่าเบราว์เซอร์ หรือใช้แอปกล้องของเครื่องส่อง QR แทน") : t("ใช้แอปกล้องของเครื่องส่อง QR แทน หรือเลือกรูปที่มี QR")}</p>
          <button type="button" className="ph-btn" onClick={() => setRound((n) => n + 1)}>
            {t("ลองใหม่")}
          </button>
        </div>
      ) : (
        <>
          <span className="frame" aria-hidden="true" />
          <p className="tip">
            <strong>{state === "wait" ? t("กำลังเปิดกล้อง") : t("วาง QR ให้อยู่ในกรอบ")}</strong>
            <span>{t("เจอแล้วเปิดเมนูให้เอง ถ้าเป็น QR บนโต๊ะจะใส่เลขโต๊ะให้ด้วย")}</span>
          </p>
        </>
      )}
      <p className={`foot${note ? " bad" : ""}`} role="status">
        <PhIcon name="warn" size={20} />
        {note ?? t("ถ้าไม่ใช่ QR ของกินแถวนี้ จะไม่เปิดให้")}
      </p>
    </div>
  );
}
