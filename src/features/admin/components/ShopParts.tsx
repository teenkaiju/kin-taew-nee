/** แท็บเมนูและคนในร้านของหน้ารายละเอียดร้าน (แคนวาส AD-Shop-menu, AD-Shop-staff) · ดูอย่างเดียว แก้ผ่าน "ช่วยตั้งค่าร้าน" */
import { useEffect, useState } from "react";
import { api } from "@/lib/api.ts";
import { Link } from "@/app/router.tsx";
import { ErrorBox } from "@/components/ui.tsx";
import { locale, t } from "@/lib/i18n.ts";
import { Loading } from "./Skeleton.tsx";
import { span } from "./Overview.tsx";

function useGet<T>(path: string) {
  const [d, setD] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    api<T>(path)
      .then(setD)
      .catch((e) => setError(e.message));
  }, [path]);
  return [d, error] as const;
}

type Item = { id: string; name: string; price: number; available: number; image_url: string | null };
export function ShopMenu({ id }: { id: string }) {
  const [d, error] = useGet<{ items: Item[] }>(`/admin/shop/${id}/menu`);
  if (!d) return error ? <ErrorBox message={error} /> : <Loading kind="table" />;
  const off = d.items.filter((m) => !m.available).length;
  const bare = d.items.filter((m) => !m.image_url).length;
  return (
    <section className="adm-section" style={{ gap: 14 }}>
      <div className="adm-card-head">
        <span className="adm-muted">{t("ขายอยู่ {0} หมด {1} ไม่มีรูป {2} เมนู", { 0: d.items.length - off, 1: off, 2: bare })}</span>
        <Link className="btn" href={`/admin/help/${id}`}>
          {t("ช่วยแก้เมนู")}
        </Link>
      </div>
      {!d.items.length ? (
        <div className="empty">{t("ร้านยังไม่ลงเมนู")}</div>
      ) : (
        <div className="adm-tbl-wrap">
          <table className="adm-tbl fit">
            <thead>
              <tr>
                <th scope="col">{t("เมนู")}</th>
                <th scope="col">{t("ราคา")}</th>
                <th scope="col">{t("รูป")}</th>
                <th scope="col">{t("สถานะ")}</th>
              </tr>
            </thead>
            <tbody>
              {d.items.map((m) => (
                <tr key={m.id}>
                  <td>
                    <strong>{m.name}</strong>
                  </td>
                  <td className="nw">{t("{0} บาท", { 0: (m.price / 100).toLocaleString(locale()) })}</td>
                  <td>
                    {m.image_url ? <img className="adm-thumb" src={m.image_url} alt="" loading="lazy" /> : <span className="adm-muted">{t("ยังไม่มี")}</span>}
                  </td>
                  <td>
                    <span className={`adm-tag ${m.available ? "ok" : "bad"}`}>{m.available ? t("ขายอยู่") : t("หมด")}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

type Person = { id: string; name: string; role: string; on_duty: boolean | null; delivering: boolean; seen_at: number | null };
const ROLE: Record<string, string> = { owner: "เจ้าของ", front: "หน้าร้าน", delivery: "คนส่ง" };
export function ShopPeople({ id }: { id: string }) {
  const [d, error] = useGet<{ people: Person[]; now: number }>(`/admin/shop/${id}/people`);
  if (!d) return error ? <ErrorBox message={error} /> : <Loading kind="table" />;
  const state = (p: Person): [string, string] =>
    p.delivering ? ["warn", t("กำลังส่ง")] : p.seen_at && d.now - p.seen_at < 300 ? ["ok", t("ออนไลน์")] : p.on_duty ? ["ok", t("รับงานอยู่")] : ["", t("ไม่อยู่")];
  return (
    <div className="adm-tbl-wrap">
      <table className="adm-tbl fit">
        <thead>
          <tr>
            <th scope="col">{t("ชื่อ")}</th>
            <th scope="col">{t("หน้าที่")}</th>
            <th scope="col">{t("เข้าใช้ล่าสุด")}</th>
            <th scope="col">{t("ตอนนี้")}</th>
          </tr>
        </thead>
        <tbody>
          {d.people.map((p) => (
            <tr key={p.id}>
              <td>
                <strong>{p.name}</strong>
              </td>
              <td>{t(ROLE[p.role] ?? p.role)}</td>
              <td>{p.seen_at ? t("{0}ที่แล้ว", { 0: span(Math.max(60, d.now - p.seen_at)) }) : "–"}</td>
              <td>
                <span className={`adm-tag ${state(p)[0]}`}>{state(p)[1]}</span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
