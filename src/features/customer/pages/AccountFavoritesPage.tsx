/** ร้านและเมนูโปรด (ดีไซน์ iOS AcctFavorites): แท็บ ร้าน / เมนู · แตะแถวไปหน้าร้าน · แตะหัวใจเอาออก (มีเลิกทำในแถบแจ้งผล) */
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { SlideMark } from "@/lib/transitions.tsx";
import { api, baht, METHOD_TH } from "@/lib/api.ts";
import { Link, navigate } from "@/app/router.tsx";
import { useSession } from "@/app/session.tsx";
import { ErrorBox } from "@/components/ui.tsx";
import { EmptyState, SkeletonList, stagger, toast } from "@/lib/motion.tsx";
import { distanceTo, useMyLocation } from "@/lib/location.ts";
import { thumbUrl } from "@/lib/thumb.ts";
import { TabBar } from "@/features/customer/components/TabBar.tsx";
import { bkkClock, fmtMinute, type Hours } from "@shared/hours.ts";
import { t } from "@/lib/i18n.ts";
import { initialOf } from "@/lib/initial.ts";

type FavShop = { id: string; name: string; image_url: string | null; rating: number | null };
type FavMenu = { id: string; name: string; price: number; available: boolean; image_url: string | null; shop_id: string; shop_name: string };
type Favs = { shops: FavShop[]; menus: FavMenu[] };
/** ข้อมูลร้านจากรายการหน้าแรก (GET /shops) ใช้เติมสถานะเปิด-ปิด ระยะทาง และวิธีรับ */
type ShopInfo = {
  id: string;
  is_open: boolean;
  lat: number | null;
  lng: number | null;
  hours: Hours;
  methods: { pickup: boolean; delivery: boolean; dinein: boolean };
};
type Tab = "shops" | "menus";

const PATH = "/account/favorites";
const TABS: Tab[] = ["shops", "menus"];

/** ร้านปิดอยู่: เวลาที่จะเปิดอีกครั้งวันนี้ (เฉพาะร้านที่ตั้งเวลาเปิด-ปิดอัตโนมัติ) */
function opensAt(info: ShopInfo): string | null {
  if (!info.hours?.auto) return null;
  const { day, minute } = bkkClock(Math.floor(Date.now() / 1000));
  const next = info.hours.days[day]?.find(([a]) => a > minute);
  return next ? fmtMinute(next[0]) : null;
}

const HEART = (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" strokeWidth="2" aria-hidden="true">
    <path d="M12 21s-7-4.5-9.5-9A5.5 5.5 0 0 1 12 6a5.5 5.5 0 0 1 9.5 6c-2.5 4.5-9.5 9-9.5 9z" />
  </svg>
);
const HEART_OUTLINE = (
  <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
    <path d="M12 21s-7-4.5-9.5-9A5.5 5.5 0 0 1 12 6a5.5 5.5 0 0 1 9.5 6c-2.5 4.5-9.5 9-9.5 9z" />
  </svg>
);

function Thumb({ url, name, kind }: { url: string | null; name: string; kind: "shop" | "menu" }) {
  const src = thumbUrl(url);
  if (src) return <img className={`acb-avatar ${kind}`} src={src} alt="" loading="lazy" decoding="async" />;
  return (
    <span className={`acb-avatar ${kind}`} aria-hidden="true">
      {initialOf(name)}
    </span>
  );
}

/** ใส่กลับที่ตำแหน่งเดิม (เลิกทำ) */
function putBack<T extends { id: string }>(list: T[], item: T, at: number): T[] {
  if (list.some((x) => x.id === item.id)) return list;
  const next = list.slice();
  next.splice(Math.min(at, next.length), 0, item);
  return next;
}

export default function AccountFavoritesPage() {
  const { me } = useSession();
  const [loc] = useMyLocation();
  const [data, setData] = useState<Favs | null>(null);
  const [info, setInfo] = useState<Map<string, ShopInfo>>(new Map());
  const [tab, setTab] = useState<Tab>("shops");
  const [error, setError] = useState<string | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const tabRefs = useRef<Record<Tab, HTMLButtonElement | null>>({ shops: null, menus: null });

  useEffect(() => {
    if (me && !me.user) navigate(`/login?next=${encodeURIComponent(PATH)}`, true);
  }, [me]);

  useEffect(() => {
    if (!me?.user) return;
    api<Favs>("/account/favorites")
      .then((r) => {
        setData(r);
        if (!r.shops.length && r.menus.length) setTab("menus");
      })
      .catch((e) => setError(e.message));
    // สถานะเปิด-ปิดจากรายการร้านหน้าแรก (แคชร่วม) · โหลดไม่ได้ = ไม่แสดงสถานะ
    api<{ shops: ShopInfo[] }>("/shops")
      .then((r) => setInfo(new Map(r.shops.map((s) => [s.id, s]))))
      .catch(() => {});
  }, [me]);

  function onTabKey(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight" && e.key !== "Home" && e.key !== "End") return;
    e.preventDefault();
    const i = TABS.indexOf(tab);
    const next = e.key === "Home" ? 0 : e.key === "End" ? TABS.length - 1 : (i + (e.key === "ArrowRight" ? 1 : -1) + TABS.length) % TABS.length;
    setTab(TABS[next]);
    tabRefs.current[TABS[next]]?.focus();
  }

  /** เอาออกทันที (ไม่รอเซิร์ฟเวอร์) · แถบแจ้งผลมีปุ่มเลิกทำ · ลบไม่สำเร็จ = ใส่กลับ */
  async function remove(kind: Tab, id: string) {
    if (!data) return;
    const list: { id: string; name: string }[] = data[kind];
    const at = list.findIndex((x) => x.id === id);
    if (at < 0) return;
    const item = list[at];
    const restore = () =>
      setData((d) =>
        d ? (kind === "shops" ? { ...d, shops: putBack(d.shops, item as FavShop, at) } : { ...d, menus: putBack(d.menus, item as FavMenu, at) }) : d
      );
    const path = kind === "shops" ? `/favorites/${id}` : `/account/favorite-menus/${id}`;
    setError(null);
    setData((d) => (d ? { ...d, [kind]: (d[kind] as { id: string }[]).filter((x) => x.id !== id) } : d));
    // ปุ่มหัวใจหายไปกับแถว: ย้ายโฟกัสไปที่รายการ ไม่ให้หลุดไปต้นหน้า
    panelRef.current?.focus();
    toast(kind === "shops" ? t("เอา {0} ออกจากร้านโปรดแล้ว", { 0: item.name }) : t("เอา {0} ออกจากเมนูโปรดแล้ว", { 0: item.name }), {
      action: {
        label: t("เลิกทำ"),
        run: () => {
          restore();
          api(path, { method: "PUT" }).catch((e) => {
            setData((d) => (d ? { ...d, [kind]: (d[kind] as { id: string }[]).filter((x) => x.id !== id) } : d));
            setError(e.message);
          });
        },
      },
    });
    try {
      await api(path, { method: "DELETE" });
    } catch (e: any) {
      restore();
      setError(e.message);
    }
  }

  const shops = data?.shops ?? [];
  const menus = data?.menus ?? [];

  return (
    <div className="phone acb-page">
      <header className="acb-head">
        <Link href="/account" className="acb-back">
          <svg
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="m15 5-7 7 7 7" />
          </svg>
          <span>{t("บัญชี")}</span>
        </Link>
        <h1>{t("ร้านและเมนูโปรด")}</h1>
      </header>

      <main className="phone-body acb-body">
        <div className="acb-seg slide" role="tablist" aria-label={t("ร้านและเมนูโปรด")} onKeyDown={onTabKey}>
          <SlideMark on={tab} />
          {TABS.map((k) => (
            <button
              key={k}
              ref={(el) => {
                tabRefs.current[k] = el;
              }}
              type="button"
              role="tab"
              id={`acb-tab-${k}`}
              aria-selected={tab === k}
              aria-controls="acb-fav-panel"
              tabIndex={tab === k ? 0 : -1}
              onClick={() => setTab(k)}
            >
              {k === "shops" ? t("ร้าน ({0})", { 0: shops.length }) : t("เมนู ({0})", { 0: menus.length })}
            </button>
          ))}
        </div>

        <ErrorBox message={error} />
        {!data && !error && <SkeletonList rows={3} label={t("กำลังโหลด…")} />}

        {data && (
          <div
            id="acb-fav-panel"
            role="tabpanel"
            aria-labelledby={`acb-tab-${tab}`}
            tabIndex={-1}
            ref={panelRef}
            className="stack"
            style={{ gap: 10, outline: "none" }}
          >
            {tab === "shops" &&
              (shops.length === 0 ? (
                <EmptyState icon={HEART_OUTLINE} title={t("ยังไม่มีร้านโปรด")} sub={t("แตะหัวใจบนหน้าร้านหรือเมนูเพื่อเพิ่มที่นี่")}>
                  <Link href="/" className="btn primary sm">
                    {t("เลือกร้าน")}
                  </Link>
                </EmptyState>
              ) : (
                <ul className="acb-card acb-list">
                  {shops.map((s, i) => {
                    const x = info.get(s.id);
                    const methods = x ? (["pickup", "delivery", "dinein"] as const).filter((m) => x.methods[m]).map((m) => METHOD_TH[m]) : [];
                    const meta = [s.rating != null && `★ ${s.rating.toFixed(1)}`, x && distanceTo(loc, x)?.text, methods.join(", ")]
                      .filter(Boolean)
                      .join(" · ");
                    const opens = x && !x.is_open ? opensAt(x) : null;
                    return (
                      <li key={s.id} className="acb-fav an-up" style={stagger(i)}>
                        <Link href={`/s/${s.id}`} className="acb-fav-link">
                          <Thumb url={s.image_url} name={s.name} kind="shop" />
                          <span className="acb-fav-text">
                            <strong>{s.name}</strong>
                            {meta && <span className="sub">{meta}</span>}
                            {x && (
                              <span className={`acb-tag${x.is_open ? " ok" : ""}`}>
                                {x.is_open ? t("เปิดอยู่") : opens ? t("ปิดอยู่ · เปิด {0}", { 0: opens }) : t("ปิดอยู่")}
                              </span>
                            )}
                          </span>
                        </Link>
                        <button
                          type="button"
                          className="acb-heart"
                          aria-pressed="true"
                          aria-label={t("เอา {0} ออกจากร้านโปรด", { 0: s.name })}
                          onClick={() => remove("shops", s.id)}
                        >
                          {HEART}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              ))}

            {tab === "menus" &&
              (menus.length === 0 ? (
                <EmptyState icon={HEART_OUTLINE} title={t("ยังไม่มีเมนูโปรด")} sub={t("แตะหัวใจบนหน้าร้านหรือเมนูเพื่อเพิ่มที่นี่")} />
              ) : (
                <ul className="acb-card acb-list">
                  {menus.map((m, i) => (
                    <li key={m.id} className={`acb-fav an-up${m.available ? "" : " off"}`} style={stagger(i)}>
                      <Link href={`/s/${m.shop_id}#item-${m.id}`} className="acb-fav-link">
                        <Thumb url={m.image_url} name={m.name} kind="menu" />
                        <span className="acb-fav-text">
                          <strong>{m.name}</strong>
                          <span className="sub">
                            {m.shop_name} · {baht(m.price)}
                          </span>
                          {!m.available && <span className="acb-tag">{t("หมดแล้ว")}</span>}
                        </span>
                      </Link>
                      <button
                        type="button"
                        className="acb-heart"
                        aria-pressed="true"
                        aria-label={t("เอา {0} ออกจากเมนูโปรด", { 0: m.name })}
                        onClick={() => remove("menus", m.id)}
                      >
                        {HEART}
                      </button>
                    </li>
                  ))}
                </ul>
              ))}

            {(shops.length > 0 || menus.length > 0) && (
              <p className="acb-foot">
                {t("แตะหัวใจบนหน้าร้านหรือเมนูเพื่อเพิ่มที่นี่")} <Link href="/account/notify">{t("เปิดแจ้งเตือนร้านโปรดเปิดร้านได้ในการแจ้งเตือน")}</Link>
              </p>
            )}
          </div>
        )}
      </main>
      <TabBar active="account" />
    </div>
  );
}
