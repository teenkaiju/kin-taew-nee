/** โค้ดตอนเปิดร้าน (โค้ดของทีมงาน หรือรหัสชวนจากร้านเพื่อน): หน้าแรกของการสมัคร · ลืมใส่แล้วใส่ได้ระหว่างรออนุมัติ */
import { useEffect, useState, type FormEvent } from "react";
import { api } from "@/lib/api.ts";
import { AuthButton, AuthField, AuthFoot } from "@/features/auth/kit/AuthKit.tsx";
import { t } from "@/lib/i18n.ts";
import { giftText, SignupCard, type Gift } from "./SignupCard.tsx";

type Check = { state: "idle" | "wait" | "bad"; text?: string } | { state: "ok"; gift: Gift };

/** ตรวจโค้ดหลังหยุดพิมพ์ */
function useCodeCheck(value: string): Check {
  const code = value.trim();
  const [r, setR] = useState<Check>({ state: "idle" });
  useEffect(() => {
    if (!code) return setR({ state: "idle" });
    setR({ state: "wait" });
    let live = true;
    const wait = setTimeout(() => {
      api<Gift>("/shop/code-check", { method: "POST", json: { ref_code: code } })
        .then((gift) => live && setR({ state: "ok", gift: { ...gift, code: code.toUpperCase() } }))
        .catch((e) => live && setR({ state: "bad", text: e.message }));
    }, 500);
    return () => {
      live = false;
      clearTimeout(wait);
    };
  }, [code]);
  return r;
}

function CodeInput({ value, onChange, check, note }: { value: string; onChange: (v: string) => void; check: Check; note: string }) {
  return (
    <AuthField
      label={t("โค้ดจากทีมงานหรือร้านเพื่อน")}
      autoCapitalize="characters"
      maxLength={12}
      placeholder={t("เช่น K7M2QX")}
      error={check.state === "bad" ? check.text : undefined}
      note={
        check.state === "ok" ? (check.gift.kind === "invite" ? t("ใช้ได้ เป็นรหัสชวนจากร้านเพื่อน") : t("ใช้โค้ดนี้ได้")) : check.state === "wait" ? t("กำลังเช็กโค้ด…") : note
      }
      value={value}
      onChange={(v) => onChange(v.toUpperCase().replace(/[^A-Z0-9]/g, ""))}
    />
  );
}

/** หน้าก่อนขั้นที่ 1: การ์ดเปลี่ยนตามโค้ด · ไม่มีโค้ดข้ามได้ */
export function CodeStep({ start, onNext }: { start: string; onNext: (code: string, gift: Gift | null) => void }) {
  const [value, setValue] = useState(start);
  const [base, setBase] = useState<number | null>(null);
  const check = useCodeCheck(value);
  useEffect(() => {
    api<{ free_months: number }>("/shop/signup-offer")
      .then((r) => setBase(r.free_months))
      .catch(() => {});
  }, []);
  const gift = check.state === "ok" ? check.gift : null;
  return (
    <form
      className="ak-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (check.state !== "wait") onNext(gift ? value : "", gift);
      }}
    >
      <SignupCard base={base} gift={gift} />
      <CodeInput value={value} onChange={setValue} check={check} note={t("ลืมใส่ตอนนี้ ใส่ทีหลังได้ก่อนร้านอนุมัติ")} />
      <AuthFoot>
        <AuthButton type="submit" busy={check.state === "wait"}>
          {gift ? t("ใช้โค้ดแล้วไปต่อ") : value ? t("ข้ามโค้ดนี้ แล้วไปต่อ") : t("ไม่มีโค้ด เริ่มกรอกเลย")}
        </AuthButton>
      </AuthFoot>
    </form>
  );
}

export function GiftChip({ gift }: { gift: Gift }) {
  return <span className="gift-chip">{gift.kind === "invite" ? giftText(gift) : `${giftText(gift)} · ${gift.code}`}</span>;
}

/** สรุปโค้ดก่อนส่งใบสมัคร และในหน้ารออนุมัติ */
export function GiftRow({ gift, note, onChange }: { gift: Gift; note: string; onChange: () => void }) {
  return (
    <div className="gift-row">
      <span>
        <strong>{giftText(gift)}</strong>
        <span className="small">
          {gift.kind === "free" && gift.code ? `${gift.code} · ` : ""}
          {note}
        </span>
      </span>
      <button type="button" onClick={onChange}>
        {t("เปลี่ยนโค้ด")}
      </button>
    </div>
  );
}

/** หน้ารออนุมัติ: โค้ดที่ใช้อยู่ หรือช่องใส่โค้ด */
export function PendingCode() {
  const [now, setNow] = useState<Gift | null | undefined>(undefined);
  const [edit, setEdit] = useState(false);
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const check = useCodeCheck(value);
  useEffect(() => {
    api<{ code: Gift | null }>("/shop/signup-code")
      .then((r) => setNow(r.code))
      .catch(() => {});
  }, []);
  if (now === undefined) return null;
  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      setNow((await api<{ code: Gift | null }>("/shop/signup-code", { method: "PUT", json: { ref_code: value } })).code);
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
        <GiftRow gift={now} note={t("มีผลเมื่อทีมงานอนุมัติร้าน")} onChange={() => setEdit(true)} />
      ) : (
        <form className="ak-kit shop shop-code-form" onSubmit={save}>
          {check.state === "ok" && <SignupCard base={null} gift={check.gift} />}
          <CodeInput value={value} onChange={setValue} check={check} note={t("มีผลเมื่อทีมงานอนุมัติร้าน ไม่มีโค้ดเว้นว่างได้")} />
          {error && (
            <p className="bad" role="alert">
              {error}
            </p>
          )}
          <AuthButton type="submit" busy={busy || check.state === "wait"} disabled={check.state !== "ok"}>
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
