/** สร้างหรือแก้ชุดการ์ด · ตัวอย่างทางขวาเปลี่ยนตามทันที และกด "วางตรงนี้" เพื่อเลือกตำแหน่งในหน้าแรก */
import { useEffect, useState } from "react";
import {
  DEFAULT_COLOR,
  GROUP_MAX_SHOPS,
  GROUP_PAGES,
  HOME_SPOTS,
  isHex,
  RULES,
  TILE_ICONS,
  TILES_MAX,
  type Group,
  type GroupPage,
  type HomeSpot,
  type Rule,
} from "@shared/home-extras.ts";
import { Link, navigate } from "@/app/router.tsx";
import { ErrorBox } from "@/components/ui.tsx";
import { GroupStrip, TILE_PATHS } from "@/features/customer/components/HomeGroups.tsx";
import type { ShopSummary } from "@/features/customer/components/ShopCard.tsx";
import { api } from "@/lib/api.ts";
import { t } from "@/lib/i18n.ts";
import { toast } from "@/lib/motion.tsx";
import { Seg } from "../components/Charts.tsx";
import { ColorPick } from "../components/ColorPick.tsx";
import { HomePicture } from "../components/HomePicture.tsx";
import { HomeTarget } from "../components/HomeTarget.tsx";
import { HomeTimes, stateOf } from "../components/HomeTimes.tsx";
import { ShopPicker, type PickShop } from "../components/ShopPicker.tsx";
import { Loading } from "../components/Skeleton.tsx";
import type { GroupData, GroupItem, TileItem } from "./GroupsPage.tsx";

type Form = Omit<GroupItem, "id" | "starts_at" | "status" | "seen" | "tapped"> & { starts_at: number | null };
const TILE: TileItem = { title: "", sub: "", icon: "star", image_key: null, image_url: null, target: "" };
const EMPTY: Form = {
  kind: "shops",
  title: "",
  sub: "",
  cover: "text",
  image_key: null,
  image_url: null,
  color: DEFAULT_COLOR,
  rule: "free",
  shop_ids: [],
  tiles: [
    { ...TILE, title: "ร้านส่งฟรี", icon: "truck", target: "group:free" },
    { ...TILE, title: "มีโค้ดลด", icon: "ticket", target: "group:code" },
    { ...TILE, title: "ร้านเปิดใหม่", icon: "shop", target: "group:new" },
  ],
  page: "home",
  spot: "banner",
  paid: false,
  starts_at: null,
  ends_at: null,
};
const SPOTS = Object.keys(HOME_SPOTS) as HomeSpot[];
const ICON_NAMES: Record<string, string> = { truck: "รถส่ง", ticket: "โค้ด", shop: "ร้าน", star: "ดาว", bowl: "ชามอาหาร", gift: "ของขวัญ" };

export default function GroupEditPage({ id }: { id: string }) {
  const [f, setF] = useState<Form | null>(id === "new" ? EMPTY : null);
  const [live, setLive] = useState(false);
  const [others, setOthers] = useState<GroupItem[]>([]);
  const [shops, setShops] = useState<PickShop[] | null>(null);
  const [cards, setCards] = useState<ShopSummary[]>([]);
  const [matched, setMatched] = useState<Partial<Record<Rule, string[]>>>({});
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    api<{ shops: PickShop[] }>("/admin/shops?status=approved").then(
      (r) => setShops(r.shops),
      () => setShops([])
    );
    api<{ shops: ShopSummary[] }>("/shops").then(
      (r) => setCards(r.shops),
      () => {}
    );
    api<GroupData>("/admin/home-extras/groups").then(
      (r) => {
        setOthers(r.groups.filter((g) => g.kind === "shops" && g.id !== id));
        if (id === "new") return;
        const g = r.groups.find((x) => x.id === id);
        if (!g) return setError(t("ไม่พบชุดนี้แล้ว"));
        const state = stateOf(g, r.now);
        setLive(state === "on");
        setF({ ...g, tiles: g.tiles.length ? g.tiles : EMPTY.tiles, ...(state === "over" ? { starts_at: null, ends_at: null } : {}) });
      },
      (e) => setError(e.message)
    );
  }, [id]);
  const rule = (f?.rule ?? null) as Rule | null;
  useEffect(() => {
    if (rule && !matched[rule])
      api<{ shop_ids: string[] }>(`/admin/home-extras/rule/${rule}`).then(
        (r) => setMatched((m) => ({ ...m, [rule]: r.shop_ids })),
        () => {}
      );
  }, [rule]);
  if (!f) return error ? <ErrorBox message={error} /> : <Loading />;
  const set = (patch: Partial<Form>) => setF({ ...f, ...patch });
  const setTile = (i: number, patch: Partial<TileItem>) => set({ tiles: f.tiles.map((x, j) => (j === i ? { ...x, ...patch } : x)) });
  const inGroup = rule ? (matched[rule] ?? []) : f.shop_ids;
  const spot = SPOTS.includes(f.spot as HomeSpot) ? (f.spot as HomeSpot) : "banner";
  const at = SPOTS.indexOf(spot);
  async function save(status: "on" | "draft") {
    setBusy(true);
    setError(null);
    try {
      await api(`/admin/home-extras/groups/${id}`, { method: "PUT", json: { ...f, status } });
      toast(status === "draft" ? t("บันทึกร่างแล้ว") : t("บันทึกแล้ว"));
      navigate("/admin/groups");
    } catch (e: any) {
      setError(t(e.message));
      scrollTo(0, 0);
    } finally {
      setBusy(false);
    }
  }
  // ร้านตัวอย่างในรูป: ร้านในชุดจริง ยังไม่มี = ร้านแรก ๆ ในระบบ
  const sample = inGroup.length ? inGroup : cards.slice(0, 3).map((s) => s.id);
  const g: Group = {
    ...f,
    id: "preview",
    title: f.title || t("ชื่อชุด"),
    cover: f.image_url ? f.cover : "text",
    color: isHex(f.color) ? f.color : DEFAULT_COLOR,
    ad: f.paid && !rule,
    tag: rule && rule !== "rating" ? RULES[rule] : null,
    shop_ids: sample,
  };
  const strip = <GroupStrip g={g} shops={cards} preview />;
  const put = (s: HomeSpot) =>
    s === spot ? (
      <div className="hx-here" inert>
        {strip}
      </div>
    ) : (
      <button type="button" className="hx-drop" onClick={() => set({ spot: s })} aria-label={t("วางตรงนี้ {0}", { 0: t(HOME_SPOTS[s]) })}>
        + {t("วางตรงนี้")}
      </button>
    );
  return (
    <div className="hx-edit">
      <div className="hx-head">
        <Link href="/admin/groups" className="btn sm">
          {t("กลับ")}
        </Link>
        <h1>{id === "new" ? t("สร้างชุดการ์ด") : t("แก้ชุดการ์ด")}</h1>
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
            {t("รูปแบบ")}
            <Seg
              label={t("รูปแบบ")}
              value={f.kind}
              options={[
                ["shops", "ชุดร้าน"],
                ["tiles", "การ์ดลัด"],
              ]}
              onChange={(kind) => set({ kind })}
            />
          </div>
          <div className="hx-two">
            <label className="field">
              <span className="hx-count">
                {t("ชื่อชุด")} <small>{f.title.length}/24</small>
              </span>
              <input className="input" maxLength={24} value={f.title} onChange={(e) => set({ title: e.target.value })} />
              {f.kind === "tiles" && <span className="adm-help">{t("ไม่แสดงบนจอ ใช้ให้โปรแกรมอ่านจอและในหน้ารายการ")}</span>}
            </label>
            {f.kind === "shops" && (
              <label className="field">
                <span className="hx-count">
                  {t("ข้อความสั้น")} <small>{f.sub.length}/30</small>
                </span>
                <input className="input" maxLength={30} value={f.sub} onChange={(e) => set({ sub: e.target.value })} />
              </label>
            )}
          </div>
          {f.kind === "shops" && (
            <div className="field">
              {t("หน้าปก")}
              <Seg
                label={t("หน้าปก")}
                value={f.cover}
                options={[
                  ["text", "ใช้ข้อความ"],
                  ["left", "รูปของเรา ด้านซ้าย"],
                  ["wide", "รูปของเรา เต็มแถบ"],
                ]}
                onChange={(cover) => cover !== f.cover && set({ cover, image_key: null, image_url: null })}
              />
              {f.cover !== "text" && <HomePicture use={f.cover} url={f.image_url} onDone={(r) => set({ image_key: r.key, image_url: r.url })} />}
            </div>
          )}
          <div className="field">
            {t("สีพื้น")}
            <ColorPick value={f.color} onChange={(color) => set({ color })} />
          </div>
          {f.kind === "shops" ? (
            <>
              <div className="field">
                {t("ร้านในชุด")}
                <Seg
                  label={t("ร้านในชุด")}
                  value={rule ? "auto" : "pick"}
                  options={[
                    ["auto", "ระบบเลือกให้"],
                    ["pick", "เลือกร้านเอง"],
                  ]}
                  onChange={(v) => set({ rule: v === "auto" ? (rule ?? "free") : null })}
                />
              </div>
              {rule ? (
                <div className="field">
                  {t("เงื่อนไข")}
                  <Seg label={t("เงื่อนไข")} value={rule} options={Object.entries(RULES) as [Rule, string][]} onChange={(r) => set({ rule: r })} />
                  <span className="adm-help">
                    {matched[rule] ? t("ตอนนี้ตรง {0} ร้าน", { 0: matched[rule]!.length }) : "…"} · {t("เหลือร้านที่สั่งได้น้อยกว่า 2 ร้าน ระบบซ่อนทั้งชุด")}
                  </span>
                </div>
              ) : (
                <>
                  <ul className="hx-chips" aria-label={t("ร้านที่เลือก")}>
                    {f.shop_ids.map((sid) => {
                      const name = shops?.find((s) => s.id === sid)?.name ?? "…";
                      return (
                        <li key={sid}>
                          {name}
                          <button
                            type="button"
                            aria-label={t("เอา {0} ออก", { 0: name })}
                            onClick={() => set({ shop_ids: f.shop_ids.filter((x) => x !== sid) })}
                          >
                            ×
                          </button>
                        </li>
                      );
                    })}
                    {!adding && f.shop_ids.length < GROUP_MAX_SHOPS && (
                      <li className="add">
                        <button type="button" onClick={() => setAdding(true)}>
                          + {t("เพิ่มร้าน")}
                        </button>
                      </li>
                    )}
                  </ul>
                  {adding && (
                    <div className="stack">
                      <ShopPicker shops={shops?.filter((s) => !f.shop_ids.includes(s.id)) ?? null} onPick={(s) => set({ shop_ids: [...f.shop_ids, s.id] })} />
                      <button type="button" className="btn" onClick={() => setAdding(false)}>
                        {t("เลือกครบแล้ว")}
                      </button>
                    </div>
                  )}
                  <label className="adm-tick">
                    <input type="checkbox" checked={f.paid} onChange={(e) => set({ paid: e.target.checked })} />
                    {t('ร้านจ่ายเงินเพื่ออยู่ในชุดนี้ (ขึ้นป้าย "โฆษณา")')}
                  </label>
                </>
              )}
            </>
          ) : (
            <fieldset className="hx-tiles">
              <legend>{t("การ์ดในแถว ({0}/{1})", { 0: f.tiles.length, 1: TILES_MAX })}</legend>
              {f.tiles.map((x, i) => (
                <div key={i} className="hx-tile">
                  <div className="hx-two">
                    <label className="field">
                      {t("ชื่อการ์ด")}
                      <input className="input" maxLength={24} value={x.title} onChange={(e) => setTile(i, { title: e.target.value })} />
                    </label>
                    <label className="field">
                      {t("ข้อความสั้น")}
                      <input className="input" maxLength={30} value={x.sub} onChange={(e) => setTile(i, { sub: e.target.value })} />
                    </label>
                  </div>
                  <HomeTarget value={x.target} onChange={(target) => setTile(i, { target })} shops={shops} groups={others} label={t("เปิดไปที่")} />
                  {!x.image_url && (
                    <div className="hx-icons" role="group" aria-label={t("ไอคอน")}>
                      {TILE_ICONS.map((k) => (
                        <button
                          key={k}
                          type="button"
                          className={x.icon === k ? "on" : ""}
                          aria-pressed={x.icon === k}
                          aria-label={t(ICON_NAMES[k])}
                          onClick={() => setTile(i, { icon: k })}
                        >
                          <svg
                            width="22"
                            height="22"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            aria-hidden="true"
                          >
                            <path d={TILE_PATHS[k]} />
                          </svg>
                        </button>
                      ))}
                    </div>
                  )}
                  <HomePicture
                    use="tile"
                    url={x.image_url}
                    onDone={(r) => setTile(i, { image_key: r.key, image_url: r.url })}
                    onClear={() => setTile(i, { image_key: null, image_url: null })}
                  />
                  {f.tiles.length > 2 && (
                    <button type="button" className="btn sm" onClick={() => set({ tiles: f.tiles.filter((_, j) => j !== i) })}>
                      {t("ลบการ์ดนี้")}
                    </button>
                  )}
                </div>
              ))}
              {f.tiles.length < TILES_MAX && (
                <button type="button" className="btn" onClick={() => set({ tiles: [...f.tiles, TILE] })}>
                  + {t("เพิ่มการ์ด")}
                </button>
              )}
            </fieldset>
          )}
          <div className="field">
            {t("แสดงที่หน้า")}
            <Seg label={t("แสดงที่หน้า")} value={f.page} options={Object.entries(GROUP_PAGES) as [GroupPage, string][]} onChange={(page) => set({ page })} />
          </div>
          {f.page === "home" && (
            <div className="field">
              {t("ตำแหน่งในหน้าแรก")}
              <span className="hx-where">
                <strong>{t(HOME_SPOTS[spot])}</strong>
                <button type="button" className="btn sm" disabled={at === 0} onClick={() => set({ spot: SPOTS[at - 1] })}>
                  {t("ขึ้น")}
                </button>
                <button type="button" className="btn sm" disabled={at === SPOTS.length - 1} onClick={() => set({ spot: SPOTS[at + 1] })}>
                  {t("ลง")}
                </button>
              </span>
              <span className="adm-help">{t("หรือกด “วางตรงนี้” ในตัวอย่างหน้าจอ")}</span>
            </div>
          )}
          <HomeTimes start={f.starts_at} end={f.ends_at} onChange={(starts_at, ends_at) => set({ starts_at, ends_at })} />
        </section>
        <aside className="hx-preview" aria-label={t("ลูกค้าเห็นแบบนี้")}>
          <strong>{t("ลูกค้าเห็นแบบนี้")}</strong>
          <div className="hx-phone">
            {f.page === "home" ? (
              <>
                <div className="bar">{t("สั่งจาก ร้านแถวนี้")}</div>
                <div className="ghost search" />
                {put("top")}
                <div className="part">{t("หมวดหมู่")}</div>
                <div className="ghost dots">
                  <i />
                  <i />
                  <i />
                  <i />
                </div>
                {put("cats")}
                <div className="ghost big">{t("แบนเนอร์")}</div>
                {put("banner")}
                <div className="part">{t("สั่งอีกครั้ง")}</div>
                <div className="ghost mid" />
                {put("again")}
                <div className="ghost mid">{t("จับฉลาก")}</div>
                {put("spin")}
                <div className="part">{t("ยอดนิยมใกล้คุณ")}</div>
                <div className="ghost big" />
                {put("popular")}
                <div className="part">{t("ร้านทั้งหมด")}</div>
                <div className="ghost big" />
              </>
            ) : (
              <>
                <div className="bar">{t(GROUP_PAGES[f.page])}</div>
                <div className="ghost search" />
                <div inert>{strip}</div>
                <div className="ghost big" />
              </>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
