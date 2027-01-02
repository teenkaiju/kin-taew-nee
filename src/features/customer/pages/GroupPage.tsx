/** หน้าเฉพาะของชุดการ์ด: หัวใช้สี ชื่อ หรือรูปปกเดียวกับชุด แล้วตามด้วยเฉพาะร้านในชุดกับเมนูขายดีของร้าน */
import { useEffect, useState } from "react";
import type { Group } from "@shared/home-extras.ts";
import { navigate } from "@/app/router.tsx";
import { LoadError } from "@/components/ui.tsx";
import { ShopCard, type ShopSummary } from "@/features/customer/components/ShopCard.tsx";
import { groupColors } from "@/features/customer/components/HomeGroups.tsx";
import { PhEmpty, PhIcon } from "@/features/customer/phone/kit.tsx";
import { api, ApiError } from "@/lib/api.ts";
import { useFavorites } from "@/lib/favorites.ts";
import { t } from "@/lib/i18n.ts";
import { distanceTo, useMyLocation } from "@/lib/location.ts";
import { SkeletonList } from "@/lib/motion.tsx";
import { fetchRecent, last } from "@/lib/recent.ts";
import { dayMonth } from "@/lib/day-month.ts";

export default function GroupPage({ id }: { id: string }) {
  const [g, setG] = useState<Group | null>(() => last<{ groups: Group[] }>("/home/extras")?.groups.find((x) => x.id === id) ?? null);
  const [shops, setShops] = useState<ShopSummary[] | null>(() => last<{ shops: ShopSummary[] }>("/shops")?.shops ?? null);
  const [error, setError] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const [loc] = useMyLocation();
  const favs = useFavorites();
  const load = () => {
    setError(null);
    Promise.all([api<{ group: Group }>(`/home/groups/${encodeURIComponent(id)}`), fetchRecent<{ shops: ShopSummary[] }>("/shops")]).then(
      ([a, b]) => {
        setG(a.group);
        setShops(b.shops);
      },
      (e) => (e instanceof ApiError && e.status === 404 ? setOver(true) : setError(e.message))
    );
  };
  useEffect(load, [id]);
  const back = () => (history.length > 1 ? history.back() : navigate("/"));
  const list = (g && shops ? g.shop_ids.flatMap((x) => shops.find((s) => s.id === x) ?? []) : []).sort((a, b) => Number(b.is_open) - Number(a.is_open));
  const open = list.filter((s) => s.is_open).length;
  const wide = g?.cover === "wide" && !!g.image_url;
  const chips = g ? [g.sub, g.ends_at && t("ถึง {0}", { 0: dayMonth(g.ends_at) })].filter((x): x is string => !!x) : [];
  const title = g && (
    <>
      <h1>{g.title}</h1>
      {chips.length > 0 && (
        <div className="tags">
          {chips.map((x) => (
            <span key={x}>{x}</span>
          ))}
        </div>
      )}
    </>
  );
  return (
    <div className="phone ph gp">
      <header className={`gp-head${wide ? " wide" : ""}`} style={groupColors(g?.color ?? "")}>
        <button type="button" className="ph-round" aria-label={t("ย้อนกลับ")} onClick={back}>
          <PhIcon name="back" size={26} />
        </button>
        {wide ? (
          <img src={g!.image_url!} alt="" />
        ) : (
          <div className="in">
            {g?.cover === "left" && g.image_url && <img src={g.image_url} alt="" />}
            <div>{title}</div>
          </div>
        )}
      </header>
      <div className="phone-body">
        {wide && title}
        {over ? (
          <PhEmpty title={t("ชุดนี้หมดเวลาแล้ว")} sub={t("ดูร้านอื่นที่หน้าแรกได้")}>
            <button type="button" className="ph-btn primary" onClick={() => navigate("/")}>
              {t("กลับหน้าแรก")}
            </button>
          </PhEmpty>
        ) : error && !list.length ? (
          <LoadError message={error} onRetry={load} />
        ) : !g || !shops ? (
          <SkeletonList label={t("กำลังโหลดร้าน")} />
        ) : !list.length ? (
          <PhEmpty title={t("ตอนนี้ไม่มีร้านในชุดนี้")} sub={t("ดูร้านอื่นที่หน้าแรกได้")} />
        ) : (
          <>
            <h2 className="home-h">{open ? t("สั่งได้ตอนนี้ {0} ร้าน", { 0: open }) : t("ตอนนี้ร้านในชุดนี้ปิดหมด")}</h2>
            {g.ad && <span className="small muted">{t("ร้านในชุดนี้ลงโฆษณากับเรา")}</span>}
            <div className="stack">
              {list.map((s) => (
                <ShopCard
                  key={s.id}
                  shop={s}
                  distance={distanceTo(loc, s)?.text ?? null}
                  fav={favs.ids.has(s.id)}
                  onFav={() => favs.toggle(s.id)}
                  onShowFavs={() => navigate("/account/favorites")}
                />
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
