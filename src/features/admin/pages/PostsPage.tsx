import { useEffect, useState } from "react";
import { api } from "@/lib/api.ts";
import { Link, navigate } from "@/app/router.tsx";
import { ErrorBox } from "@/components/ui.tsx";
import { Loading } from "../components/Skeleton.tsx";
import { dayTime } from "@/components/SupportThread.tsx";
import { toast } from "@/lib/motion.tsx";
import { t } from "@/lib/i18n.ts";
import { SITE_ORIGINS } from "@shared/sites.ts";
import { POST_CATEGORIES, type PostCategory } from "@shared/site-posts.ts";
import { PageHead } from "../components/AdminLayout.tsx";

type Row = {
  id: string;
  slug: string;
  title: string;
  category: PostCategory;
  status: "draft" | "published";
  publish_at: number | null;
  pinned: number;
  updated_at: number;
};
type Info = { owner: string; email: string; press: string; google: string };
type Data = { posts: Row[]; info: Info; now: number };

/** โพสต์เว็บกลาง: รายการข่าวและบล็อก + ชื่อเจ้าของและอีเมลที่แสดงบนเว็บ */
export default function PostsPage() {
  const [data, setData] = useState<Data | null>(null);
  const [info, setInfo] = useState<Info>({ owner: "", email: "", press: "", google: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<Data>("/admin/posts")
      .then((d) => {
        setData(d);
        setInfo(d.info);
      })
      .catch((e) => setError(e.message));
  }, []);

  async function create() {
    setBusy(true);
    try {
      navigate(`/admin/posts/${(await api<{ id: string }>("/admin/posts", { method: "POST" })).id}`);
    } catch (e: any) {
      setError(e.message);
      setBusy(false);
    }
  }
  async function saveInfo() {
    setBusy(true);
    setError(null);
    try {
      setInfo((await api<{ info: Info }>("/admin/site-info", { method: "PUT", json: info })).info);
      toast(t("บันทึกแล้ว"));
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  const field = (k: keyof Info, label: string, type = "text") => (
    <label className="field">
      {label}
      <input className="input" type={type} maxLength={120} value={info[k]} onChange={(e) => setInfo((v) => ({ ...v, [k]: e.target.value }))} />
    </label>
  );
  const status = (r: Row, now: number) =>
    r.status === "draft" ? t("ร่าง") : r.publish_at! > now ? t("ขึ้นเว็บ {0}", { 0: dayTime(r.publish_at!) }) : t("อยู่บนเว็บ");

  return (
    <div className="stack" style={{ gap: 16, maxWidth: 820 }}>
      <PageHead title={t("โพสต์เว็บกลาง")}>
        <div className="pe-row">
          <a className="btn sm" href={SITE_ORIGINS.customer + "/web/news"} target="_blank" rel="noopener">
            {t("เปิดหน้าข่าว")}
          </a>
          <button className="btn sm primary" disabled={busy} onClick={create}>
            {t("เขียนโพสต์ใหม่")}
          </button>
        </div>
      </PageHead>
      <ErrorBox message={error} />
      {!data ? (
        !error && <Loading />
      ) : (
        <>
          {data.posts.length === 0 ? (
            <div className="adm-empty">{t("ยังไม่มีโพสต์")}</div>
          ) : (
            <div className="adm-tbl-wrap">
              <table className="adm-tbl soft">
                <thead>
                  <tr>
                    <th>{t("โพสต์")}</th>
                    <th>{t("หมวด")}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.posts.map((r) => (
                    <tr key={r.id}>
                      <td>
                        <Link href={`/admin/posts/${r.id}`}>{r.title || t("ยังไม่มีชื่อ")}</Link>
                        <div className="adm-muted" style={{ fontSize: 12 }}>
                          {status(r, data.now)} · {r.pinned ? `${t("ปักหมุด")} · ` : ""}
                          {t("แก้ล่าสุด {0}", { 0: dayTime(r.updated_at) })}
                        </div>
                      </td>
                      <td>{t(POST_CATEGORIES[r.category])}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <section className="adm-card" aria-labelledby="site-h">
            <div className="adm-card-head">
              <h2 id="site-h">{t("ข้อมูลท้ายเว็บ")}</h2>
            </div>
            <span className="adm-help">{t("แสดงท้ายทุกหน้าของเว็บกลาง ช่องที่เว้นว่างจะไม่แสดง")}</span>
            {field("owner", t("เจ้าของเครื่องหมายการค้า (ชื่อคนหรือบริษัท)"))}
            {field("email", t("อีเมลติดต่อ"), "email")}
            {field("press", t("อีเมลสำหรับสื่อ"), "email")}
            {field("google", t("ชื่อไฟล์ยืนยันเว็บของ Google"))}
            <span className="adm-help">{t("จาก Search Console วิธี “ไฟล์ HTML” เช่น google1234abcd.html ไม่ต้องอัปโหลดไฟล์")}</span>
            <div className="adm-actions">
              <button className="btn primary" disabled={busy} onClick={saveInfo}>
                {t("บันทึก")}
              </button>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
