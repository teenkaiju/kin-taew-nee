/** สถานที่รอบ มจพ.: หอพัก ตึก ซอย พร้อมชื่อที่คนเรียก · ลูกค้าค้นหาจุดส่งแล้วเจอจากรายการนี้ก่อนแผนที่กลาง */
import { useEffect, useMemo, useRef, useState } from "react";
import { api } from "@/lib/api.ts";
import { ErrorBox } from "@/components/ui.tsx";
import { Loading } from "../components/Skeleton.tsx";
import { MapPicker, PointsMap } from "@/components/MapPicker.tsx";
import { toast } from "@/lib/motion.tsx";
import { t } from "@/lib/i18n.ts";
import { Note, PageHead } from "../components/AdminLayout.tsx";
import { ask } from "../components/Ask.tsx";

type Place = { id: string; name: string; aliases: string[]; detail: string; lat: number; lng: number };
/** ระบบเพิ่มให้: จากข้อมูลเปิด (overture) หรือรวมจากจุดที่ลูกค้าปักจริง (customers) · people 0 = หมุดโดยประมาณ */
type Auto = Place & { source: "overture" | "customers"; kind?: "home" | "spot"; people: number; far: number };
type Draft = { id?: string; auto_id?: string; name: string; aliases: string; detail: string; point: { lat: number; lng: number } | null };
const fromPlace = (p: Place): Omit<Draft, "id"> => ({ name: p.name, aliases: p.aliases.join("\n"), detail: p.detail, point: { lat: p.lat, lng: p.lng } });
const km = (m: number) => (m < 1000 ? t("{0} ม. จาก มจพ.", { 0: m }) : t("{0} กม. จาก มจพ.", { 0: (m / 1000).toFixed(1) }));
/** สีจุดบนแผนที่รวม (มีคำกำกับใต้แผนที่เสมอ) */
const COLOR = { admin: "#1c1917", agreed: "#166534", rough: "#c2410c", spot: "#a8a29e" };
const kindOf = (p: Place | Auto) => ("source" in p ? (p.people ? "agreed" : p.kind === "spot" ? "spot" : "rough") : "admin");
/** รายชื่อมีหลายพันที่ วาดทีละชุด */
const PAGE = 60;
const EMPTY: Draft = { name: "", aliases: "", detail: "", point: null };

/** รอยืนยัน = ลูกค้าปักตรงกันแล้วแต่แอดมินยังไม่ได้ตรวจ */
type Tab = "wait" | "live" | "all" | "map";

export default function PlacesPage() {
  const [list, setList] = useState<Place[] | null>(null);
  const [auto, setAuto] = useState<Auto[]>([]);
  /** null = ยังไม่ได้เลือกเอง: มีที่รอยืนยันให้ขึ้นก่อน ไม่มีค่อยขึ้นทั้งหมด */
  const [picking, setTab] = useState<Tab | null>(null);
  const [kind, setKind] = useState<"all" | "home" | "spot">("all");
  const [max, setMax] = useState(PAGE);
  const [picked, setPicked] = useState<string | null>(null);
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

  const waiting = useMemo(() => auto.filter((p) => p.people > 0).sort((a, b) => b.people - a.people), [auto]);
  const tab: Tab = picking ?? (waiting.length ? "wait" : "all");
  const rows: (Place | Auto)[] = tab === "wait" ? waiting : tab === "live" ? (list ?? []) : [...(list ?? []), ...auto];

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
    // จอกว้าง: ฟอร์มอยู่ข้างรายการและค้างในจอ ไม่ต้องเลื่อน (จุดตัดเดียวกับ .adm-places)
    if (!matchMedia("(min-width: 1100px)").matches) requestAnimationFrame(() => form.current?.scrollIntoView({ block: "start" }));
  }
  /** ตรวจเสร็จ 1 ที่ → เปิดที่ถัดไปให้เลย */
  function next(done: string) {
    const i = shown.findIndex((p) => p.id === done);
    const rest = shown.filter((p): p is Auto => p.id !== done && "source" in p);
    setAuto((w) => w.filter((p) => p.id !== done));
    // จากแผนที่: กลับไปแผนที่ ไม่เปิดที่ถัดไป
    if (tab === "map") return setDraft(null);
    if (tab === "wait" && rest.length) review(rest[Math.min(Math.max(i, 0), rest.length - 1)]);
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
  const shown = rows.filter(
    (p) =>
      (tab === "live" || tab === "wait" || kind === "all" || (("source" in p && p.kind) || "home") === kind) &&
      (!word || [p.name, p.detail, ...p.aliases].some((x) => x.toLowerCase().includes(word)))
  );
  const one = tab === "map" ? shown.find((p) => p.id === picked) : undefined;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const points = useMemo(
    () =>
      [...shown]
        .sort((a, b) => Number(kindOf(b) === "spot") - Number(kindOf(a) === "spot"))
        .map((p) => ({ id: p.id, name: p.name, lat: p.lat, lng: p.lng, color: COLOR[kindOf(p)] })),
    [tab, list, auto, word, kind]
  );
  const now = draft?.auto_id ? auto.find((p) => p.id === draft.auto_id) : undefined;
  const card = (p: Place | Auto) => (
    <div key={p.id} className={`card row between wrap${draft && (draft.auto_id ?? draft.id) === p.id ? " on" : ""}`} style={{ gap: 12 }}>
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
  );
  return (
    <>
      <PageHead title={t("สถานที่รอบ มจพ.")}>
        {!draft && (
          <button className="btn primary" onClick={() => setDraft(EMPTY)}>
            {t("เพิ่มสถานที่")}
          </button>
        )}
      </PageHead>
      {tab !== "map" && <Note>{t("ลูกค้าค้นหาจุดส่งแล้วเจอจากรายการนี้ก่อนแผนที่กลาง ใส่ชื่อที่คนเรียกกันจริงด้วย เช่น ชื่อย่อหรือชื่อเก่า")}</Note>}
      <ErrorBox message={error} />
      <span className="adm-seg" role="group" aria-label={t("ชุดรายชื่อ")} style={{ alignSelf: "flex-start" }}>
        {(["wait", "live", "all", "map"] as const).map((k) => (
          <button
            key={k}
            type="button"
            className={tab === k ? "on" : ""}
            aria-pressed={tab === k}
            onClick={() => {
              setTab(k);
              setDraft(null);
              setQ("");
              setPicked(null);
              setMax(PAGE);
            }}
          >
            {k === "wait"
              ? t("รอยืนยัน {0}", { 0: waiting.length.toLocaleString() })
              : k === "live"
                ? t("ยืนยันแล้ว {0}", { 0: list?.length ?? 0 })
                : k === "all"
                  ? t("ทั้งหมด {0}", { 0: ((list?.length ?? 0) + auto.length).toLocaleString() })
                  : t("แผนที่")}
          </button>
        ))}
      </span>
      {tab === "wait" && waiting.length > 0 && <span className="adm-help">{t("ลูกค้าปักหมุดที่เดียวกันซ้ำ · ตรวจชื่อและหมุดแล้วกดยืนยัน ระบบไม่เก็บว่าใครปัก")}</span>}
      {tab === "all" && (
        <span className="adm-help">{t("ลูกค้าค้นเจอได้เลย ไม่ต้องรอยืนยัน · ลูกค้า 3 คนปักตรงกัน ระบบเพิ่มหรือขยับหมุดให้เองทุกคืน · รายชื่อตั้งต้นจาก Overture Maps Foundation")}</span>
      )}
      <div className={`adm-places${draft ? " two" : ""}`}>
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
        <div className="stack" style={{ gap: 12, minWidth: 0 }}>
          {!list && !error && <Loading />}
          {list && rows.length > 0 && (
            <input
              className="input"
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={t("ค้นหาชื่อสถานที่")}
              aria-label={t("ค้นหาชื่อสถานที่")}
            />
          )}
          {(tab === "all" || tab === "map") && auto.length > 0 && (
            <span className="adm-chips" role="group" aria-label={t("ประเภทสถานที่")}>
              {(["all", "home", "spot"] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  className={kind === k ? "on" : ""}
                  aria-pressed={kind === k}
                  onClick={() => (setKind(k), setPicked(null), setMax(PAGE))}
                >
                  {k === "all" ? t("ทั้งหมด") : k === "home" ? t("หอ ตึก หมู่บ้าน") : t("ร้านและจุดอื่น")}
                </button>
              ))}
            </span>
          )}
          {list && !shown.length && (
            <div className="empty">
              {rows.length
                ? t("ไม่พบสถานที่")
                : tab === "wait"
                  ? t("ยืนยันครบแล้ว ไม่มีที่รอตรวจ")
                  : tab === "live"
                    ? t("ยังไม่มีที่ที่แอดมินใส่หรือยืนยัน")
                    : t("ยังไม่มีสถานที่ กดเพิ่มสถานที่")}
            </div>
          )}
          {tab === "map" && shown.length > 0 && !draft && (
            <>
              <PointsMap points={points} picked={picked} onPick={setPicked} height="min(62vh, 620px)" label={t("แผนที่สถานที่ทั้งหมด")}>
                {one && card(one)}
              </PointsMap>
              <div className="row wrap small" style={{ gap: 14 }}>
                {(
                  [
                    ["admin", t("แอดมินใส่หรือยืนยัน")],
                    ["agreed", t("ลูกค้าปักตรงกันแล้ว")],
                    ["rough", t("หอและตึก หมุดโดยประมาณ")],
                    ["spot", t("ร้านและจุดอื่น")],
                  ] as const
                ).map(([k, name]) => (
                  <span key={k} className="row" style={{ gap: 6 }}>
                    <span aria-hidden="true" style={{ width: 12, height: 12, borderRadius: 6, background: COLOR[k] }} />
                    {name} {shown.filter((p) => kindOf(p) === k).length.toLocaleString()}
                  </span>
                ))}
              </div>
              <span className="adm-help">{t("แตะจุดบนแผนที่เพื่อดูชื่อและแก้หมุด")}</span>
            </>
          )}
          {tab !== "map" && shown.slice(0, max).map(card)}
          {tab !== "map" && shown.length > max && (
            <button className="btn" style={{ alignSelf: "center" }} onClick={() => setMax(max + PAGE)}>
              {t("แสดงเพิ่ม เหลืออีก {0}", { 0: (shown.length - max).toLocaleString() })}
            </button>
          )}
        </div>
      </div>
    </>
  );
}
