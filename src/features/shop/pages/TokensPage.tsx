import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api.ts";
import { fetchRecent, last } from "@/lib/recent.ts";
import { Link } from "@/app/router.tsx";
import { Sheet, SheetRow } from "@/features/shop/components/Sheet.tsx";
import { ErrorBox, Loading } from "@/components/ui.tsx";
import { t, translated, locale } from "@/lib/i18n.ts";

type Ledger = { delta: number; kind: string; note: string; created_at: number };
type Fee = {
  id: string;
  month: string;
  fee: number;
  tier: number;
  status: "unpaid" | "paid" | "overdue" | "waived";
  due_at: number;
  paid_at: number | null;
  free?: number;
  slip_status?: "pending" | "approved" | "rejected" | null;
  admin_note?: string | null;
};
type Topup = { id: string; amount: number; pay: number; bonus: number; status: string; admin_note: string | null; created_at: number };
export type TokenData = {
  balance: number;
  fee_overdue: boolean;
  ledger: Ledger[];
  platform: {
    month: string;
    completed: number;
    first_month: boolean;
    free?: boolean;
    free_until?: string | null;
    billing_on?: boolean;
    estimate: { tier: number; fee: number };
    tier: number;
    next_at: number | null;
    next_fee: number | null;
    history: Fee[];
  };
  topup: { available: boolean; receiver_name: string; min: number; max: number; recent: Topup[] };
  ads: {
    order_price: number;
    search: { active: boolean; daily_budget: number; min_daily_budget: number; today_clicks: number; today_orders: number; today_spent: number };
    banner: {
      price: number;
      days: number;
      slots: number;
      used: number;
      view_tokens: number;
      view_count: number;
      min_daily_budget: number;
      mine: {
        id: string;
        starts_at: number;
        ends_at: number;
        review: "pending" | "approved";
        billing: "flat" | "per_view";
        daily_budget: number;
        stats: { views: number; taps: number; cost: number; today_views: number; today_taps: number; today_cost: number } | null;
      } | null;
      rejected: { id: string; review_note: string; price: number; reviewed_at: number } | null;
    };
  };
};

export const n = (v: number) => v.toLocaleString(locale());
const when = (sec: number) => {
  const d = new Date(sec * 1000);
  const today = new Date();
  const time = d.toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit" });
  return d.toDateString() === today.toDateString() ? t("วันนี้ {0}", { 0: time }) : d.toLocaleDateString(locale(), { day: "numeric", month: "short" });
};
const thMonth = (m: string) => new Date(`${m}-01T00:00:00`).toLocaleDateString(locale(), { month: "short" });
const FEE_STATUS: Record<Fee["status"], [string, string]> = translated({
  paid: ["จ่ายแล้ว", "ok"],
  unpaid: ["รอจ่าย", "warn"],
  overdue: ["เลยกำหนด · ร้านปิดชั่วคราว", "bad"],
  waived: ["ยกเว้น", ""],
});
const TOPUP_STATUS: Record<string, [string, string]> = translated({
  awaiting_slip: ["รอแนบสลิป", "brand"],
  pending: ["รอแอดมินตรวจ", "warn"],
  approved: ["เติมแล้ว", "ok"],
  rejected: ["ไม่ผ่าน", "bad"],
  cancelled: ["ยกเลิก", ""],
});

/** ยอด Token กับโฆษณา ใช้ทั้งหน้า Token และหน้าโปรโมทร้าน */
export function useTokens() {
  const [data, setData] = useState<TokenData | null>(() => last("/shop/tokens"));
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => {
    fetchRecent<TokenData>("/shop/tokens")
      .then((d) => {
        setData(d);
        setError(null);
      })
      .catch((e) => setError(e.message));
  }, []);
  useEffect(load, [load]);
  return { data, error, setError, load };
}

/** 3 การ์ด: ยอดคงเหลือ · ค่าใช้แอปเดือนนี้ · โปรโมทร้าน */
export default function TokensPage() {
  const { data, error } = useTokens();
  if (!data) return error ? <ErrorBox message={error} /> : <Loading />;
  const p = data.platform;
  const { search, banner } = data.ads;
  const running = Number(search.active) + Number(banner.mine?.review === "approved");
  const waiting = data.topup.recent.find((x) => x.status === "awaiting_slip" || x.status === "pending");
  const refused = data.topup.recent[0]?.status === "rejected" ? data.topup.recent[0] : null;
  return (
    <div className="sa-page wide">
      <h1>{t("Token และโฆษณา")}</h1>
      <ErrorBox message={error} />
      <div className="sa-token-cards">
        <section className="sa-card" aria-labelledby="tk-a">
          <h2 id="tk-a">{t("คงเหลือ")}</h2>
          <strong className="big">{t("{0} Token", { 0: n(data.balance) })}</strong>
          <span className="muted">{t("1 Token = 1 บาท ไม่มีวันหมดอายุ")}</span>
          {waiting?.status === "pending" && <span className="sa-badge warn">{t("เติม {0} รอแอดมินตรวจสลิป", { 0: n(waiting.amount) })}</span>}
          {refused && <span className="bad">{t("สลิปล่าสุดไม่ผ่าน: {0}", { 0: refused.admin_note ?? "" })}</span>}
          <Link href="/shop/pay" className="sv2-btn primary">
            {t("เติม Token")}
          </Link>
        </section>
        <section className="sa-card" aria-labelledby="tk-b">
          <h2 id="tk-b">{t("ค่าบริการเดือนนี้")}</h2>
          <strong className="big">{p.free ? t("ฟรี") : t("{0} บาท", { 0: n(p.estimate.fee) })}</strong>
          <span className="muted">
            {p.free && !p.free_until
              ? t("ตอนนี้ยังไม่คิดค่าบริการ · ขายสำเร็จ {0} ออเดอร์", { 0: n(p.completed) })
              : p.free && p.free_until
                ? t("ใช้ฟรีถึงสิ้นเดือน {0} · ขายสำเร็จ {1} ออเดอร์", { 0: monthYear(p.free_until), 1: n(p.completed) })
                : p.first_month
                  ? t("เดือนแรก · ขายสำเร็จ {0} ออเดอร์", { 0: n(p.completed) })
                  : p.next_at
                    ? t("ขายสำเร็จ {0} ออเดอร์ · ครบ {1} เป็น {2} บาท", { 0: n(p.completed), 1: n(p.next_at), 2: n(p.next_fee!) })
                    : t("ขายสำเร็จ {0} ออเดอร์ · ขั้นสูงสุดแล้ว", { 0: n(p.completed) })}
          </span>
          {!p.free && !p.first_month && p.next_at && (
            <progress className="sa-meter" max={p.next_at} value={Math.min(p.completed, p.next_at)} aria-label={t("ออเดอร์สำเร็จ")} />
          )}
          <Bills data={data} />
          <HowFee data={data} />
        </section>
        <section className="sa-card" aria-labelledby="tk-c">
          <h2 id="tk-c">{t("โปรโมทร้าน")}</h2>
          <strong className="big">{running ? t("กำลังแสดง {0} แบบ", { 0: running }) : t("ยังไม่ได้โปรโมท")}</strong>
          <span className="muted">
            {running ? t("วันนี้ใช้ไป {0} Token", { 0: n(search.today_spent + (banner.mine?.stats?.today_cost ?? 0)) }) : t("ให้ร้านขึ้นก่อนในหน้าแรกและการค้นหา")}
          </span>
          <Link href="/shop/ads" className="sv2-btn">
            {running ? t("ดูผลและปรับงบ") : t("เลือกวิธีโปรโมท")}
          </Link>
        </section>
      </div>
      <Referral />
      <section className="stack" style={{ gap: 8 }}>
        <h2 className="shop-h2">{t("ความเคลื่อนไหว Token")}</h2>
        {data.ledger.length === 0 ? (
          <span className="small muted">{t("ยังไม่มีรายการ")}</span>
        ) : (
          <ul className="sa-group sa-ledger">
            {data.ledger.map((l, i) => (
              <li key={i}>
                <span className="txt">
                  <span>{l.note}</span>
                  <span className="small muted">{when(l.created_at)}</span>
                </span>
                <strong className={l.delta > 0 ? "up" : ""}>
                  {l.delta > 0 ? "+" : "−"}
                  {n(Math.abs(l.delta))}
                </strong>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

const monthYear = (m: string) => new Date(`${m}-15T00:00:00`).toLocaleDateString(locale(), { month: "short", year: "2-digit" });

/** บิลที่ค้าง พร้อมปุ่มไปเว็บจ่ายเงิน (เว็บเท่านั้น) */
function Bills({ data }: { data: TokenData }) {
  const due = data.platform.history.filter((f) => f.status === "unpaid" || f.status === "overdue");
  return (
    <>
      {due.map((f) => {
        const checking = f.slip_status === "pending";
        return (
          <span key={f.id} className={checking ? "" : "bad"}>
            {checking
              ? t("บิล {0} {1} บาท รอทีมงานตรวจสลิป", { 0: thMonth(f.month), 1: n(f.fee) })
              : f.status === "overdue"
                ? t("บิล {0} {1} บาท เลยกำหนดแล้ว", { 0: thMonth(f.month), 1: n(f.fee) })
                : t("บิล {0} {1} บาท จ่ายภายใน {2}", {
                    0: thMonth(f.month),
                    1: n(f.fee),
                    2: new Date((f.due_at - 1) * 1000).toLocaleDateString(locale(), { day: "numeric", month: "short" }),
                  })}
          </span>
        );
      })}
      <Link href="/shop/pay/bills" className={`sv2-btn ${due.some((f) => f.slip_status !== "pending") ? "primary" : ""}`}>
        {due.length ? t("ดูบิลและจ่าย") : t("ดูบิลและใบเสร็จ")}
      </Link>
    </>
  );
}

/** กติกาค่าบริการและบิลเก่า อยู่หลังปุ่ม */
function HowFee({ data }: { data: TokenData }) {
  const [open, setOpen] = useState(false);
  const p = data.platform;
  return (
    <>
      <button className="sv2-btn" onClick={() => setOpen(true)}>
        {t("คิดเงินยังไง")}
      </button>
      {open && (
        <Sheet title={t("ค่าบริการคิดเงินยังไง")} onClose={() => setOpen(false)}>
          <div className="stack">
            <span>{t("คิดเป็นขั้นตามจำนวนออเดอร์ที่ขายสำเร็จในเดือนนั้น ออเดอร์ที่ยกเลิกไม่นับ")}</span>
            <span>{t("ออกบิลวันที่ 1 ของเดือนถัดไป มีเวลาจ่าย 7 วัน ไม่หักจาก Token")}</span>
            <span>{t("เกินกำหนด ร้านปิดรับออเดอร์จนกว่าจะจ่าย")}</span>
            {p.history.length > 0 && <strong>{t("เดือนก่อน ๆ")}</strong>}
            {p.history.map((f) => (
              <div key={f.id} className="row between small">
                <span>
                  {thMonth(f.month)} · {f.free ? t("ฟรี") : t("{0} บาท", { 0: n(f.fee) })}
                </span>
                {!f.free && <span className={`badge ${FEE_STATUS[f.status][1]}`}>{FEE_STATUS[f.status][0]}</span>}
              </div>
            ))}
          </div>
        </Sheet>
      )}
    </>
  );
}

type RefData = { code: string | null; reward: number; orders: number; invited: { name: string; status: string; completed: number; paid: boolean }[] };

/** ชวนร้านเพื่อนมาเปิด: รหัสชวนของร้าน + ร้านที่ชวนมาแล้ว (ซ่อนเมื่อแอดมินปิดรางวัล) */
function Referral() {
  const [r, setR] = useState<RefData | null>(null);
  const [copied, setCopied] = useState(false);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    api<RefData>("/shop/referral")
      .then(setR)
      .catch(() => setR(null));
  }, []);
  if (!r || !r.code || r.reward <= 0) return null;
  const link = `${location.origin}/shop/register?ref=${r.code}`;

  async function share() {
    setError(null);
    const text = t("มาเปิดร้านบนกินแถวนี้ด้วยกัน ใส่รหัสชวน {0} ตอนสมัคร", { 0: r!.code });
    try {
      if (navigator.share) await navigator.share({ title: t("กินแถวนี้สำหรับร้านค้า"), text, url: link });
      else {
        await navigator.clipboard.writeText(`${text}\n${link}`);
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      }
    } catch (e: any) {
      if (e?.name !== "AbortError") setError(t("คัดลอกไม่ได้ จดรหัสไว้แทน"));
    }
  }

  return (
    <div className="sa-group">
      <SheetRow icon="people" label={t("ชวนร้านเพื่อนมาเปิด")} sub={t("ได้ {0} Token ต่อร้าน", { 0: n(r.reward) })} onClick={() => setOpen(true)} />
      {open && (
        <Sheet title={t("ชวนร้านเพื่อนมาเปิด")} onClose={() => setOpen(false)}>
          <div className="stack">
            <span className="small">{t("ได้ {0} Token เมื่อร้านที่ชวนได้รับอนุมัติและขายสำเร็จครบ {1} ออเดอร์", { 0: n(r.reward), 1: n(r.orders) })}</span>
            <ErrorBox message={error} />
            <div className="shop-invite-box">
              <span className="small muted">{t("รหัสชวนของร้าน")}</span>
              <span className="invite-code">{r.code}</span>
              <span className="small muted">{t("ร้านใหม่ใส่รหัสนี้ตอนสมัครเปิดร้าน")}</span>
            </div>
            <div className="row wrap">
              <button className="btn primary" onClick={share}>
                {copied ? t("คัดลอกแล้ว") : t("ส่งลิงก์ชวน")}
              </button>
            </div>
            {r.invited.length > 0 && (
              <div className="stack" style={{ gap: 4 }}>
                {r.invited.map((i, k) => (
                  <div key={k} className="row between small">
                    <span>{i.name}</span>
                    <span className={`badge ${i.paid ? "ok" : i.status === "approved" ? "brand" : "warn"}`}>
                      {i.paid
                        ? t("ได้ Token แล้ว")
                        : i.status === "approved"
                          ? t("ขายแล้ว {0}/{1}", { 0: n(Math.min(i.completed, r.orders)), 1: n(r.orders) })
                          : t("รออนุมัติ")}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </Sheet>
      )}
    </div>
  );
}
