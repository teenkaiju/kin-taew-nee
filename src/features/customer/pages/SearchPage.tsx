/**
 * ค้นหาเต็มหน้า (มือถือ) · เหมือน iOS Views/PhoneSearch.swift
 * ยังไม่พิมพ์ = คำที่ค้นล่าสุดและหมวดที่มีร้านขาย · ระหว่างพิมพ์ = คำแนะนำ · กดค้นหา = รายการร้าน พร้อมเมนูที่ตรงในแต่ละร้าน
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { api } from "@/lib/api.ts";
import { fetchRecent, last } from "@/lib/recent.ts";
import { Link, navigate } from "@/app/router.tsx";
import { useSession } from "@/app/session.tsx";
import { LoadError } from "@/components/ui.tsx";
import { adsFor, seeAdCards, trackAdClick } from "@/lib/ad-cards.ts";
import { markFromAd } from "@/lib/ad-source.ts";
import { distanceTo, useMyLocation } from "@/lib/location.ts";
import { useFavorites } from "@/lib/favorites.ts";
import { SkeletonList } from "@/lib/motion.tsx";
import { t } from "@/lib/i18n.ts";
import { PhIcon } from "@/features/customer/phone/kit.tsx";
import { PageGroups } from "@/features/customer/components/HomeGroups.tsx";
import { ShopCard, type ShopSummary } from "@/features/customer/components/ShopCard.tsx";
import { SearchNote } from "@/features/customer/components/SearchNote.tsx";
import { useFoodSearch, type Suggest } from "@/lib/food-search.ts";
import { setFinder } from "@/lib/finder.ts";
import { useWide } from "@/lib/use-wide.ts";

const KEY = "ktn_searches";
const readRecent = (): string[] => {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((x) => typeof x === "string").slice(0, 6) : [];
  } catch {
    return [];
  }
};

export default function SearchPage() {
  const { me } = useSession();
  const demo = !!me?.user?.is_demo;
  const [loc, askLoc] = useMyLocation();
  const favs = useFavorites();
  const [shops, setShops] = useState<ShopSummary[] | null>(() => last<{ shops: ShopSummary[] }>("/shops")?.shops ?? null);
  // คำที่กดค้นแล้วอยู่ในที่อยู่: กดกลับจากหน้าร้านแล้วผลยังอยู่
  const [sent, setSent] = useState(() => (new URLSearchParams(location.search).get("q") ?? "").trim());
  const [q, setQ] = useState(sent);
  const [typing, setTyping] = useState(!sent);
  const [openOnly, setOpenOnly] = useState(false);
  const [near, setNear] = useState(false);
  const [deliver, setDeliver] = useState(false);
  const [locError, setLocError] = useState<string | null>(null);
  const [recent, setRecent] = useState(readRecent);
  const input = useRef<HTMLInputElement>(null);
  const suggest = useSuggest(q.trim(), typing);
  const { found, error, retry } = useFoodSearch(sent, demo ? shops : null);

  // จอกว้างค้นหาจากช่องบนแถบบน ผลอยู่ในหน้าแรก: เปิดลิงก์ /search หรือหมุนจอมาจากมือถือ = ไปที่นั่นพร้อมคำเดิม
  const wide = useWide();
  useEffect(() => {
    if (!wide) return;
    setFinder(q.trim());
    navigate("/", true);
  }, [wide]);

  useEffect(() => {
    if (!sent) input.current?.focus();
    Promise.all([
      fetchRecent<{ shops: ShopSummary[] }>("/shops"),
      demo ? api<{ shops: ShopSummary[] }>("/demo/shops").catch(() => ({ shops: [] })) : Promise.resolve({ shops: [] as ShopSummary[] }),
    ]).then(
      ([s, d]) => setShops([...d.shops, ...s.shops]),
      () => {}
    );
  }, [demo]);
  useEffect(() => {
    history.replaceState(history.state, "", sent ? `/search?q=${encodeURIComponent(sent)}` : "/search");
  }, [sent]);

  const save = (list: string[]) => {
    setRecent(list);
    try {
      localStorage.setItem(KEY, JSON.stringify(list));
    } catch {}
  };
  const go = (word: string) => {
    const w = word.trim();
    if (!w) return;
    setQ(w);
    setSent(w);
    setTyping(false);
    input.current?.blur();
    scrollTo(0, 0);
    if (w.length >= 2) save([w, ...recent.filter((x) => x !== w)].slice(0, 6));
  };

  const none = !!found && !found.by.size;
  const list = useMemo(
    () =>
      (shops ?? [])
        .filter((s) => found && (found.by.has(s.id) || (none && found.similar.includes(s.id))))
        .filter((s) => (!openOnly || s.is_open) && (!deliver || s.methods.delivery))
        .map((s) => ({ s, dist: distanceTo(loc, s) }))
        .sort(
          (a, b) =>
            Number(b.s.is_open) - Number(a.s.is_open) ||
            (near ? (a.dist?.m ?? 1e9) - (b.dist?.m ?? 1e9) : 0) ||
            (found!.by.get(a.s.id)?.rank ?? found!.similar.indexOf(a.s.id)) - (found!.by.get(b.s.id)?.rank ?? found!.similar.indexOf(b.s.id))
        ),
    [shops, found, openOnly, deliver, near, loc]
  );
  const ads = useMemo(
    () =>
      found
        ? adsFor(
            found,
            (shops ?? []).filter((s) => !deliver || s.methods.delivery),
            loc
          )
        : [],
    [found, shops, deliver, loc]
  );
  useEffect(() => seeAdCards(ads.map((s) => s.id)), [ads]);
  const chip = (label: string, on: boolean, tap: () => void) => (
    <button type="button" className={`chip${on ? " on" : ""}`} aria-pressed={on} onClick={tap}>
      {label}
    </button>
  );
  const word = q.trim();
  return (
    <div className="phone ph">
      <form
        className="ph-searchbar"
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          go(q);
        }}
      >
        <button type="button" className="ph-round" aria-label={t("ย้อนกลับ")} onClick={() => (history.length > 1 ? history.back() : navigate("/"))}>
          <PhIcon name="back" size={26} />
        </button>
        <label>
          <PhIcon name="search" size={19} />
          <input
            ref={input}
            type="search"
            enterKeyHint="search"
            autoComplete="off"
            maxLength={60}
            value={q}
            onFocus={() => setTyping(true)}
            onChange={(e) => (setQ(e.target.value), setTyping(true))}
            placeholder={t("ค้นหาร้านหรือเมนู")}
            aria-label={t("ค้นหาร้านหรือเมนู")}
          />
          {q && (
            <button
              type="button"
              aria-label={t("ล้างคำค้นหา")}
              onClick={() => {
                setQ("");
                setTyping(true);
                input.current?.focus();
              }}
            >
              <PhIcon name="close" size={16} width={2.2} />
            </button>
          )}
        </label>
      </form>
      {typing ? (
        <div className="phone-body">
          {word ? (
            <div className="ph-group">
              {suggest
                .filter((s) => s.text !== word)
                .map((s) => (
                  <SuggestRow key={s.kind + s.text + (s.shop_id ?? "")} s={s} word={word} onPick={() => go(s.text)} />
                ))}
              <button type="button" className="ph-suggest" onClick={() => go(word)}>
                <PhIcon name="search" size={20} />
                <span className="txt">{t("ค้นหา “{q}”", { q: word })}</span>
              </button>
            </div>
          ) : (
            <>
              {recent.length > 0 && (
                <section>
                  <div className="ph-words-head">
                    <h2>{t("ค้นล่าสุด")}</h2>
                    <button type="button" onClick={() => save([])}>
                      {t("ล้าง")}
                    </button>
                  </div>
                  <div className="ph-words">
                    {recent.map((w) => (
                      <button key={w} type="button" onClick={() => go(w)}>
                        {w}
                      </button>
                    ))}
                  </div>
                </section>
              )}
              <PageGroups page="search" />
              {suggest.length > 0 && (
                <section>
                  <div className="ph-words-head">
                    <h2>{t("หมวดอาหาร")}</h2>
                  </div>
                  <div className="ph-words">
                    {suggest.map((s) => (
                      <button key={s.text} type="button" onClick={() => go(s.text)}>
                        {t(s.text)}
                      </button>
                    ))}
                  </div>
                </section>
              )}
            </>
          )}
        </div>
      ) : (
        <div className="phone-body">
          <div className="chips" role="group" aria-label={t("กรองและเรียงร้าน")}>
            {chip(t("เปิดอยู่ตอนนี้"), openOnly, () => setOpenOnly(!openOnly))}
            {chip(t("ใกล้สุด"), near, () => {
              setNear(!near);
              if (!near && !loc)
                askLoc().then(
                  () => setLocError(null),
                  (e) => setLocError(e.message)
                );
            })}
            {chip(t("ร้านส่ง"), deliver, () => setDeliver(!deliver))}
          </div>
          {locError && near && <span className="small muted">{locError}</span>}
          {error ? (
            <LoadError message={error} onRetry={retry} />
          ) : !found || !shops ? (
            <SkeletonList label={t("กำลังค้นหา")} />
          ) : (
            <>
              <SearchNote found={found} count={list.length} />
              <div className="stack">
                {ads.map((s) => (
                  <ShopCard
                    key={`ad-${s.id}`}
                    shop={s}
                    ad
                    distance={distanceTo(loc, s)?.text ?? null}
                    onOpen={() => (trackAdClick(s.id), markFromAd(s.id))}
                    fav={favs.ids.has(s.id)}
                    onFav={() => favs.toggle(s.id)}
                    onShowFavs={() => navigate("/account/favorites")}
                  />
                ))}
                {list.map(({ s, dist }) => (
                  <ShopCard
                    key={s.id}
                    shop={s}
                    distance={dist?.text ?? null}
                    fav={favs.ids.has(s.id)}
                    onFav={() => favs.toggle(s.id)}
                    onShowFavs={() => navigate("/account/favorites")}
                    hit={found.by.get(s.id)}
                  />
                ))}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}

/** คำแนะนำ (คำว่าง = หมวดที่มีร้านขาย) · โหลดไม่ได้ก็แค่ไม่ขึ้น ยังกดค้นหาได้ */
function useSuggest(word: string, on: boolean) {
  const [got, setGot] = useState<{ empty: boolean; list: Suggest[] }>({ empty: true, list: [] });
  useEffect(() => {
    if (!on) return;
    let alive = true;
    const timer = setTimeout(
      () => {
        api<{ suggest: Suggest[] }>(`/search?q=${encodeURIComponent(word)}`).then(
          (r) => alive && setGot({ empty: !word, list: r.suggest }),
          () => {}
        );
      },
      word ? 150 : 0
    );
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [word, on]);
  // เพิ่งล้างช่องหรือเพิ่งเริ่มพิมพ์: ไม่เอาของอีกแบบมาโชว์ค้าง
  return got.empty === !word ? got.list : [];
}

function SuggestRow({ s, word, onPick }: { s: Suggest; word: string; onPick: () => void }) {
  // ส่วนที่พิมพ์ไปแล้วเป็นตัวปกติ ส่วนที่เติมให้เป็นตัวหนา
  const i = s.text.toLowerCase().indexOf(word.toLowerCase());
  const text =
    i < 0 ? (
      <b>{s.text}</b>
    ) : (
      <>
        <b>{s.text.slice(0, i)}</b>
        {s.text.slice(i, i + word.length)}
        <b>{s.text.slice(i + word.length)}</b>
      </>
    );
  if (s.kind === "shop")
    return (
      <Link href={`/s/${s.shop_id}`} className="ph-suggest">
        <PhIcon name="store" size={20} />
        <span className="txt">{text}</span>
        <span className="ph-small">{t("ร้าน")}</span>
      </Link>
    );
  return (
    <button type="button" className="ph-suggest" onClick={onPick}>
      <PhIcon name="search" size={20} />
      <span className="txt">{text}</span>
      <span className="ph-small">{t("{n} ร้าน", { n: s.shops })}</span>
    </button>
  );
}
