import { useCallback, useEffect, useState } from "react";
import { useOnShopLive } from "@/features/shop/live.ts";
import { api, timeTH } from "@/lib/api.ts";
import { fetchRecent, last } from "@/lib/recent.ts";
import { Link } from "@/app/router.tsx";
import { ErrorBox, Loading } from "@/components/ui.tsx";
import { locale, t, translated } from "@/lib/i18n.ts";

type P = {
  id: string;
  order_id: string;
  code: string;
  category_text: string;
  body: string;
  status: "open" | "escalated" | "following" | "closed";
  created_at: number;
  shop_replied_at: number | null;
};
const STATUS: Record<P["status"], [string, string]> = translated({
  open: ["รอร้านตอบ", "brand"],
  escalated: ["ทีมงานรับเรื่องแล้ว", "bad"],
  following: ["ทีมงานกำลังติดตาม", "warn"],
  closed: ["ปิดแล้ว", "gray"],
});

/** ปัญหาออเดอร์ที่ลูกค้าแจ้ง: ตอบในแชทออเดอร์ภายใน 24 ชม. ไม่อย่างนั้นทีมงานเข้ามาช่วย */
export default function ProblemsPage() {
  const [list, setList] = useState<P[] | null>(() => last<{ problems: P[] }>("/shop/problems")?.problems ?? null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(
    () =>
      fetchRecent<{ problems: P[] }>("/shop/problems")
        .then((r) => setList(r.problems))
        .catch((e) => setError(e.message)),
    []
  );
  useEffect(() => {
    load();
  }, [load]);
  useOnShopLive(load);
  const now = Date.now() / 1000;
  return (
    <div className="stack" style={{ gap: 16, maxWidth: 720 }}>
      <h1 style={{ fontSize: 26 }}>{t("ลูกค้าแจ้งปัญหา")}</h1>
      <p className="small muted" style={{ margin: 0 }}>
        {t("ตอบลูกค้าในแชทออเดอร์ภายใน 24 ชม. ถ้าร้านไม่ตอบ ทีมงานจะรับเรื่องต่อ")}
      </p>
      <ErrorBox message={error} />
      {!list && !error && <Loading />}
      {list && list.length === 0 && <div className="card soft">{t("ยังไม่มีลูกค้าแจ้งปัญหา")}</div>}
      {list?.map((p) => {
        const waiting = p.status === "open" && !p.shop_replied_at;
        const left = Math.max(0, Math.ceil((p.created_at + 24 * 3600 - now) / 3600));
        return (
          <section key={p.id} className="card stack" style={{ gap: 6 }}>
            <div className="row between wrap">
              <strong>
                #{p.code} · {p.category_text}
              </strong>
              <span className={`shop-st ${STATUS[p.status][1]}`}>{STATUS[p.status][0]}</span>
            </div>
            {p.body && <span className="small">"{p.body}"</span>}
            <span className="small muted">
              {new Date(p.created_at * 1000).toLocaleDateString(locale(), { day: "numeric", month: "short" })} {timeTH(p.created_at)}
              {waiting && ` · ${t("เหลือ {n} ชม. ก่อนทีมงานรับเรื่อง", { n: left })}`}
            </span>
            {p.status !== "closed" && (
              <div className="row">
                <Link className="btn sm primary" href={`/shop?chat=${p.order_id}`}>
                  {t("ตอบในแชท")}
                </Link>
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}
