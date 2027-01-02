/** แจ้งว่าแอปมีปัญหา (เจ้าของสั่ง 2 ม.ค. 2570) · ใช้ทั้งลูกค้าและร้าน · ส่งเข้าแชททีมงานเดิม หัวข้อ "แอปมีปัญหา" */
import { useEffect, useRef, useState, type FormEvent } from "react";
import { APP_PROBLEMS, appReportText } from "../../shared/help-topics.ts";
import type { ReleaseApp } from "../../shared/release.ts";
import { ErrorBox } from "@/components/ui.tsx";
import { api } from "@/lib/api.ts";
import { uploadPhoto } from "@/lib/image.ts";
import { lastPage } from "@/lib/last-page.ts";
import { toast } from "@/lib/motion.tsx";
import { t } from "@/lib/i18n.ts";
import { webVersion } from "@/lib/version.ts";

const MAX_PHOTOS = 3;
const MAX_TEXT = 500;

/** ชนิดเครื่องและเบราว์เซอร์แบบคร่าว ๆ ไม่มีข้อมูลที่บอกตัวตน */
function deviceText(app: ReleaseApp) {
  const ua = navigator.userAgent;
  const os = /iPhone/.test(ua)
    ? "iPhone"
    : /iPad/.test(ua)
      ? "iPad"
      : /Android/.test(ua)
        ? "Android"
        : /Mac OS/.test(ua)
          ? "Mac"
          : /Windows/.test(ua)
            ? "Windows"
            : "";
  const ver = /(?:iPhone OS|CPU OS|Android) ([\d_.]+)/.exec(ua)?.[1].replaceAll("_", ".") ?? "";
  const b = /Line\//.test(ua)
    ? "LINE"
    : /EdgA?\//.test(ua)
      ? "Edge"
      : /CriOS|Chrome\//.test(ua)
        ? "Chrome"
        : /FxiOS|Firefox\//.test(ua)
          ? "Firefox"
          : /Safari\//.test(ua)
            ? "Safari"
            : "";
  return [`เว็บ ${webVersion(app)}`, [os, ver].filter(Boolean).join(" "), b, `จอ ${innerWidth}×${innerHeight}`, `หน้า ${lastPage()}`].filter(Boolean).join(" · ");
}

export function AppReport({ app, sendPath, photoPath, onDone }: { app: "customer" | "shop"; sendPath: string; photoPath: string; onDone: () => void }) {
  const [kind, setKind] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [device] = useState(() => deviceText(app));
  const [withDevice, setWithDevice] = useState(true);
  const [photos, setPhotos] = useState<{ file: File; url: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** ข้อความถึงทีมแล้ว เหลือรูปที่ส่งไม่ผ่าน: กดอีกครั้งส่งเฉพาะรูป */
  const said = useRef(false);
  const file = useRef<HTMLInputElement>(null);
  const urls = useRef<string[]>([]);
  useEffect(() => () => urls.current.forEach((u) => URL.revokeObjectURL(u)), []);

  function add(list: FileList | null) {
    const picked = [...(list ?? [])]
      .filter((f) => f.type.startsWith("image/"))
      .slice(0, MAX_PHOTOS - photos.length)
      .map((f) => ({ file: f, url: URL.createObjectURL(f) }));
    urls.current.push(...picked.map((p) => p.url));
    setPhotos([...photos, ...picked]);
    if (file.current) file.current.value = "";
  }
  async function send(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (!kind) return setError(t("เลือกว่าเกิดอะไรขึ้นก่อน"));
    if (kind === "อื่น ๆ" && !text.trim()) return setError(t("เล่าเรื่องที่เกิดขึ้นสั้น ๆ"));
    setBusy(true);
    setError(null);
    let left = photos;
    try {
      if (!said.current) await api(sendPath, { method: "POST", json: { topic: "app", body: appReportText(kind, text, withDevice ? device : null) } });
      said.current = true;
      for (const p of photos) {
        await uploadPhoto(`${photoPath}?topic=app`, p.file);
        left = left.filter((x) => x !== p);
      }
      toast(t("ส่งให้ทีมงานแล้ว ตอบกลับในแชทนี้"));
      onDone();
    } catch (err: any) {
      setPhotos(left);
      setError(said.current ? t("ส่งข้อความแล้ว แต่ยังส่งรูปไม่ครบ กดส่งอีกครั้ง") : t(err.message));
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="ar" onSubmit={send} noValidate>
      <fieldset>
        <legend>{t("เกิดอะไรขึ้น")}</legend>
        <div className="ar-kinds">
          {APP_PROBLEMS.map((k) => (
            <label key={k}>
              <input type="radio" name="ar-kind" checked={kind === k} onChange={() => (setKind(k), setError(null))} />
              <span>{t(k)}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <label className="ar-field">
        <span>{kind === "อื่น ๆ" ? t("เล่าเพิ่มเติม (จำเป็น)") : t("เล่าเพิ่มเติม (ไม่บังคับ)")}</span>
        <textarea
          className="input"
          rows={3}
          maxLength={MAX_TEXT}
          value={text}
          placeholder={t("เช่น กดจ่ายเงินแล้วจอขาว")}
          onChange={(e) => setText(e.target.value)}
        />
      </label>
      <div>
        <input ref={file} type="file" accept="image/*" multiple hidden onChange={(e) => add(e.target.files)} />
        {photos.length > 0 && (
          <ul className="ar-photos" aria-label={t("รูปที่แนบ")}>
            {photos.map((p, i) => (
              <li key={p.url}>
                <img src={p.url} alt={t("รูปที่ {0}", { 0: i + 1 })} />
                <button type="button" aria-label={t("เอารูปที่ {0} ออก", { 0: i + 1 })} onClick={() => setPhotos(photos.filter((x) => x !== p))}>
                  ×
                </button>
              </li>
            ))}
          </ul>
        )}
        {photos.length < MAX_PHOTOS && (
          <button type="button" className="ar-add" onClick={() => file.current?.click()}>
            {t("แนบภาพหน้าจอ ({0}/{1})", { 0: photos.length, 1: MAX_PHOTOS })}
          </button>
        )}
      </div>
      <label className="ar-device">
        <input type="checkbox" checked={withDevice} onChange={(e) => setWithDevice(e.target.checked)} />
        <span>
          {t("แนบข้อมูลเครื่อง ช่วยให้หาสาเหตุเร็วขึ้น")}
          <small>{device}</small>
        </span>
      </label>
      <ErrorBox message={error} />
      <button type="submit" className="ar-send" disabled={busy}>
        {busy ? t("กำลังส่ง…") : t("ส่งให้ทีมงาน")}
      </button>
    </form>
  );
}
