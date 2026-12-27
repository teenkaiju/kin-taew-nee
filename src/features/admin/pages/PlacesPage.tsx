/** สถานที่รอบ มจพ.: หอพัก ตึก ซอย พร้อมชื่อที่คนเรียก · ลูกค้าค้นหาจุดส่งแล้วเจอจากรายการนี้ก่อนแผนที่กลาง */
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api.ts";
import { ErrorBox } from "@/components/ui.tsx";
import { Loading } from "../components/Skeleton.tsx";
import { MapPicker } from "@/components/MapPicker.tsx";
import { toast } from "@/lib/motion.tsx";
import { t } from "@/lib/i18n.ts";
import { Note, PageHead } from "../components/AdminLayout.tsx";
import { ask } from "../components/Ask.tsx";

type Place = { id: string; name: string; aliases: string[]; detail: string; lat: number; lng: number };
/** ระบบเพิ่มให้: จากข้อมูลเปิด (overture) หรือรวมจากจุดที่ลูกค้าปักจริง (customers) · people 0 = หมุดโดยประมาณ */
type Auto = Place & { source: "overture" | "customers"; people: number; far: number };
type Draft = { id?: string; auto_id?: string; name: string; aliases: string; detail: string; point: { lat: number; lng: number } | null };
const fromPlace = (p: Place): Omit<Draft, "id"> => ({ name: p.name, aliases: p.aliases.join("\n"), detail: p.detail, point: { lat: p.lat, lng: p.lng } });
const km = (m: number) => (m < 1000 ? t("{0} ม. จาก มจพ.", { 0: m }) : t("{0} กม. จาก มจพ.", { 0: (m / 1000).toFixed(1) }));
const EMPTY: Draft = { name: "", aliases: "", detail: "", point: null };

export default function PlacesPage() {
  const [list, setList] = useState<Place[] | null>(null);
  const [auto, setAuto] = useState<Auto[]>([]);
  const [tab, setTab] = useState<"live" | "auto">("live");
  const [draft, setDraft] = useState<Draft | null>(null);
  const form = useRef<HTMLFormElement | null>(null);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = () =>
    api<{ places: Place[]; auto?: Auto[] }>("/admin/places").then(
      (r) => {
        setList(r.places);
        setAuto(r.auto ?? []);
      },
      (e) => setError(e.message)
    );
  useEffect(() => {
    load();
  }, []);

  async function save(d: Draft) {
    setBusy(true);
    setError(null);
    try {
      const json = {
        name: d.name,
        detail: d.detail,
        aliases: d.aliases.split(/[\n,]/).map((a) => a.trim()),
        ...(d.point ?? {}),
        ...(d.auto_id ? { auto_id: d.auto_id } : {}),
      };
      await api(d.id ? `/admin/places/${d.id}` : "/admin/places", { method: d.id ? "PUT" : "POST", json });
      toast(d.auto_id ? t("ยืนยันหมุดแล้ว") : t("บันทึกแล้ว"));
      if (d.auto_id) next(d.auto_id);
      else setDraft(null);
      await load();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  function review(p: Auto) {
    setError(null);
    setDraft({ ...fromPlace(p), auto_id: p.id });
    requestAnimationFrame(() => form.current?.scrollIntoView({ block: "start" }));
  }
  /** ตรวจเสร็จ 1 ที่ → เปิดที่ถัดไปให้เลย */
  function next(done: string) {
    const i = shown.findIndex((p) => p.id === done);
    const rest = shown.filter((p) => p.id !== done) as Auto[];
    setAuto((w) => w.filter((p) => p.id !== done));
    if (rest.length) review(rest[Math.min(Math.max(i, 0), rest.length - 1)]);
    else setDraft(null);
  }
  async function skip(id: string) {
    setBusy(true);
    setError(null);
    try {
      await api(`/admin/places/auto/${id}/remove`, { method: "POST" });
      next(id);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function remove(p: Place) {
    if (!(await ask({ title: t("ลบ {0}?", { 0: p.name }), body: t("ลูกค้าจะค้นที่นี่จากรายการของเราไม่เจอ ที่อยู่ที่บันทึกไว้แล้วไม่หาย"), ok: t("ลบ"), danger: true }))) return;
    try {
      await api(`/admin/places/${p.id}`, { method: "DELETE" });
      await load();
    } catch (e: any) {
      setError(e.message);
    }
  }

  const word = q.trim().toLowerCase();
  const rows: (Place | Auto)[] = tab === "auto" ? auto : (list ?? []);
  const shown = rows.filter((p) => !word || [p.name, p.detail, ...p.aliases].some((x) => x.toLowerCase().includes(word)));
  const now = draft?.auto_id ? auto.find((p) => p.id === draft.auto_id) : undefined;
  return (
    <>
      <PageHead title={t("สถานที่รอบ มจพ.")}>
        {!draft && (
          <button className="btn primary" onClick={() => setDraft(EMPTY)}>
            {t("เพิ่มสถานที่")}
          </button>
        )}
      </PageHead>
      <Note>{t("ลูกค้าค้นหาจุดส่งแล้วเจอจากรายการนี้ก่อนแผนที่กลาง ใส่ชื่อที่คนเรียกกันจริงด้วย เช่น ชื่อย่อหรือชื่อเก่า")}</Note>
      <ErrorBox message={error} />
      <span className="adm-seg" role="group" aria-label={t("ชุดรายชื่อ")} style={{ alignSelf: "flex-start" }}>
        {(["live", "auto"] as const).map((k) => (
          <button
            key={k}
            type="button"
            className={tab === k ? "on" : ""}
            aria-pressed={tab === k}
            onClick={() => {
              setTab(k);
              setDraft(null);
              setQ("");
            }}
          >
            {k === "live" ? t("แอดมินใส่ {0}", { 0: list?.length ?? 0 }) : t("ระบบเพิ่มให้ {0}", { 0: auto.length })}
          </button>
        ))}
      </span>
      {tab === "auto" && (
        <span className="adm-help">{t("ลูกค้าค้นเจอได้เลย ไม่ต้องรอยืนยัน · ลูกค้า 3 คนปักตรงกัน ระบบเพิ่มหรือขยับหมุดให้เองทุกคืน · รายชื่อตั้งต้นจาก Overture Maps Foundation")}</span>
      )}
      {draft && (
        <form
          ref={form}
          key={draft.auto_id ?? draft.id ?? "new"}
          className="card stack"
          onSubmit={(e) => {
            e.preventDefault();
            save(draft);
          }}
        >
          <h2>{now ? t("ตรวจหมุด") : draft.id ? t("แก้สถานที่") : t("เพิ่มสถานที่")}</h2>
          {now && (
            <span className="small muted">{[now.people ? t("ลูกค้า {0} คนปักตรงกัน", { 0: now.people }) : "", km(now.far)].filter(Boolean).join(" · ")}</span>
          )}
          <label className="field">
            {t("ชื่อสถานที่")}
            <input className="input" value={draft.name} maxLength={80} required onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
          </label>
          <label className="field">
            {t("ชื่อเรียกอื่น (บรรทัดละชื่อ)")}
            <textarea className="input" rows={3} value={draft.aliases} onChange={(e) => setDraft({ ...draft, aliases: e.target.value })} />
          </label>
          <label className="field">
            {t("รายละเอียด เช่น ซอยหรือถนน")}
            <input className="input" value={draft.detail} maxLength={80} onChange={(e) => setDraft({ ...draft, detail: e.target.value })} />
          </label>
          <MapPicker value={draft.point} onChange={(point) => setDraft((d) => d && { ...d, point })} height={300} />
          <div className="row wrap" style={{ gap: 8 }}>
            <button className="btn primary" disabled={busy}>
              {now ? t("ยืนยันหมุด") : t("บันทึก")}
            </button>
            {now && (
              <button type="button" className="btn" disabled={busy} onClick={() => skip(now.id)}>
                {t("เอาออก")}
              </button>
            )}
            <button type="button" className="btn" onClick={() => setDraft(null)}>
              {t("ยกเลิก")}
            </button>
          </div>
        </form>
      )}
      {!list && !error && <Loading />}
      {list && rows.length > 0 && (
        <input className="input" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("ค้นหาชื่อสถานที่")} aria-label={t("ค้นหาชื่อสถานที่")} />
      )}
      {list && !shown.length && (
        <div className="empty">{rows.length ? t("ไม่พบสถานที่") : tab === "auto" ? t("ยังไม่มีที่ที่ระบบเพิ่มให้") : t("ยังไม่มีที่ที่แอดมินใส่หรือยืนยัน")}</div>
      )}
      {shown.map((p) => (
        <div key={p.id} className="card row between wrap" style={{ gap: 12 }}>
          <span className="stack" style={{ gap: 2, minWidth: 0 }}>
            <strong>{p.name}</strong>
            <span className="small muted">
              {[
                ("source" in p && (p.people ? t("ลูกค้า {0} คนปักตรงกัน", { 0: p.people }) : t("หมุดโดยประมาณ"))) || "",
                p.detail,
                p.aliases.join(", "),
                "source" in p ? km(p.far) : "",
              ]
                .filter(Boolean)
                .join(" · ")}
            </span>
          </span>
          {"source" in p ? (
            <button className="btn" aria-label={t("ตรวจ {0}", { 0: p.name })} onClick={() => review(p)}>
              {t("ตรวจ")}
            </button>
          ) : (
            <span className="row" style={{ gap: 8 }}>
              <button
                className="btn"
                aria-label={t("แก้ {0}", { 0: p.name })}
                onClick={() => {
                  setDraft({ ...fromPlace(p), id: p.id });
                  scrollTo(0, 0);
                }}
              >
                {t("แก้")}
              </button>
              <button className="btn" aria-label={t("ลบ {0}", { 0: p.name })} onClick={() => remove(p)}>
                {t("ลบ")}
              </button>
            </span>
          )}
        </div>
      ))}
    </>
  );
}
