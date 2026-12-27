/** สถานที่รอบ มจพ.: หอพัก ตึก ซอย พร้อมชื่อที่คนเรียก · ลูกค้าค้นหาจุดส่งแล้วเจอจากรายการนี้ก่อนแผนที่กลาง */
import { useEffect, useState } from "react";
import { api } from "@/lib/api.ts";
import { ErrorBox } from "@/components/ui.tsx";
import { Loading } from "../components/Skeleton.tsx";
import { MapPicker } from "@/components/MapPicker.tsx";
import { toast } from "@/lib/motion.tsx";
import { t } from "@/lib/i18n.ts";
import { Note, PageHead } from "../components/AdminLayout.tsx";
import { ask } from "../components/Ask.tsx";

type Place = { id: string; name: string; aliases: string[]; detail: string; lat: number; lng: number };
type Draft = { id?: string; name: string; aliases: string; detail: string; point: { lat: number; lng: number } | null };
const EMPTY: Draft = { name: "", aliases: "", detail: "", point: null };

export default function PlacesPage() {
  const [list, setList] = useState<Place[] | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = () =>
    api<{ places: Place[] }>("/admin/places").then(
      (r) => setList(r.places),
      (e) => setError(e.message)
    );
  useEffect(() => {
    load();
  }, []);

  async function save(d: Draft) {
    setBusy(true);
    setError(null);
    try {
      const json = { name: d.name, detail: d.detail, aliases: d.aliases.split(/[\n,]/).map((a) => a.trim()), ...(d.point ?? {}) };
      await api(d.id ? `/admin/places/${d.id}` : "/admin/places", { method: d.id ? "PUT" : "POST", json });
      toast(t("บันทึกแล้ว"));
      setDraft(null);
      await load();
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
  const shown = (list ?? []).filter((p) => !word || [p.name, p.detail, ...p.aliases].some((x) => x.toLowerCase().includes(word)));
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
      {draft && (
        <form
          className="card stack"
          onSubmit={(e) => {
            e.preventDefault();
            save(draft);
          }}
        >
          <h2>{draft.id ? t("แก้สถานที่") : t("เพิ่มสถานที่")}</h2>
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
          <div className="row" style={{ gap: 8 }}>
            <button className="btn primary" disabled={busy}>
              {t("บันทึก")}
            </button>
            <button type="button" className="btn" onClick={() => setDraft(null)}>
              {t("ยกเลิก")}
            </button>
          </div>
        </form>
      )}
      {!list && !error && <Loading />}
      {list && list.length > 0 && (
        <input className="input" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("ค้นหาชื่อสถานที่")} aria-label={t("ค้นหาชื่อสถานที่")} />
      )}
      {list && !shown.length && <div className="empty">{list.length ? t("ไม่พบสถานที่") : t("ยังไม่มีสถานที่ ลูกค้าค้นจากแผนที่กลางอย่างเดียว")}</div>}
      {shown.map((p) => (
        <div key={p.id} className="card row between wrap" style={{ gap: 12 }}>
          <span className="stack" style={{ gap: 2, minWidth: 0 }}>
            <strong>{p.name}</strong>
            <span className="small muted">{[p.detail, p.aliases.join(", ")].filter(Boolean).join(" · ")}</span>
          </span>
          <span className="row" style={{ gap: 8 }}>
            <button
              className="btn"
              aria-label={t("แก้ {0}", { 0: p.name })}
              onClick={() => {
                setDraft({ id: p.id, name: p.name, aliases: p.aliases.join("\n"), detail: p.detail, point: { lat: p.lat, lng: p.lng } });
                scrollTo(0, 0);
              }}
            >
              {t("แก้")}
            </button>
            <button className="btn" aria-label={t("ลบ {0}", { 0: p.name })} onClick={() => remove(p)}>
              {t("ลบ")}
            </button>
          </span>
        </div>
      ))}
    </>
  );
}
