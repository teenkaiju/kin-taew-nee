/**
 * ข้อมูลการกิน (/account/diet) ตามดีไซน์ AcctDiet: แพ้อาหาร (ชิป + เพิ่มเอง) · ความเผ็ด (เลือกได้ 1 แตะซ้ำ = ล้าง) · แบบการกิน (สวิตช์) · หมายเหตุ
 * บันทึกเองหลังแก้ (GET/PUT /account/diet) · ตอนสั่งลูกค้าเลือกเองทีละออเดอร์ว่าจะส่งให้ร้านไหม (ตะกร้า "ส่งข้อมูลการกินให้ร้าน")
 */
import { useEffect, useRef, useState } from "react";
import { SlideMark } from "@/lib/transitions.tsx";
import { api } from "@/lib/api.ts";
import { navigate } from "@/app/router.tsx";
import { useSession } from "@/app/session.tsx";
import { ErrorBox, Loading } from "@/components/ui.tsx";
import { PageHead } from "@/features/customer/components/kit.tsx";
import { TabBar } from "@/features/customer/components/TabBar.tsx";
import { t } from "@/lib/i18n.ts";
import { ALLERGIES, DIETS, EMPTY_DIET, SPICE, SPICE_TEXT, type Diet, type Spice } from "@shared/diet.ts";

/** ขีดจำกัดเดียวกับเซิร์ฟเวอร์ (shared/diet.ts cleanDiet) */
const MAX_ALLERGIES = 12;
const MAX_DIETS = 8;
const MAX_ITEM = 30;
const MAX_NOTE = 120;

/** ป้ายปุ่มความเผ็ดตามดีไซน์ (ปกติ = เผ็ดปกติ) */
const SPICE_BUTTON: Record<Spice, string> = { none: "ไม่เผ็ด", mild: "เผ็ดน้อย", normal: "ปกติ", hot: "เผ็ดมาก" };

/** บรรทัดสรุปสั้น ๆ (ตัวอย่างตอนสั่ง) · ไม่มีอะไรตั้งไว้ = "" */
export function dietSummary(d: Diet): string {
  const parts: string[] = [];
  if (d.allergies.length) parts.push(t("แพ้{0}", { 0: d.allergies.map((a) => t(a)).join(", ") }));
  if (d.spice) parts.push(t(SPICE_TEXT[d.spice]));
  if (d.diets.length) parts.push(d.diets.map((x) => t(x)).join(", "));
  if (d.note.trim()) parts.push(d.note.trim());
  return parts.join(" · ");
}

const clean = (s: string) => s.replace(/\s+/g, " ").trim().slice(0, MAX_ITEM);
const toggleIn = (list: string[], v: string, max: number) => (list.includes(v) ? list.filter((x) => x !== v) : list.length >= max ? list : [...list, v]);

type SaveState = "idle" | "saving" | "saved" | "error";

export default function AccountDietPage() {
  const { me } = useSession();
  const [diet, setDiet] = useState<Diet | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [save, setSave] = useState<SaveState>("idle");
  const [saveError, setSaveError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [custom, setCustom] = useState("");
  const addRef = useRef<HTMLInputElement>(null);
  // บันทึกเองหลังหยุดแก้ครู่หนึ่ง · ออกจากหน้าก่อนครบเวลา = บันทึกทันที
  const pending = useRef<Diet | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (me && !me.user) navigate("/login?next=/account/diet", true);
  }, [me?.user?.id]);

  useEffect(() => {
    if (!me?.user) return;
    api<{ diet: Diet }>("/account/diet")
      .then((r) => setDiet({ ...EMPTY_DIET, ...r.diet }))
      .catch((e) => setLoadError(e.message));
  }, [me?.user?.id]);

  useEffect(() => {
    if (adding) addRef.current?.focus();
  }, [adding]);

  async function flush() {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const next = pending.current;
    if (!next) return;
    pending.current = null;
    setSave("saving");
    setSaveError(null);
    try {
      const r = await api<{ diet: Diet }>("/account/diet", { method: "PUT", json: next });
      // เซิร์ฟเวอร์ตัดค่าให้อยู่ในขีดจำกัด · โน้ตไม่ทับ (กำลังพิมพ์อยู่อาจมีช่องว่างท้าย)
      if (!pending.current) setDiet((d) => ({ ...r.diet, note: d?.note ?? r.diet.note }));
      setSave(pending.current ? "saving" : "saved");
    } catch (e: any) {
      pending.current ??= next;
      setSave("error");
      setSaveError(e.message);
    }
  }
  useEffect(
    () => () => {
      if (pending.current) void flush();
    },
    []
  );

  function update(next: Diet, now = false) {
    setDiet(next);
    pending.current = next;
    setSave("saving");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(flush, now ? 0 : 700);
  }

  if (!me || !me.user) return <Loading />;

  const customAllergies = diet ? diet.allergies.filter((a) => !(ALLERGIES as readonly string[]).includes(a)) : [];
  const extraDiets = diet ? diet.diets.filter((d) => !(DIETS as readonly string[]).includes(d)) : [];
  const allergyFull = !!diet && diet.allergies.length >= MAX_ALLERGIES;
  const summary = diet ? dietSummary(diet) : "";

  function addCustom() {
    if (!diet) return;
    const v = clean(custom);
    if (v && !diet.allergies.includes(v) && !allergyFull) update({ ...diet, allergies: [...diet.allergies, v] }, true);
    setCustom("");
    setAdding(false);
  }
  function cancelAdd() {
    setCustom("");
    setAdding(false);
  }

  const saveLine = (
    <span className="acd-save" aria-live="polite">
      {save === "saving" && <span className="acd-hint">{t("กำลังบันทึก…")}</span>}
      {save === "saved" && <span className="acd-hint acd-ok">{t("บันทึกแล้ว")}</span>}
      {save === "error" && (
        <button type="button" className="acd-save-err" onClick={() => flush()}>
          {t("บันทึกไม่สำเร็จ แตะเพื่อลองใหม่")}
        </button>
      )}
    </span>
  );

  return (
    <div className="phone acd-page">
      <PageHead href="/account" title={t("ข้อมูลการกิน")} right={saveLine} />
      <div className="phone-body acd-body">
        <ErrorBox message={loadError} />
        <ErrorBox message={save === "error" ? saveError : null} />
        {!diet ? (
          !loadError && <Loading />
        ) : (
          <>
            <p className="acd-intro">{t("เก็บไว้ที่นี่ ตอนสั่งคุณเลือกเองว่าจะส่งให้ร้านไหม")}</p>

            <h2 className="acd-label" id="acd-allergy">
              {t("แพ้อาหาร")}
            </h2>
            <div className="acd-card acd-pad" role="group" aria-labelledby="acd-allergy">
              <div className="acd-chips">
                {ALLERGIES.map((a) => {
                  const on = diet.allergies.includes(a);
                  return (
                    <button
                      key={a}
                      type="button"
                      className="acd-chip"
                      aria-pressed={on}
                      disabled={!on && allergyFull}
                      onClick={() => update({ ...diet, allergies: toggleIn(diet.allergies, a, MAX_ALLERGIES) })}
                    >
                      {t(a)}
                    </button>
                  );
                })}
                {customAllergies.map((a) => (
                  <button
                    key={a}
                    type="button"
                    className="acd-chip"
                    aria-pressed="true"
                    aria-label={t("เอา {0} ออก", { 0: a })}
                    onClick={() => update({ ...diet, allergies: diet.allergies.filter((x) => x !== a) }, true)}
                  >
                    {a}
                    <span aria-hidden="true" className="acd-chip-x">
                      ×
                    </span>
                  </button>
                ))}
                {!adding && (
                  <button type="button" className="acd-chip" disabled={allergyFull} onClick={() => setAdding(true)}>
                    {t("+ เพิ่มเอง")}
                  </button>
                )}
              </div>
              {adding && (
                <form
                  className="acd-add"
                  onSubmit={(e) => {
                    e.preventDefault();
                    addCustom();
                  }}
                >
                  <label className="spacer" style={{ minWidth: 0 }}>
                    <span className="sr-only">{t("อาหารที่แพ้")}</span>
                    <input
                      ref={addRef}
                      className="input"
                      value={custom}
                      maxLength={MAX_ITEM}
                      placeholder={t("เช่น กุ้ง")}
                      onChange={(e) => setCustom(e.target.value)}
                      onKeyDown={(e) => e.key === "Escape" && cancelAdd()}
                    />
                  </label>
                  <button type="submit" className="btn" disabled={!clean(custom)}>
                    {t("เพิ่ม")}
                  </button>
                  <button type="button" className="btn text-muted" onClick={cancelAdd}>
                    {t("ยกเลิก")}
                  </button>
                </form>
              )}
              {allergyFull && <span className="acd-hint">{t("เพิ่มได้สูงสุด {0} อย่าง", { 0: MAX_ALLERGIES })}</span>}
            </div>

            <h2 className="acd-label" id="acd-spice">
              {t("ความเผ็ด")}
            </h2>
            <div className="acd-seg slide" role="group" aria-labelledby="acd-spice">
              <SlideMark on={diet.spice} />
              {SPICE.map((s) => (
                <button key={s} type="button" aria-pressed={diet.spice === s} onClick={() => update({ ...diet, spice: diet.spice === s ? null : s })}>
                  {t(SPICE_BUTTON[s])}
                </button>
              ))}
            </div>
            {diet.spice && <span className="acd-hint acd-indent">{t("แตะอีกครั้งเพื่อล้างระดับเผ็ด")}</span>}

            <h2 className="acd-label" id="acd-diets">
              {t("แบบการกิน")}
            </h2>
            <div className="acd-card" role="group" aria-labelledby="acd-diets">
              {[...DIETS, ...extraDiets].map((d, i) => {
                const on = diet.diets.includes(d);
                return (
                  <div key={d} className="acd-row">
                    <span className="spacer" id={`acd-d-${i}`}>
                      {t(d)}
                    </span>
                    <button
                      type="button"
                      role="switch"
                      className="acd-switch"
                      aria-checked={on}
                      aria-labelledby={`acd-d-${i}`}
                      disabled={!on && diet.diets.length >= MAX_DIETS}
                      onClick={() => update({ ...diet, diets: toggleIn(diet.diets, d, MAX_DIETS) })}
                    />
                  </div>
                );
              })}
            </div>

            <label className="acd-field">
              <span className="acd-label">{t("หมายเหตุอื่น ๆ")}</span>
              <textarea
                className="acd-textarea"
                rows={2}
                maxLength={MAX_NOTE}
                value={diet.note}
                placeholder={t("เช่น ไม่ใส่ผงชูรส")}
                onChange={(e) => update({ ...diet, note: e.target.value })}
                onBlur={() => pending.current && flush()}
                aria-describedby="acd-note-count"
              />
              <span id="acd-note-count" className="acd-hint acd-count">
                {diet.note.length}/{MAX_NOTE}
              </span>
            </label>

            <div className="acd-card acd-preview" role="group" aria-label={t("ตัวอย่างตอนสั่งในตะกร้า")}>
              <span className="acd-preview-cap" aria-hidden="true">
                {t("ตัวอย่างตอนสั่งในตะกร้า")}
              </span>
              <div className="acd-preview-row">
                <span className="acd-fake-check" aria-hidden="true">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
                    <path d="m5 12.5 4.5 4.5L19 7.5" />
                  </svg>
                </span>
                <span className="stack" style={{ gap: 0, minWidth: 0 }}>
                  <strong className="acd-preview-title">{t("ส่งข้อมูลการกินให้ร้าน")}</strong>
                  <span className="acd-hint">{summary || t("ยังไม่ได้เลือกอะไร")}</span>
                </span>
              </div>
            </div>
            <p className="acd-foot">{t("ครัวของร้านอาจใช้ร่วมกัน ถ้าแพ้รุนแรง ให้แชทยืนยันกับร้านก่อนกิน")}</p>
          </>
        )}
      </div>
      <TabBar active="account" />
    </div>
  );
}
