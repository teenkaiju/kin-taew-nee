import { useState, type FormEvent } from "react";
import { api } from "@/lib/api.ts";
import { navigate } from "@/app/router.tsx";
import { useSession } from "@/app/session.tsx";
import { ErrorBox } from "@/components/ui.tsx";
import { t } from "@/lib/i18n.ts";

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

  if (me?.shop || me?.staff)
    return (
      <div className="phone" style={{ padding: 24, gap: 12 }}>
        <h1>{t("เข้าร่วมร้าน")}</h1>
        <p className="muted">
          {me.shop ? t("บัญชีนี้เป็นเจ้าของร้านอยู่แล้ว ใช้บัญชีอื่นเข้าร่วมเป็นพนักงาน") : t("คุณเป็นพนักงานร้าน {0} อยู่ ออกจากร้านเดิมก่อนในหน้า เพิ่มเติม", { 0: me.staff!.name })}
        </p>
        <button className="btn" onClick={() => navigate("/shop")}>
          {t("ไปหน้าร้าน")}
        </button>
      </div>
    );

  return (
    <div className="phone" style={{ padding: 24, gap: 16 }}>
      <h1>{t("เข้าร่วมร้าน")}</h1>
      <p className="muted" style={{ margin: 0 }}>
        {t("ใส่รหัสเชิญ 6 ตัวที่เจ้าของร้านส่งให้ · รหัสใช้ได้ 48 ชั่วโมง และครั้งเดียว")}
      </p>
      <ErrorBox message={error} />
      {!preview ? (
        <form className="stack" onSubmit={check}>
          <label className="field">
            {t("รหัสเชิญ 6 ตัว")}
            <input
              className="input invite-input"
              value={clean}
              onChange={(e) => setCode(e.target.value)}
              autoCapitalize="characters"
              autoComplete="off"
              spellCheck={false}
              maxLength={8}
              required
            />
          </label>
          <button className="btn primary block" disabled={busy || clean.length !== 6}>
            {busy ? t("กำลังตรวจ…") : t("ตรวจรหัส")}
          </button>
          <span className="small muted">{t("ไม่มีรหัส? ขอจากเจ้าของร้าน (เมนูพนักงานและรหัสเชิญ)")}</span>
        </form>
      ) : (
        <div className="card stack" style={{ gap: 10 }}>
          <div className="row" style={{ gap: 12 }}>
            {preview.shop.image_url ? (
              <img src={preview.shop.image_url} alt="" width={56} height={56} style={{ borderRadius: 12, objectFit: "cover" }} />
            ) : (
              <span className="avatar-ph" aria-hidden="true" />
            )}
            <span className="stack" style={{ gap: 2 }}>
              <strong>{preview.shop.name}</strong>
              <span className="small muted">
                {t("ชวนคุณเป็น")} <b>{t(preview.role === "front" ? "พนักงานหน้าร้าน/ครัว" : "พนักงานส่ง")}</b>
              </span>
            </span>
          </div>
          <ul className="stack small" style={{ gap: 4, margin: 0, paddingLeft: 18 }}>
            {ROLE_CAN[preview.role].map((x) => (
              <li key={x}>{t(x)}</li>
            ))}
            <li className="muted">{t("ไม่เห็นยอดเงิน พร้อมเพย์ หรือ Token")}</li>
          </ul>
          <p className="small muted" style={{ margin: 0 }}>
            {t("เจ้าของร้านเปลี่ยนสิทธิ์หรือเอาคุณออกจากร้านได้ทุกเมื่อ")}
          </p>
          <button className="btn primary block" disabled={busy} onClick={join}>
            {t("เข้าร่วม {0}", { 0: preview.shop.name })}
          </button>
          <button className="btn block" disabled={busy} onClick={() => setPreview(null)}>
            {t("ไม่ใช่ร้านนี้")}
          </button>
        </div>
      )}
    </div>
  );
}
