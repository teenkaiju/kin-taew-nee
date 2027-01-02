/** ชุดการ์ดทั้งหมด แยกตามหน้า · ลูกศรสลับลำดับ (สุดจุดแล้ว = ย้ายไปจุดถัดไป) */
import { useEffect, useState } from "react";
import { GROUP_PAGES, HOME_SPOTS, type GroupPage, type HomeSpot, type Tile } from "@shared/home-extras.ts";
import { Link, navigate } from "@/app/router.tsx";
import { ErrorBox } from "@/components/ui.tsx";
import { api } from "@/lib/api.ts";
import { t } from "@/lib/i18n.ts";
import { toast } from "@/lib/motion.tsx";
import { PageHead } from "../components/AdminLayout.tsx";
import { ask } from "../components/Ask.tsx";
import { StateTag, stateOf } from "../components/HomeTimes.tsx";
import { Loading } from "../components/Skeleton.tsx";
import { SeenNums, spanText } from "./PopupsPage.tsx";

export type TileItem = Tile & { image_key: string | null };
export type GroupItem = {
  id: string;
  kind: "shops" | "tiles";
  title: string;
  sub: string;
  cover: "text" | "left" | "wide";
  image_key: string | null;
  image_url: string | null;
  color: string;
  rule: string | null;
  shop_ids: string[];
  tiles: TileItem[];
  page: GroupPage;
  spot: string;
  paid: boolean;
  starts_at: number;
  ends_at: number | null;
  status: string;
  seen: number;
  tapped: number;
};
export type GroupData = { now: number; groups: GroupItem[] };
const ORDER = Object.keys(HOME_SPOTS);

export default function GroupsPage() {
  const [d, setD] = useState<GroupData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    api<GroupData>("/admin/home-extras/groups").then(setD, (e) => setError(e.message));
  }, []);
  async function run(path: string, init: { method: string; json?: unknown }, done?: string) {
    setBusy(true);
    setError(null);
    try {
      setD(await api<GroupData>(`/admin/home-extras/groups/${path}`, init));
      if (done) toast(done);
    } catch (e: any) {
      setError(t(e.message));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="hx-head">
        <PageHead title={t("ชุดการ์ด")} />
        <span className="adm-help">{t("กดลูกศรเพื่อสลับลำดับในหน้าเดียวกัน")}</span>
        <button type="button" className="btn primary" onClick={() => navigate("/admin/groups/new")}>
          {t("สร้างชุดใหม่")}
        </button>
      </div>
      <ErrorBox message={error} />
      {!d
        ? !error && <Loading kind="table" />
        : (Object.keys(GROUP_PAGES) as GroupPage[]).map((page) => {
            // ลำดับเดียวกับที่ลูกค้าเห็น: ตามจุดในหน้าแรก แล้วตามลำดับ
            const list = d.groups.filter((g) => g.page === page).sort((a, b) => ORDER.indexOf(a.spot) - ORDER.indexOf(b.spot));
            return (
              <section key={page} className="stack" style={{ gap: 8 }}>
                <h2 className="hx-page">{t(GROUP_PAGES[page])}</h2>
                {!list.length ? (
                  <div className="card adm-help">{t("ยังไม่มีชุดการ์ด")}</div>
                ) : (
                  <ul className="card hx-list">
                    {list.map((g, i) => {
                      const state = stateOf(g, d.now);
                      const first = i === 0 && (page !== "home" || g.spot === ORDER[0]);
                      const end = i === list.length - 1 && (page !== "home" || g.spot === ORDER[ORDER.length - 1]);
                      const name = g.title || t("ยังไม่มีชื่อ");
                      return (
                        <li key={g.id}>
                          <span className="mv">
                            {[true, false].map((up) => (
                              <button
                                key={String(up)}
                                type="button"
                                disabled={busy || (up ? first : end)}
                                aria-label={up ? t("เลื่อน {0} ขึ้น", { 0: name }) : t("เลื่อน {0} ลง", { 0: name })}
                                onClick={() => run(`${g.id}/move`, { method: "POST", json: { up } })}
                              >
                                <svg
                                  width="20"
                                  height="20"
                                  viewBox="0 0 24 24"
                                  fill="none"
                                  stroke="currentColor"
                                  strokeWidth="2.2"
                                  strokeLinecap="round"
                                  aria-hidden="true"
                                >
                                  <path d={up ? "M6 15l6-6 6 6" : "M6 9l6 6 6-6"} />
                                </svg>
                              </button>
                            ))}
                          </span>
                          <span className="who">
                            <strong>
                              {name} <StateTag state={state} />
                            </strong>
                            <small>
                              {[g.kind === "tiles" ? t("การ์ดลัด") : t("ชุดร้าน"), page === "home" && t(HOME_SPOTS[g.spot as HomeSpot] ?? ""), spanText(g)]
                                .filter(Boolean)
                                .join(" · ")}
                            </small>
                          </span>
                          <SeenNums seen={g.seen} tapped={g.tapped} />
                          <span className="acts">
                            {g.status === "on" && state !== "over" ? (
                              <button type="button" className="btn sm" disabled={busy} onClick={() => run(`${g.id}/stop`, { method: "POST" }, t("หยุดแสดงแล้ว"))}>
                                {t("หยุด")}
                              </button>
                            ) : (
                              <button
                                type="button"
                                className="btn sm"
                                disabled={busy}
                                onClick={async () => {
                                  if (!(await ask({ title: t("ลบ {0}?", { 0: name }), body: t("ตัวเลขคนเห็นและคนกดจะหายด้วย"), ok: t("ลบ"), danger: true })))
                                    return;
                                  // จบตามเวลาแล้วแต่ยังเปิดอยู่: หยุดก่อนจึงลบได้
                                  if (g.status === "on") await run(`${g.id}/stop`, { method: "POST" });
                                  void run(g.id, { method: "DELETE" }, t("ลบแล้ว"));
                                }}
                              >
                                {t("ลบ")}
                              </button>
                            )}
                            <Link href={`/admin/groups/${g.id}`} className="btn sm">
                              {t("แก้ไข")}
                            </Link>
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            );
          })}
    </>
  );
}
