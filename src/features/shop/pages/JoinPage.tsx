import { useState, type FormEvent } from "react";
import { api } from "@/lib/api.ts";
import { navigate } from "@/app/router.tsx";
import { useSession } from "@/app/session.tsx";
import { t } from "@/lib/i18n.ts";
import { AuthAlert, AuthButton, AuthFoot, AuthHead, AuthNote, AuthStage, CodeBoxes, Ic } from "@/features/auth/kit/AuthKit.tsx";
import { AuthDone, IC, IcBox } from "@/features/auth/kit/AuthParts.tsx";
import { thumbUrl } from "@/lib/thumb.ts";

export const ROLE_LABEL = { owner: "เจ้าของ", front: "หน้าร้าน/ครัว", delivery: "พนักงานส่ง" } as const;
export const ROLE_CAN: Record<"front" | "delivery", string[]> = {
  front: ["ดูและอัปเดตออเดอร์", "กดเมนูหมด", "ตอบแชทลูกค้า"],
  delivery: ["เห็นเฉพาะออเดอร์ที่ร้านมอบให้", "แผนที่ และโทรหาลูกค้าตอนกำลังส่ง", "กดออกไปส่ง / ส่งถึงแล้ว"],
};

type Preview = { shop: { name: string; image_url: string | null }; role: "front" | "delivery"; expires_at: number };

/** พนักงานใส่รหัสเชิญ 6 ตัว → ดูว่าเป็นร้านไหน สิทธิ์อะไร → กดเข้าร่วม */
export default function JoinPage({ onJoined }: { onJoined: () => void }) {
  const { me, reload } = useSession();
  const [code, setCode] = useState(() => new URLSearchParams(location.search).get("code") ?? "");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [joined, setJoined] = useState(false);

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
      // ขึ้นหน้า "เข้าร่วมแล้ว" ก่อน แล้วค่อยโหลดบัญชีใหม่ตอนกดไปต่อ
      setJoined(true);
    } catch (err: any) {
      setError(err.message);
      setPreview(null);
    } finally {
      setBusy(false);
    }
  }

  const leave = () => (history.length > 1 ? history.back() : navigate("/shop"));
  const names: [string, string, string] = [t("รหัสเชิญ"), t("ดูร้าน"), t("เข้าร่วม")];

  if (joined && preview)
    return (
      <AuthDone
        brand="shop"
        title={t("เข้าร่วมร้านแล้ว")}
        sub={preview.shop.name}
        button={preview.role === "delivery" ? t("ไปหน้างานส่ง") : t("ไปหน้าออเดอร์")}
        busy={busy}
        onGo={async () => {
          setBusy(true);
          await reload();
          onJoined();
          navigate("/shop", true);
        }}
      />
    );
  if (me?.shop || me?.staff)
    return (
      <AuthStage brand="shop">
        <AuthHead
          title={t("เข้าร่วมร้าน")}
          sub={me.shop ? t("บัญชีนี้เป็นเจ้าของร้านอยู่แล้ว ใช้บัญชีอื่นเข้าร่วมเป็นพนักงาน") : t("คุณเป็นพนักงานร้าน {0} อยู่ ออกจากร้านเดิมก่อนในหน้า เพิ่มเติม", { 0: me.staff!.name })}
          onBack={leave}
        />
        <AuthFoot>
          <AuthButton onClick={() => navigate("/shop")}>{t("ไปหน้าร้าน")}</AuthButton>
        </AuthFoot>
      </AuthStage>
    );
  if (!preview)
    return (
      <AuthStage key="code" brand="shop" steps={{ names, now: 1 }} mood={error ? "error" : "idle"}>
        <AuthHead title={t("ใส่รหัสเชิญ")} sub={t("รหัส 6 ตัวที่เจ้าของร้านส่งให้")} step={1} onBack={leave} />
        <form className="ak-form" onSubmit={check}>
          <CodeBoxes kind="letters" label={t("รหัสเชิญ 6 ตัว")} value={clean} onChange={setCode} autoFocus />
          {error && <AuthAlert>{t(error)}</AuthAlert>}
          <AuthNote icon={<Ic d={IC.key} />}>{t("รหัสใช้ได้ 48 ชั่วโมง และใช้ได้ครั้งเดียว ถ้าไม่มี ขอจากเจ้าของร้านที่เมนูพนักงาน")}</AuthNote>
          <AuthFoot>
            <AuthButton type="submit" busy={busy} disabled={clean.length !== 6}>
              {t("ตรวจรหัส")}
            </AuthButton>
          </AuthFoot>
        </form>
      </AuthStage>
    );
  const drop = () => {
    setPreview(null);
    setError(null);
  };
  return (
    <AuthStage key="look" brand="shop" steps={{ names, now: 2 }} mood={error ? "error" : "idle"}>
      <AuthHead title={t("ร้านนี้ใช่ไหม")} sub={t("ดูร้านและสิ่งที่คุณทำได้ก่อนเข้าร่วม")} step={2} onBack={drop} />
      <div className="ak-shop">
        {preview.shop.image_url ? <img src={thumbUrl(preview.shop.image_url)!} alt="" width={60} height={60} /> : <IcBox d={IC.store} size={28} />}
        <span>
          <strong>{preview.shop.name}</strong>
          {t("ชวนคุณเป็น")}
          {t(preview.role === "front" ? "พนักงานหน้าร้าน/ครัว" : "พนักงานส่ง")}
        </span>
      </div>
      <ul className="ak-can">
        {ROLE_CAN[preview.role].map((x) => (
          <li key={x}>
            <i>
              <Ic d={IC.check} size={16} width={2.6} />
            </i>
            {t(x)}
          </li>
        ))}
        <li className="no">
          <i>
            <Ic d={IC.x} size={14} width={2.6} />
          </i>
          {t("ไม่เห็นยอดเงิน พร้อมเพย์ หรือ Token")}
        </li>
      </ul>
      <p className="ak-under" style={{ textAlign: "left" }}>
        {t("เจ้าของร้านเปลี่ยนสิทธิ์หรือเอาคุณออกจากร้านได้ทุกเมื่อ")}
      </p>
      {error && <AuthAlert>{t(error)}</AuthAlert>}
      <AuthFoot>
        <AuthButton busy={busy} onClick={join}>
          {t("เข้าร่วมร้านนี้")}
        </AuthButton>
        <AuthButton kind="text" disabled={busy} onClick={drop}>
          {t("ไม่ใช่ร้านนี้")}
        </AuthButton>
      </AuthFoot>
    </AuthStage>
  );
}
