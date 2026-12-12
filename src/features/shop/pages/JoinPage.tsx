import { useState, type FormEvent } from "react";
import { api } from "@/lib/api.ts";
import { navigate } from "@/app/router.tsx";
import { useSession } from "@/app/session.tsx";
import { ErrorBox } from "@/components/ui.tsx";
import { t } from "@/lib/i18n.ts";
import { BackIcon, CheckIcon, XCircleIcon, XIcon } from "@/features/shop/icons.tsx";
import { thumbUrl } from "@/lib/thumb.ts";

export const ROLE_LABEL = { owner: "เจ้าของ", front: "หน้าร้าน/ครัว", delivery: "พนักงานส่ง" } as const;
export const ROLE_CAN: Record<"front" | "delivery", string[]> = {
  front: ["ดูและอัปเดตออเดอร์", "กดเมนูหมด", "ตอบแชทลูกค้า"],
  delivery: ["เห็นเฉพาะออเดอร์ที่ร้านมอบให้", "แผนที่ เบอร์ลูกค้า", "กดออกไปส่ง / ส่งถึงแล้ว"],
};

type Preview = { shop: { name: string; image_url: string | null }; role: "front" | "delivery"; expires_at: number };

/** พนักงานใส่รหัสเชิญ 6 ตัว → ดูว่าเป็นร้านไหน สิทธิ์อะไร → กดเข้าร่วม */
export default function JoinPage({ onJoined }: { onJoined: () => void }) {
  const { me, reload } = useSession();
  const [code, setCode] = useState(() => new URLSearchParams(location.search).get("code") ?? "");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const clean = code
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 6);

  async function check(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      setPreview(await api<Preview>("/staff/preview", { method: "POST", json: { code: clean } }));
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function join() {
    setBusy(true);
    setError(null);
    try {
      await api("/staff/join", { method: "POST", json: { code: clean } });
      await reload();
      onJoined();
      navigate("/shop", true);
    } catch (err: any) {
      setError(err.message);
      setPreview(null);
    } finally {
      setBusy(false);
    }
  }

  const head = (
    <div className="shop-m-head">
      <button type="button" className="icon-btn shop-back" aria-label={t("ย้อนกลับ")} onClick={() => (history.length > 1 ? history.back() : navigate("/shop"))}>
        <BackIcon />
      </button>
      <h1>{t("เข้าร่วมร้าน")}</h1>
    </div>
  );

  if (me?.shop || me?.staff)
    return (
      <div className="phone shop-join">
        {head}
        <div className="shop-join-body">
          <p className="muted" style={{ margin: 0 }}>
            {me.shop ? t("บัญชีนี้เป็นเจ้าของร้านอยู่แล้ว ใช้บัญชีอื่นเข้าร่วมเป็นพนักงาน") : t("คุณเป็นพนักงานร้าน {0} อยู่ ออกจากร้านเดิมก่อนในหน้า เพิ่มเติม", { 0: me.staff!.name })}
          </p>
        </div>
        <div className="shop-entry-foot">
          <button className="btn primary block shop-big-btn" onClick={() => navigate("/shop")}>
            {t("ไปหน้าร้าน")}
          </button>
        </div>
      </div>
    );

  return (
    <div className="phone shop-join">
      {head}
      {!preview ? (
        <form className="shop-join-form" onSubmit={check}>
          <div className="shop-join-body">
            <span className="shop-entry-lead">{t("ใส่รหัสเชิญ 6 ตัวที่เจ้าของร้านส่งให้")}</span>
            <label className="shop-code-field">
              {t("รหัสเชิญ")}
              <span className="shop-code">
                <input
                  className="shop-code-input"
                  value={clean}
                  onChange={(e) => setCode(e.target.value)}
                  autoCapitalize="characters"
                  autoComplete="one-time-code"
                  spellCheck={false}
                  maxLength={8}
                  required
                  aria-invalid={!!error}
                  aria-describedby={error ? "join-error" : undefined}
                />
                {Array.from({ length: 6 }, (_, i) => (
                  <span key={i} className={`box${error ? " bad" : clean.length === i ? " cur" : ""}`} aria-hidden="true">
                    {clean[i] ?? ""}
                  </span>
                ))}
              </span>
            </label>
            {error && (
              <div className="shop-err-box" id="join-error" role="alert">
                <XCircleIcon />
                <span className="stack" style={{ gap: 2 }}>
                  <strong>{t("ใช้รหัสนี้ไม่ได้")}</strong>
                  <span>{t(error)}</span>
                </span>
              </div>
            )}
            <span className="small muted">{t("รหัสใช้ได้ 48 ชั่วโมง และครั้งเดียว")}</span>
          </div>
          <div className="shop-entry-foot">
            <button className="btn primary block shop-big-btn" disabled={busy || clean.length !== 6}>
              {busy ? t("กำลังตรวจ…") : t("ตรวจรหัส")}
            </button>
            <span className="small muted" style={{ textAlign: "center" }}>
              {t("ไม่มีรหัส? ขอจากเจ้าของร้าน (เมนูพนักงานและรหัสเชิญ)")}
            </span>
          </div>
        </form>
      ) : (
        <>
          <div className="shop-join-body">
            <span className="shop-entry-lead">{t("ใส่รหัสเชิญที่เจ้าของร้านส่งให้")}</span>
            <label className="field">
              {t("รหัสเชิญ 6 ตัว")}
              <input className="input invite-input" value={clean} readOnly />
            </label>
            <ErrorBox message={error} />
            <div className="shop-join-card">
              <div className="row" style={{ gap: 12 }}>
                {preview.shop.image_url ? (
                  <img src={thumbUrl(preview.shop.image_url)!} alt="" width={52} height={52} className="thumb" />
                ) : (
                  <span className="thumb ph">{t("รูปร้าน")}</span>
                )}
                <span className="stack" style={{ gap: 0 }}>
                  <strong style={{ fontSize: 16 }}>{preview.shop.name}</strong>
                  <span className="small price">
                    {t("ชวนคุณเป็น")} {t(preview.role === "front" ? "พนักงานหน้าร้าน/ครัว" : "พนักงานส่ง")}
                  </span>
                </span>
              </div>
              <ul className="shop-can">
                {ROLE_CAN[preview.role].map((x) => (
                  <li key={x}>
                    <CheckIcon className="ok" />
                    {t(x)}
                  </li>
                ))}
                <li>
                  <XIcon className="no" />
                  {t("ไม่เห็นยอดเงิน พร้อมเพย์ หรือ Token")}
                </li>
              </ul>
            </div>
            <span className="small muted">{t("เจ้าของร้านเปลี่ยนสิทธิ์หรือเอาคุณออกจากร้านได้ทุกเมื่อ")}</span>
          </div>
          <div className="shop-entry-foot">
            <button className="btn primary block shop-big-btn" disabled={busy} onClick={join}>
              {t("เข้าร่วม {0}", { 0: preview.shop.name })}
            </button>
            <button className="btn block shop-big-btn shop-text-btn" disabled={busy} onClick={() => setPreview(null)}>
              {t("ไม่ใช่ร้านนี้")}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
