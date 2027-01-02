/** หน้าต่างตอนเปิดแอป: สวิตช์ทั้งระบบ และรายการทั้งหมด · แก้แต่ละอันที่ PopupEditPage */
import { useEffect, useState } from "react";
import { POPUP_KINDS, type PopupKind } from "@shared/home-extras.ts";
import { Link, navigate } from "@/app/router.tsx";
import { ErrorBox } from "@/components/ui.tsx";
import { api } from "@/lib/api.ts";
import { dayMonth } from "@/lib/day-month.ts";
import { locale, t } from "@/lib/i18n.ts";
import { toast } from "@/lib/motion.tsx";
import { PageHead } from "../components/AdminLayout.tsx";
import { ask } from "../components/Ask.tsx";
import { StateTag, stateOf } from "../components/HomeTimes.tsx";
import { Loading } from "../components/Skeleton.tsx";

export type PopupItem = {
  id: string;
  kind: PopupKind;
  layout: "card" | "poster";
  image_key: string | null;
  image_url: string | null;
  title: string;
  body: string;
  cta: string;
  target: string;
  shop_id: string | null;
  shop_name: string | null;
  audience: "all" | "new" | "ordered";
  often: "once" | "daily";
  starts_at: number;
  ends_at: number | null;
  status: string;
  seen: number;
  tapped: number;
};
export type PopupData = { on: boolean; now: number; popups: PopupItem[] };

export const spanText = (p: { starts_at: number; ends_at: number | null }) =>
  p.ends_at ? `${dayMonth(p.starts_at)} – ${dayMonth(p.ends_at)}` : t("ตั้งแต่ {0}", { 0: dayMonth(p.starts_at) });

/** ตัวเลขคนเห็น/คนกดในแถวรายการ */
export const SeenNums = ({ seen, tapped }: { seen: number; tapped: number }) => (
  <span className="nums">
    <span>
      <b>{seen.toLocaleString(locale())}</b>
      {t("คนเห็น")}
    </span>
    <span>
      <b>{tapped.toLocaleString(locale())}</b>
      {t("คนกด")}
    </span>
  </span>
);

export default function PopupsPage() {
  const [d, setD] = useState<PopupData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    api<PopupData>("/admin/home-extras/popups").then(setD, (e) => setError(e.message));
  }, []);
  async function run(path: string, init: { method: string; json?: unknown }, done: string) {
    setBusy(true);
    setError(null);
    try {
      setD(await api<PopupData>(`/admin/home-extras/popups${path}`, init));
      toast(done);
    } catch (e: any) {
      setError(t(e.message));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="hx-head">
        <PageHead title={t("หน้าต่างตอนเปิดแอป")} />
        <span className="adm-help">{t("ลูกค้าเห็นกลางจอหลังเปิดแอป คนละไม่เกิน 1 อันต่อวัน")}</span>
        <button type="button" className="btn primary" onClick={() => navigate("/admin/popups/new")}>
          {t("สร้างอันใหม่")}
        </button>
      </div>
      <ErrorBox message={error} />
      {!d ? (
        !error && <Loading kind="table" />
      ) : (
        <>
          <label className="card hx-switch">
            <span>
              <strong>{t("เปิดใช้ทั้งระบบ")}</strong>
              <small>{d.on ? t("เปิดอยู่ ลูกค้าเห็นอันที่กำลังแสดง") : t("ปิดอยู่ ลูกค้าไม่เห็นอันไหนเลย")}</small>
            </span>
            <input
              type="checkbox"
              role="switch"
              className="toggle"
              checked={d.on}
              disabled={busy}
              onChange={(e) => run("/switch", { method: "PUT", json: { on: e.target.checked } }, e.target.checked ? t("เปิดแล้ว") : t("ปิดแล้ว"))}
            />
          </label>
          {d.popups.length ? (
            <ul className="card hx-list">
              {d.popups.map((p) => {
                const state = stateOf(p, d.now);
                return (
                  <li key={p.id}>
                    <span className="pic">{p.image_url && <img src={p.image_url} alt="" loading="lazy" />}</span>
                    <span className="who">
                      <strong>
                        {p.title || t("ยังไม่มีหัวข้อ")} <StateTag state={state} />
                      </strong>
                      <small>{[t(POPUP_KINDS[p.kind] ?? p.kind), p.shop_name, spanText(p)].filter(Boolean).join(" · ")}</small>
                    </span>
                    <SeenNums seen={p.seen} tapped={p.tapped} />
                    <span className="acts">
                      {p.status === "on" && state !== "over" && (
                        <button type="button" className="btn sm" disabled={busy} onClick={() => run(`/${p.id}/stop`, { method: "POST" }, t("หยุดแสดงแล้ว"))}>
                          {state === "wait" ? t("ยกเลิกเวลา") : t("หยุด")}
                        </button>
                      )}
                      {p.status !== "on" && (
                        <button
                          type="button"
                          className="btn sm"
                          disabled={busy}
                          onClick={async () => {
                            if (
                              await ask({
                                title: t("ลบ {0}?", { 0: p.title || t("ยังไม่มีหัวข้อ") }),
                                body: t("ตัวเลขคนเห็นและคนกดจะหายด้วย"),
                                ok: t("ลบ"),
                                danger: true,
                              })
                            )
                              void run(`/${p.id}`, { method: "DELETE" }, t("ลบแล้ว"));
                          }}
                        >
                          {t("ลบ")}
                        </button>
                      )}
                      <Link href={`/admin/popups/${p.id}`} className="btn sm">
                        {state === "over" || state === "stopped" ? t("ใช้อีกครั้ง") : t("แก้ไข")}
                      </Link>
                    </span>
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="empty">{t("ยังไม่มีหน้าต่าง กดสร้างอันใหม่")}</div>
          )}
          <p className="adm-help">{t("มีหลายอันพร้อมกัน: ข่าวจากทีมงานขึ้นก่อน แล้วโปรโมชันของเรา แล้วโฆษณาร้าน · ตัวเลขนับคนละครั้ง เก็บ 90 วัน")}</p>
        </>
      )}
    </>
  );
}
