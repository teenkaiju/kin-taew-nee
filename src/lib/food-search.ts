/** ค้นหาร้านและเมนู: ถาม /search (การจัดอันดับอยู่ที่เซิร์ฟเวอร์ shared/food-search.ts) · ผลเป็นร้าน แต่ละร้านมีเมนูที่ตรงคำค้น */
import { useEffect, useMemo, useState } from "react";
import { api } from "@/lib/api.ts";
import type { SearchAd } from "@shared/search-ads.ts";

export type FoundMenu = { id: string; name: string; price: number; image_url: string | null; available: boolean };
export type Suggest = { text: string; kind: "dish" | "group" | "shop"; shop_id?: string; shops: number };
export type ShopFound = { rank: number; count: number; items: FoundMenu[] };
export type FoodFound = { term: string; query: { text: string; fixed: boolean }; by: Map<string, ShopFound>; similar: string[]; ads: SearchAd[] };
type Reply = {
  query: { text: string; fixed: boolean };
  results: { shop_id: string; count: number; items: FoundMenu[] }[];
  similar: { shop_id: string }[];
  suggest: Suggest[];
  ads?: SearchAd[];
};

/** ร้านโฆษณาที่ไม่เกี่ยวกับคำค้น ไม่ขึ้นร้านเดิมติดกัน */
let lastOdd = "";
function freshAds(ads: SearchAd[] = []) {
  const keep = ads.filter((a) => a.related || a.shop_id !== lastOdd);
  lastOdd = keep.find((a) => !a.related)?.shop_id ?? (ads.length > keep.length ? "" : lastOdd);
  return keep;
}

/** demoShops = รายการร้านของบัญชีทดลอง (ร้านทดลองไม่อยู่ใน /search จึงเทียบชื่อเอง) */
export function useFoodSearch(term: string, demoShops?: { id: string; name: string }[] | null) {
  const [reply, setReply] = useState<{ term: string; r: Reply } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [again, setAgain] = useState(0);
  useEffect(() => {
    setError(null);
    if (!term) return setReply(null);
    let alive = true;
    // รอให้หยุดพิมพ์ก่อน
    const timer = setTimeout(() => {
      api<Reply>(`/search?q=${encodeURIComponent(term)}`).then(
        (r) => alive && setReply({ term, r: { ...r, ads: freshAds(r.ads) } }),
        (e) => alive && setError(e.message)
      );
    }, 250);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [term, again]);
  const found = useMemo((): FoodFound | null => {
    // ระหว่างพิมพ์ต่อ ผลเดิมค้างไว้จนผลใหม่มา (จอไม่กระพริบ)
    if (!term || !reply) return null;
    const { r } = reply;
    const by = new Map(r.results.map((s, i) => [s.shop_id, { rank: i, count: s.count, items: s.items }]));
    const low = reply.term.toLowerCase();
    for (const s of demoShops ?? []) if (!by.has(s.id) && s.name.toLowerCase().includes(low)) by.set(s.id, { rank: by.size, count: 0, items: [] });
    return { term: reply.term, query: r.query, by, similar: r.similar.map((s) => s.shop_id), ads: r.ads ?? [] };
  }, [reply, demoShops, !term]);
  return { found, error, retry: () => setAgain((n) => n + 1) };
}
