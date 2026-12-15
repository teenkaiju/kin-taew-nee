/** ลบบัญชี: บอกว่าลบอะไร · เช็กเงื่อนไขก่อน (ระบบหลังบ้านตัดสิน) · พิมพ์ "ลบบัญชี" เพื่อยืนยัน */
import { useEffect, useState } from "react";
import { api } from "@/lib/api.ts";
import { navigate } from "@/app/router.tsx";
import { useSession } from "@/app/session.tsx";
import { ErrorBox, Loading } from "@/components/ui.tsx";
import { PageHead } from "@/features/customer/components/kit.tsx";
import { toast } from "@/lib/motion.tsx";
import { t } from "@/lib/i18n.ts";

type Check = { ok: boolean; block: { code: string; error: string } | null };

export default function DeleteAccountPage() {
  const { me, reload } = useSession();
  const [check, setCheck] = useState<Check | null>(null);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const word = t("ลบบัญชี");

  useEffect(() => {
    if (me && !me.user) navigate("/login?next=/account/delete");
  }, [me]);
  useEffect(() => {
    if (!me?.user) return;
    api<Check>("/account/delete-check")
      .then(setCheck)
      .catch((e) => setError(e.message));
  }, [me?.user?.id]);

  async function del() {
    setBusy(true);
    setError(null);
    try {
      await api("/account", { method: "DELETE" });
      toast(t("ลบบัญชีแล้ว"));
      await reload();
      navigate("/", true);
    } catch (e: any) {
      setError(e.message);
      setBusy(false);
    }
  }

  const ready = Boolean(check?.ok) && typed.trim() === word;
  return (
    <div className="phone">
      <PageHead href="/account" title={t("ลบบัญชี")} />
      <div className="phone-body" style={{ gap: 12 }}>
        <section className="line-card stack" style={{ gap: 6 }}>
          <strong>{t("จะเกิดอะไรขึ้น")}</strong>
          <span className="small" style={{ lineHeight: 1.6 }}>
            {t(
              "ลบชื่อ อีเมล เบอร์ ที่อยู่ส่ง บัญชีรับเงินคืน ร้านโปรด แชท และแจ้งเตือน · ออเดอร์ที่ยังไม่จ่ายถูกยกเลิก · ออเดอร์เก่าเก็บไว้แบบไม่มีข้อมูลส่วนตัว (ร้านใช้ทำบัญชี) · ออกจากระบบทุกเครื่อง · กู้คืนไม่ได้"
            )}
          </span>
        </section>
        <section className="line-card stack" style={{ gap: 6 }}>
          <strong>{t("ลบได้เมื่อ")}</strong>
          <ul className="small" style={{ margin: 0, paddingLeft: 18, lineHeight: 1.7 }}>
            <li>{t("ไม่มีออเดอร์ที่จ่ายแล้วแต่ยังไม่จบ")}</li>
            <li>{t("ไม่มีเรื่องคืนเงินที่ยังไม่ปิด")}</li>
            <li>{t("ไม่ได้เป็นเจ้าของร้านหรือพนักงานร้าน")}</li>
            <li>{t("ไม่ใช่บัญชีแอดมิน")}</li>
          </ul>
          {!check && !error ? (
            <Loading />
          ) : check?.block ? (
            <div className="kit-note warn" role="status">
              <span>{check.block.error}</span>
            </div>
          ) : check?.ok ? (
            <span className="small" style={{ color: "var(--ok)" }}>
              ✓ {t("บัญชีนี้ลบได้")}
            </span>
          ) : null}
        </section>
        <label className="stack" style={{ gap: 4 }}>
          <span className="small" style={{ fontWeight: 600 }}>
            {t('พิมพ์ "{0}" เพื่อยืนยัน', { 0: word })}
          </span>
          <input className="input" value={typed} onChange={(e) => setTyped(e.target.value)} disabled={!check?.ok || busy} autoComplete="off" />
        </label>
        <ErrorBox message={error} />
        <button className="btn block xl danger-solid" disabled={!ready || busy} onClick={del}>
          {t("ลบบัญชีถาวร")}
        </button>
      </div>
    </div>
  );
}
