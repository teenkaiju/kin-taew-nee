/** โค้ดตอนเปิดร้าน (โค้ดใช้ฟรีจากทีมงาน หรือรหัสชวนจากร้านเพื่อน): ช่องเดียว บอกผลทันที · ลืมใส่ตอนสมัครใส่ได้ระหว่างรออนุมัติ */
import { useEffect, useState, type FormEvent } from "react";
import { api } from "@/lib/api.ts";
import { AuthButton, AuthField } from "@/features/auth/kit/AuthKit.tsx";
import { t } from "@/lib/i18n.ts";

export type SignupCode = { kind: "free" | "invite"; code?: string; months?: number };

const gives = (c: SignupCode) => (c.kind === "free" ? t("ใช้ได้ ฟรีค่าบริการ {0} เดือน", { 0: c.months ?? 0 }) : t("ใช้ได้ เป็นรหัสชวนจากร้านเพื่อน"));

export function CodeField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [r, setR] = useState<{ ok: boolean; text: string } | null>(null);
  const code = value.trim();
  // ตรวจหลังหยุดพิมพ์
  useEffect(() => {
    setR(null);
    if (code.length < 4) return;
    let live = true;
    const wait = setTimeout(() => {
      api<SignupCode>("/shop/code-check", { method: "POST", json: { ref_code: code } })
        .then((x) => live && setR({ ok: true, text: gives(x) }))
        .catch((e) => live && setR({ ok: false, text: e.message }));
    }, 500);
    return () => {
      live = false;
      clearTimeout(wait);
    };
  }, [code]);
  return (
    <>
      <AuthField
        label={t("โค้ดจากทีมงานหรือร้านเพื่อน")}
        optional
        autoCapitalize="characters"
        maxLength={12}
        placeholder={t("เช่น K7M2QX")}
        note={t("มีผลเมื่อทีมงานอนุมัติร้าน ไม่มีโค้ดเว้นว่างได้")}
        value={value}
        onChange={onChange}
      />
      <p className="ak-under" role="status" style={r ? { color: r.ok ? "var(--ok)" : "var(--bad)", fontWeight: 600 } : undefined}>
        {r?.text ?? ""}
      </p>
    </>
  );
}

/** หน้ารออนุมัติ: โค้ดที่ใช้อยู่ หรือช่องใส่โค้ด */
export function PendingCode() {
  const [now, setNow] = useState<SignupCode | null | undefined>(undefined);
  const [edit, setEdit] = useState(false);
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    api<{ code: SignupCode | null }>("/shop/signup-code")
      .then((r) => setNow(r.code))
      .catch(() => {});
  }, []);
  if (now === undefined) return null;
  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      setNow((await api<{ code: SignupCode | null }>("/shop/signup-code", { method: "PUT", json: { ref_code: value } })).code);
      setEdit(false);
      setValue("");
    } catch (x: any) {
      setError(x.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="shop-code" aria-labelledby="shop-code-h">
      <h2 id="shop-code-h" className="shop-h2">
        {t("โค้ดตอนเปิดร้าน")}
      </h2>
      {now && !edit ? (
        <div className="shop-code-on" role="status">
          <span>
            <strong>{now.kind === "free" ? t("ฟรีค่าบริการ {0} เดือน", { 0: now.months ?? 0 }) : t("ร้านเพื่อนชวนมา")}</strong>
            <span className="small">
              {now.code ? `${now.code} · ` : ""}
              {t("มีผลเมื่อทีมงานอนุมัติร้าน")}
            </span>
          </span>
          <button type="button" className="btn sm" onClick={() => setEdit(true)}>
            {t("เปลี่ยนโค้ด")}
          </button>
        </div>
      ) : (
        <form className="ak-kit shop shop-code-form" onSubmit={save}>
          <CodeField value={value} onChange={setValue} />
          {error && (
            <p className="bad" role="alert">
              {error}
            </p>
          )}
          <AuthButton type="submit" busy={busy} disabled={value.trim().length < 4}>
            {t("ใช้โค้ดนี้")}
          </AuthButton>
          {edit && (
            <AuthButton kind="text" onClick={() => setEdit(false)}>
              {t("ใช้โค้ดเดิม")}
            </AuthButton>
          )}
        </form>
      )}
    </section>
  );
}
