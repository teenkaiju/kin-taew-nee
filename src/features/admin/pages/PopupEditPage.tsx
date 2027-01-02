/** สร้างหรือแก้หน้าต่างตอนเปิดแอป · พิมพ์แล้วเห็นตัวอย่างทางขวาทันที */
import { useEffect, useState } from "react";
import { POPUP_KINDS, type Popup } from "@shared/home-extras.ts";
import { Link, navigate } from "@/app/router.tsx";
import { PopupCard } from "@/components/PopupCard.tsx";
import { ErrorBox } from "@/components/ui.tsx";
import { api } from "@/lib/api.ts";
import { t } from "@/lib/i18n.ts";
import { toast } from "@/lib/motion.tsx";
import { Seg } from "../components/Charts.tsx";
import { HomePicture } from "../components/HomePicture.tsx";
import { HomeTarget } from "../components/HomeTarget.tsx";
import { HomeTimes, stateOf } from "../components/HomeTimes.tsx";
import { ShopPicker, type PickShop } from "../components/ShopPicker.tsx";
import { Loading } from "../components/Skeleton.tsx";
import type { PopupData, PopupItem } from "./PopupsPage.tsx";

type Form = Omit<PopupItem, "id" | "starts_at" | "status" | "seen" | "tapped"> & { starts_at: number | null };
const EMPTY: Form = {
  kind: "ours",
  layout: "card",
  image_key: null,
  image_url: null,
  title: "",
  body: "",
  cta: "",
  target: "",
  shop_id: null,
  shop_name: null,
  audience: "all",
  often: "once",
  starts_at: null,
  ends_at: null,
};
const CTA: Record<string, string> = { ours: "ดูเลย", ad: "ดูร้าน", news: "รับทราบ" };

export default function PopupEditPage({ id }: { id: string }) {
  const [f, setF] = useState<Form | null>(id === "new" ? EMPTY : null);
  const [live, setLive] = useState(false);
  const [shops, setShops] = useState<PickShop[] | null>(null);
  const [groups, setGroups] = useState<{ id: string; title: string; kind: string }[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    api<{ shops: PickShop[] }>("/admin/shops?status=approved").then(
      (r) => setShops(r.shops),
      () => setShops([])
    );
    api<{ groups: typeof groups }>("/admin/home-extras/groups").then(
      (r) => setGroups(r.groups.filter((g) => g.kind === "shops")),
      () => {}
    );
    if (id !== "new")
      api<PopupData>("/admin/home-extras/popups").then(
        (r) => {
          const p = r.popups.find((x) => x.id === id);
          if (!p) return setError(t("ไม่พบอันนี้แล้ว"));
          const state = stateOf(p, r.now);
          setLive(state === "on");
          // จบแล้วเอามาใช้อีกครั้ง: เลือกเวลาใหม่
          setF(state === "over" || state === "stopped" ? { ...p, starts_at: null, ends_at: null } : p);
        },
        (e) => setError(e.message)
      );
  }, [id]);
  if (!f) return error ? <ErrorBox message={error} /> : <Loading />;
  const set = (patch: Partial<Form>) => setF({ ...f, ...patch });
  const poster = f.layout === "poster" && f.kind !== "news";
  async function save(status: "on" | "draft") {
    setBusy(true);
    setError(null);
    try {
      await api(`/admin/home-extras/popups/${id}`, { method: "PUT", json: { ...f, cta: f!.cta || t(CTA[f!.kind]), status } });
      toast(status === "draft" ? t("บันทึกร่างแล้ว") : t("บันทึกแล้ว"));
      navigate("/admin/popups");
    } catch (e: any) {
      setError(t(e.message));
      scrollTo(0, 0);
    } finally {
      setBusy(false);
    }
  }
  const show: Popup = {
    ...f,
    id: "preview",
    layout: poster ? "poster" : "card",
    title: f.title || t("หัวข้อ"),
    cta: f.cta || t(CTA[f.kind]),
  };
  return (
    <div className="hx-edit">
      <div className="hx-head">
        <Link href="/admin/popups" className="btn sm">
          {t("กลับ")}
        </Link>
        <h1>{id === "new" ? t("สร้างหน้าต่างตอนเปิดแอป") : t("แก้หน้าต่างตอนเปิดแอป")}</h1>
        <button type="button" className="btn" disabled={busy} onClick={() => save("draft")}>
          {live ? t("หยุดและเก็บเป็นร่าง") : t("บันทึกร่าง")}
        </button>
        <button type="button" className="btn primary" disabled={busy} onClick={() => save("on")}>
          {f.starts_at && f.starts_at * 1000 > Date.now() ? t("ตั้งเวลาแสดง") : t("แสดงเลย")}
        </button>
      </div>
      <ErrorBox message={error} />
      <div className="hx-cols">
        <section className="card stack">
          <div className="field">
            {t("ประเภท")}
            <Seg label={t("ประเภท")} value={f.kind} options={Object.entries(POPUP_KINDS) as [Form["kind"], string][]} onChange={(kind) => set({ kind })} />
          </div>
          {f.kind === "ad" && (
            <>
              <p className="adm-help">{t('ขึ้นป้าย "โฆษณา" ให้เอง · ยังไม่ได้ตั้งราคา Token ระบบจึงไม่หักเงินร้าน')}</p>
              {f.shop_id ? (
                <button type="button" className="btn" onClick={() => set({ shop_id: null, shop_name: null })}>
                  {f.shop_name ?? shops?.find((s) => s.id === f.shop_id)?.name} · {t("เปลี่ยนร้าน")}
                </button>
              ) : (
                <ShopPicker shops={shops} onPick={(s) => set({ shop_id: s.id, shop_name: s.name })} />
              )}
            </>
          )}
          {f.kind !== "news" && (
            <div className="field">
              {t("แบบของรูป")}
              <Seg
                label={t("แบบของรูป")}
                value={f.layout}
                options={[
                  ["card", "รูป + ข้อความ 4:3"],
                  ["poster", "โปสเตอร์เต็ม 3:4"],
                ]}
                onChange={(layout) => layout !== f.layout && set({ layout, image_key: null, image_url: null })}
              />
            </div>
          )}
          <div className="field">
            {f.kind === "news" ? t("รูป (ไม่ใส่ก็ได้)") : t("รูปของเรา")}
            <HomePicture
              use={poster ? "poster" : "popup"}
              url={f.image_url}
              onDone={(r) => set({ image_key: r.key, image_url: r.url })}
              onClear={() => set({ image_key: null, image_url: null })}
            />
          </div>
          <label className="field">
            <span className="hx-count">
              {t("หัวข้อ")} <small>{f.title.length}/40</small>
            </span>
            <input className="input" maxLength={40} value={f.title} onChange={(e) => set({ title: e.target.value })} />
            {poster && <span className="adm-help">{t("โปสเตอร์ไม่แสดงหัวข้อบนจอ ใช้ให้โปรแกรมอ่านจออ่านแทนรูป")}</span>}
          </label>
          {!poster && (
            <label className="field">
              <span className="hx-count">
                {t("ข้อความ")} <small>{f.body.length}/90</small>
              </span>
              <textarea className="input" rows={2} maxLength={90} value={f.body} onChange={(e) => set({ body: e.target.value })} />
            </label>
          )}
          <label className="field">
            {t("ปุ่ม")}
            <input className="input" maxLength={20} value={f.cta} placeholder={t(CTA[f.kind])} onChange={(e) => set({ cta: e.target.value })} />
          </label>
          {f.kind !== "ad" && (
            <HomeTarget value={f.target} onChange={(target) => set({ target })} shops={shops} groups={groups} none={t("ไม่ไปไหน แค่ปิดหน้าต่าง")} />
          )}
          <HomeTimes start={f.starts_at} end={f.ends_at} onChange={(starts_at, ends_at) => set({ starts_at, ends_at })} />
          <div className="field">
            {t("ให้ใครเห็น")}
            <Seg
              label={t("ให้ใครเห็น")}
              value={f.audience}
              options={[
                ["all", "ทุกคน"],
                ["new", "ยังไม่เคยสั่ง"],
                ["ordered", "เคยสั่งแล้ว"],
              ]}
              onChange={(audience) => set({ audience })}
            />
          </div>
          <div className="field">
            {t("แสดงบ่อยแค่ไหน")}
            <Seg
              label={t("แสดงบ่อยแค่ไหน")}
              value={f.often}
              options={[
                ["once", "คนละครั้งเดียว"],
                ["daily", "วันละครั้ง จนกว่าจะกด"],
              ]}
              onChange={(often) => set({ often })}
            />
          </div>
        </section>
        <aside className="hx-preview dark" aria-label={t("ลูกค้าเห็นแบบนี้")}>
          <strong>{t("ลูกค้าเห็นแบบนี้")}</strong>
          <div inert>
            <PopupCard p={show} onGo={() => {}} onNever={() => {}} onClose={() => {}} />
          </div>
        </aside>
      </div>
    </div>
  );
}
