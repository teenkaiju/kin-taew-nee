import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api.ts";
import { Link } from "@/app/router.tsx";
import { ErrorBox } from "@/components/ui.tsx";
import { Stars } from "@/components/Stars.tsx";
import { t } from "@/lib/i18n.ts";
import { toast } from "@/lib/motion.tsx";
import { whenTH } from "../lib/format.ts";
import type { Review } from "./ReviewList.tsx";
import { PageHead } from "./AdminLayout.tsx";
import { Loading } from "./Skeleton.tsx";

type Data = {
  review: Review & { customer_id: string; code: string; edited_at: number | null; auto_hidden: boolean; suspended: number };
  reports: { reason: string; part: string | null; created_at: number; by_shop: number }[];
  past: { reviews: number; removed: number } | null;
};
type Pick = "keep" | "hide" | "delete";

/** พิจารณารีวิวที่ถูกรายงาน หรือที่ระบบซ่อนไว้เพราะคำหยาบ: อ่าน แล้วเลือกว่าจะทำอะไรต่อ */
export function ReviewDecide({ id, onDone }: { id: string; onDone: () => void }) {
  const [d, setD] = useState<Data | null>(null);
  const [pick, setPick] = useState<Pick | null>(null);
  const [note, setNote] = useState("");
  const [warn, setWarn] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => {
    api<Data>(`/admin/reviews/${id}`)
      .then(setD)
      .catch((e) => setError(e.message));
  }, [id]);
  useEffect(load, [load]);
  if (!d) return error ? <ErrorBox message={error} /> : <Loading />;
  const r = d.review;
  const CHOICES: [Pick, string, string][] = [
    ["keep", r.hidden_at ? t("แสดงรีวิว") : t("ปล่อยไว้ ไม่ผิดกติกา"), t("ทุกคนเห็นและนับดาวตามปกติ")],
    ["hide", r.hidden_at ? t("ซ่อนต่อไป") : t("ซ่อนรีวิว"), t("ไม่มีใครเห็น ไม่นับดาว เอากลับมาได้")],
    ["delete", t("ลบถาวร"), t("เอากลับมาไม่ได้ คนเขียนได้รับแจ้งพร้อมเหตุผล")],
  ];
  async function save() {
    if (!pick) return;
    setBusy(true);
    setError(null);
    try {
      if (pick === "delete") await api(`/admin/reviews/${id}/delete`, { method: "POST", json: { note } });
      else await api(`/admin/reviews/${id}/decide`, { method: "POST", json: { action: pick, note, warn: pick === "hide" && warn } });
      toast(pick === "keep" ? t("รีวิวอยู่ต่อ ปิดเรื่องแล้ว") : pick === "hide" ? t("ซ่อนรีวิวแล้ว") : t("ลบรีวิวแล้ว"));
      onDone();
    } catch (e: any) {
      setError(e.message);
      setBusy(false);
    }
  }
  return (
    <section className="adm-card" style={{ gap: 16 }}>
      <PageHead title={t("รีวิวรอพิจารณา")} />
      <div className="stack" style={{ gap: 4 }}>
        <span>
          <strong>{r.name}</strong> <Link href={`/admin/shop/${r.shop_id}?tab=reviews`}>{r.shop_name}</Link>{" "}
          <span className="adm-muted">
            · #{r.code} · {whenTH(r.edited_at ?? r.created_at)}
          </span>
        </span>
        <Stars value={r.rating} size={18} />
        {r.body ? <p className="adm-quote">{r.body}</p> : <span className="adm-muted">{t("ให้ดาวอย่างเดียว ไม่มีข้อความ")}</span>}
        {r.reply && (
          <p className="adm-quote">
            <strong>{t("ร้านตอบ")}</strong> {r.reply}
          </p>
        )}
      </div>
      <div className="adm-lines">
        {r.auto_hidden && <span>{t("ระบบซ่อนไว้เพราะมีคำหยาบ คำที่เจอถูกแทนด้วย ***")}</span>}
        {d.reports.map((x, i) => (
          <span key={i}>
            {x.by_shop ? t("ร้านแจ้ง: {0}", { 0: x.reason }) : t("ผู้ใช้แจ้ง: {0}", { 0: x.reason })}
            {x.part === "reply" ? ` (${t("แจ้งคำตอบของร้าน")})` : ""} <span className="adm-muted">· {whenTH(x.created_at)}</span>
          </span>
        ))}
        <span className="adm-muted">
          {t("คนเขียนเคยรีวิว {0} ครั้ง โดนซ่อนหรือลบ {1} ครั้ง", { 0: d.past?.reviews ?? 0, 1: d.past?.removed ?? 0 })}
          {r.suspended ? ` · ${t("บัญชีถูกระงับ")}` : ""}
        </span>
      </div>
      <fieldset className="adm-ticks adm-picks3">
        <legend>{t("จะทำอะไรกับรีวิวนี้")}</legend>
        {CHOICES.map(([k, label, sub]) => (
          <label key={k} className={pick === k ? "on" : ""}>
            <input type="radio" name={`decide-${id}`} checked={pick === k} onChange={() => setPick(k)} />
            <span>
              <strong>{label}</strong>
              <small>{sub}</small>
            </span>
          </label>
        ))}
      </fieldset>
      {pick && pick !== "keep" && (
        <div className="stack an-reveal" style={{ gap: 8 }}>
          <label className="field">
            {pick === "delete" ? t("เหตุผล (ลูกค้าจะเห็น)") : t("จดเหตุผลไว้ (แอดมินเห็นกันเอง)")}
            <input className="input" value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} />
          </label>
          {pick === "hide" && (
            <label className="adm-tick1">
              <input type="checkbox" checked={warn} onChange={(e) => setWarn(e.target.checked)} />
              {t("ส่งคำเตือนให้คนเขียนใช้คำสุภาพ")}
            </label>
          )}
        </div>
      )}
      <ErrorBox message={error} />
      <div className="adm-actions">
        <button
          type="button"
          className={`btn ${pick === "delete" ? "stop" : "primary"}`}
          disabled={!pick || busy || (pick === "delete" && note.trim().length < 3)}
          onClick={save}
        >
          {pick === "delete" ? t("ลบรีวิว") : t("บันทึกผล")}
        </button>
        <Link className="btn" href={`/admin/support?user=${r.customer_id}`}>
          {t("ทักลูกค้า")}
        </Link>
        <Link className="btn" href={`/admin/users?id=${r.customer_id}`}>
          {t("ดูบัญชีหรือระงับ")}
        </Link>
      </div>
    </section>
  );
}
