import { ShopMenu, ShopPeople } from "../components/ShopParts.tsx";
import { ReviewList } from "../components/ReviewList.tsx";
/** รายละเอียดร้าน 1 ร้าน: ข้อมูล ตัวเลข 30 วัน เรื่องร้องเรียน ค่าบริการและ Token ประวัติ และการจัดการร้าน
 *  ไม่มียอดขายหรือเลขพร้อมเพย์ของร้าน (PRODUCT-RULES: แอดมินเห็นแค่จำนวนและสถานะ) */
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { api } from "@/lib/api.ts";
import { Link } from "@/app/router.tsx";
import { ErrorBox } from "@/components/ui.tsx";
import { Loading } from "../components/Skeleton.tsx";
import { getLang, locale, t } from "@/lib/i18n.ts";
import { toast } from "@/lib/motion.tsx";
import { DAY_EN, DAY_TH, slotsText, type Hours } from "@shared/hours.ts";
import { ask } from "../components/Ask.tsx";
import { KIND, OUTCOME, type Dispute } from "../components/DisputeParts.tsx";
import { TeamNotes } from "../components/TeamNotes.tsx";
import { Icon, Note } from "../components/AdminLayout.tsx";
import { dayMonth, whenTH } from "../lib/format.ts";
import { HoldForm, HoldTag, monthYear, type Hold } from "./AllShopsPage.tsx";
import { AUDIT_KIND } from "./AuditPage.tsx";

type Shop = {
  id: string;
  name: string;
  status: "pending" | "approved" | "changes_requested" | "rejected";
  phone: string | null;
  cuisine: string | null;
  image_url: string | null;
  is_open: boolean;
  approved_at: number | null;
  created_at: number;
  last_order_at: number | null;
  owner_name: string | null;
  owner_email: string | null;
  methods: { pickup: boolean; delivery: boolean; dinein: boolean };
  hours: Hours;
  menus: number;
  photos: number;
  people: number;
  rating: number | null;
  rating_count: number;
  signup_code: string | null;
  payout_changed_at: number | null;
  tokens: number;
  fee_overdue: boolean;
  free_until: string | null;
  hold: Hold | null;
};
type Data = {
  shop: Shop;
  numbers: {
    orders: number;
    cancels: number;
    accept_sec: number | null;
    others: { orders: number | null; cancels: number | null; accept_sec: number | null } | null;
  };
  cases: { id: string; kind: Dispute["kind"]; status: Dispute["status"]; created_at: number; code: string }[];
  fees: { id: string; month: string; fee: number; status: string; free: number; due_at: number }[];
  ledger: { id: string; delta: number; kind: string; note: string | null; created_at: number }[];
  log: { id: string; kind: string | null; detail: string | null; created_at: number; who: string | null; side: "team" | "shop" }[];
  now: number;
  demo?: boolean;
};
const TABS = [
  ["info", "ภาพรวม"],
  ["cases", "ร้องเรียน"],
  ["menu", "เมนู"],
  ["reviews", "รีวิว"],
  ["people", "คนในร้าน"],
  ["money", "บิลและ Token"],
  ["log", "ประวัติ"],
  ["manage", "จัดการร้าน"],
] as const;
type Tab = (typeof TABS)[number][0];
const FEE: Record<string, [string, string]> = {
  paid: ["จ่ายแล้ว", "ok"],
  waived: ["ยกเว้น", ""],
  unpaid: ["รอจ่าย", "warn"],
  overdue: ["เลยกำหนด", "bad"],
};

/** จันทร์ก่อน · วันติดกันที่เวลาเท่ากันรวมเป็นบรรทัดเดียว */
function hoursLines(h: Hours): [days: string, time: string][] {
  const names = getLang() === "en" ? DAY_EN : DAY_TH;
  const out: { from: number; to: number; time: string }[] = [];
  for (const d of [1, 2, 3, 4, 5, 6, 0]) {
    const time = h.days[d].length ? slotsText(h.days[d]) : t("หยุด");
    const last = out[out.length - 1];
    if (last?.time === time) last.to = d;
    else out.push({ from: d, to: d, time });
  }
  return out.map((x) => [x.from === x.to ? names[x.from] : `${names[x.from]}–${names[x.to]}`, x.time]);
}

const num = (v: number) => v.toLocaleString(locale());
const minutes = (sec: number) => (sec < 60 ? t("{n} วินาที", { n: sec }) : t("{n} นาที", { n: Math.round(sec / 60) }));

export default function ShopDetailPage({ id }: { id: string }) {
  const [d, setD] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);
  const strip = useRef<HTMLDivElement>(null);
  const [tab, setTab] = useState<Tab>(() => {
    const q = new URLSearchParams(location.search).get("tab");
    return TABS.some(([k]) => k === q) ? (q as Tab) : "info";
  });
  const ready = !!d;
  // แท็บที่เลือกต้องอยู่ในจอเสมอ (จอมือถือแถบแท็บเลื่อนซ้ายขวา)
  useEffect(() => {
    const on = strip.current?.querySelector<HTMLElement>(".on");
    if (on && strip.current) strip.current.scrollLeft = on.offsetLeft - 16;
  }, [tab, ready]);
  const load = useCallback(
    () =>
      api<Data>(`/admin/shop/${id}`)
        .then((r) => (setD(r), setError(null)))
        .catch((e) => setError(e.message)),
    [id]
  );
  useEffect(() => {
    load();
  }, [load]);

  const back = (
    <Link href="/admin/all-shops" className="adm-back">
      <Icon name="back" size={20} />
      {t("ร้านทั้งหมด")}
    </Link>
  );
  if (!d)
    return (
      <>
        {back}
        {error ? <ErrorBox message={error} /> : <Loading />}
      </>
    );
  const s = d.shop;
  const go = (k: Tab) => {
    setTab(k);
    history.replaceState(history.state, "", `/admin/shop/${id}${k === "info" ? "" : `?tab=${k}`}`);
  };
  const openCases = d.cases.filter((c) => c.status === "open").length;

  return (
    <>
      {back}
      <header className="adm-shophead">
        {s.image_url ? (
          <img src={s.image_url} alt="" />
        ) : (
          <span className="ph">
            <Icon name="shop" size={34} />
          </span>
        )}
        <div className="who">
          <h1>{s.name}</h1>
          <span className="adm-actions" style={{ gap: 8 }}>
            {s.status === "approved" ? <HoldTag hold={s.hold} open={s.is_open} /> : <span className="adm-tag warn">{t("ยังไม่เปิดร้าน")}</span>}
            {s.fee_overdue && <span className="adm-tag bad">{t("ค้างค่าบริการ")}</span>}
            <span className="adm-muted">{[s.cuisine, s.phone].filter(Boolean).join(" · ")}</span>
          </span>
        </div>
        <div className="adm-actions">
          <Link className="btn" href={`/admin/support?shop=${id}`}>
            {t("แชทกับร้าน")}
          </Link>
          <Link className="btn primary" href={`/admin/help/${id}`}>
            <Icon name="help" size={20} />
            {t("ช่วยตั้งค่าร้าน")}
          </Link>
        </div>
      </header>
      <div className="adm-tabs" role="tablist" aria-label={t("ข้อมูลร้าน")} ref={strip}>
        {TABS.map(([k, label]) => (
          <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? "on" : ""} onClick={() => go(k)}>
            {t(label)}
            {k === "menu" ? ` ${s.menus}` : k === "reviews" ? ` ${s.rating_count}` : k === "people" ? ` ${s.people}` : ""}
            {k === "cases" && openCases > 0 && <span className="n">{openCases}</span>}
          </button>
        ))}
      </div>
      <ErrorBox message={error} />
      {tab === "info" ? (
        <Info d={d} />
      ) : tab === "cases" ? (
        <Cases d={d} />
      ) : tab === "menu" ? (
        <ShopMenu id={id} />
      ) : tab === "reviews" ? (
        <ReviewList shop={id} />
      ) : tab === "people" ? (
        <ShopPeople id={id} />
      ) : tab === "money" ? (
        <Money d={d} />
      ) : tab === "log" ? (
        <Log d={d} />
      ) : (
        <Manage d={d} onDone={load} onError={setError} />
      )}
    </>
  );
}

function Kv({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <dl className="adm-dl">
      {rows.map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  );
}

function Info({ d }: { d: Data }) {
  const s = d.shop;
  const n = d.numbers;
  const ways = [s.methods.pickup && t("รับที่ร้าน"), s.methods.delivery && t("ร้านส่ง"), s.methods.dinein && t("กินที่ร้าน")].filter(Boolean).join(" · ");
  const avg = (v: number | null | undefined, f: (n: number) => string) => (v == null ? "" : t("ร้านอื่นเฉลี่ย {0}", { 0: f(v) }));
  const BIG: [string, string, string][] = [
    [num(n.orders), t("ออเดอร์ 30 วัน"), avg(n.others?.orders, num)],
    [num(n.cancels), t("ร้านยกเลิก"), avg(n.others?.cancels, num)],
    [n.accept_sec == null ? "–" : minutes(n.accept_sec), t("เวลายืนยันสลิป"), avg(n.others?.accept_sec, minutes)],
    [s.rating == null ? "–" : `${s.rating}`, t("คะแนนรีวิว"), t("{n} รีวิว", { n: s.rating_count })],
  ];
  return (
    <>
      <TeamNotes side="shop" id={s.id} />
      <div className="adm-stats">
        {BIG.map(([v, k, sub]) => (
          <div key={k} className="adm-stat">
            <span className="v">{v}</span>
            <span className="k">{k}</span>
            {sub && <span className="s">{sub}</span>}
          </div>
        ))}
      </div>
      <div className="adm-split wide">
        <section className="adm-sheet" aria-labelledby="own-h">
          <h2 id="own-h">{t("ร้านและเจ้าของ")}</h2>
          <Kv
            rows={[
              [t("เจ้าของร้าน"), s.owner_name || "–"],
              [t("อีเมล"), s.owner_email || "–"],
              [t("เบอร์ร้าน"), s.phone ? <a href={`tel:${s.phone}`}>{s.phone}</a> : "–"],
              [t("คนในร้าน"), t("{n} คน", { n: s.people })],
              [t("เข้าร่วมเมื่อ"), dayMonth(s.approved_at ?? s.created_at)],
              [t("ออเดอร์ล่าสุด"), s.last_order_at ? whenTH(s.last_order_at) : t("ยังไม่มี")],
              ...(s.signup_code ? ([[t("โค้ดที่ใส่ตอนสมัคร"), s.signup_code]] as [string, ReactNode][]) : []),
              [t("เปลี่ยนพร้อมเพย์ล่าสุด"), s.payout_changed_at ? whenTH(s.payout_changed_at) : t("ไม่เคยเปลี่ยน")],
            ]}
          />
        </section>
        <section className="adm-sheet" aria-labelledby="set-h">
          <h2 id="set-h">{t("การตั้งร้าน")}</h2>
          <Kv
            rows={[
              [t("รับออเดอร์แบบ"), ways || "–"],
              [t("เมนู"), t("{0} เมนู · มีรูป {1}", { 0: s.menus, 1: s.photos })],
              [
                t("เวลาเปิด-ปิด"),
                <span key="h" className="adm-hours">
                  {s.hours.auto
                    ? hoursLines(s.hours).map(([days, time]) => (
                        <span key={days}>
                          {days} {time}
                        </span>
                      ))
                    : t("ร้านกดเปิดปิดเอง")}
                </span>,
              ],
            ]}
          />
        </section>
      </div>
    </>
  );
}

function Cases({ d }: { d: Data }) {
  if (!d.cases.length) return <div className="empty">{t("ร้านนี้ยังไม่มีเรื่องร้องเรียน")}</div>;
  return (
    <div className="adm-tbl-wrap">
      <table className="adm-tbl fit">
        <thead>
          <tr>
            <th scope="col">{t("เรื่อง")}</th>
            <th scope="col">{t("ผล")}</th>
            <th scope="col">{t("เมื่อ")}</th>
          </tr>
        </thead>
        <tbody>
          {d.cases.map((c) => (
            <tr key={c.id}>
              <td>
                <Link className="row-btn" href={`/admin/disputes/${c.id}`}>
                  {KIND[c.kind]}
                </Link>
                <div className="adm-muted">#{c.code}</div>
              </td>
              <td>
                <span className={`adm-tag ${OUTCOME[c.status][1]}`}>{OUTCOME[c.status][0]}</span>
              </td>
              <td className="nw adm-muted">{whenTH(c.created_at)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Money({ d }: { d: Data }) {
  const s = d.shop;
  const free = s.free_until && s.free_until >= new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 7);
  return (
    <div className="adm-split wide">
      <section className="adm-section" aria-labelledby="fee-h">
        <div className="adm-card-head">
          <h2 id="fee-h">{t("ค่าบริการ")}</h2>
          {free && <span className="adm-tag ok">{t("ใช้ฟรีถึงสิ้นเดือน {0}", { 0: monthYear(s.free_until!) })}</span>}
        </div>
        {d.fees.length === 0 ? (
          <div className="empty">{t("ยังไม่มีบิล")}</div>
        ) : (
          <table className="adm-tbl fit">
            <tbody>
              {d.fees.map((f) => (
                <tr key={f.id}>
                  <td>{monthYear(f.month)}</td>
                  <td>{f.free ? t("ฟรี") : `${num(f.fee)}฿`}</td>
                  <td className="r">
                    <span className={`adm-tag ${FEE[f.status]?.[1] ?? ""}`}>{f.free ? t("ช่วงใช้ฟรี") : t(FEE[f.status]?.[0] ?? f.status)}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
      <section className="adm-section" aria-labelledby="tok-h">
        <div className="adm-card-head">
          <h2 id="tok-h">{t("Token คงเหลือ {0}", { 0: num(s.tokens) })}</h2>
          <Link className="btn sm" href={`/admin/topups?shop=${s.id}`}>
            {t("ปรับ Token ด้วยมือ")}
          </Link>
        </div>
        {d.ledger.length === 0 ? (
          <div className="empty">{t("ยังไม่มีรายการ")}</div>
        ) : (
          <table className="adm-tbl fit">
            <tbody>
              {d.ledger.map((l) => (
                <tr key={l.id}>
                  <td>
                    {t(l.note || l.kind)}
                    <div className="adm-muted">{whenTH(l.created_at)}</div>
                  </td>
                  <td className={`r nw${l.delta > 0 ? " plus" : ""}`}>{(l.delta > 0 ? "+" : "") + num(l.delta)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}

function Log({ d }: { d: Data }) {
  if (!d.log.length) return <div className="empty">{t("ยังไม่มีประวัติของร้านนี้")}</div>;
  return (
    <ul className="adm-log">
      {d.log.map((l) => (
        <li key={l.id}>
          <time>{whenTH(l.created_at)}</time>
          <span>
            <strong>{l.kind === "payout" ? t("ร้านเปลี่ยนบัญชีรับเงิน") : t(AUDIT_KIND[l.kind ?? "other"] ?? "อื่น ๆ")}</strong>
            {l.detail && <span>{l.detail}</span>}
            <span className="adm-muted">{l.side === "team" ? t("ทีมงาน · {0}", { 0: l.who ?? "–" }) : t("ร้าน · {0}", { 0: l.who ?? "–" })}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

function Manage({ d, onDone, onError }: { d: Data; onDone: () => void; onError: (m: string) => void }) {
  const s = d.shop;
  const demo = !!d.demo;
  async function giveFree() {
    const ok = await ask({
      title: t("ให้ {0} ใช้ฟรีเพิ่ม 1 เดือน?", { 0: s.name }),
      body: t("ต่อจากช่วงฟรีเดิม หรือเริ่มเดือนนี้ถ้าหมดไปแล้ว บิลที่ออกไปแล้วไม่เปลี่ยน"),
      ok: t("ให้ฟรีเพิ่ม"),
    });
    if (!ok) return;
    try {
      const r = await api<{ free_until: string }>(`/admin/shops/${s.id}/free-months`, { method: "POST", json: { months: 1 } });
      toast(t("{0} ใช้ฟรีถึงสิ้นเดือน {1}", { 0: s.name, 1: monthYear(r.free_until) }));
      onDone();
    } catch (e: any) {
      onError(e.message);
    }
  }
  if (s.status !== "approved")
    return (
      <Note tone="warn" icon="warn">
        {t("ร้านนี้ยังไม่เปิด จัดการใบสมัครได้ในแท็บขอเปิดร้าน")} <Link href="/admin/shops">{t("ไปหน้าขอเปิดร้าน")}</Link>
      </Note>
    );
  return (
    <div className="adm-split wide">
      <section className="adm-sheet" aria-labelledby="hold-h">
        <h2 id="hold-h">{t("ซ่อนหรือระงับร้าน")}</h2>
        {s.hold && (
          <Note tone="warn" icon="warn">
            {s.hold.reason} · {s.hold.until ? t("ถึง {0}", { 0: dayMonth(s.hold.until) }) : t("จนกว่าจะปลด")}
          </Note>
        )}
        <HoldForm key={`${s.hold?.kind}-${s.hold?.at}`} shop={s} demo={demo} onDone={onDone} />
      </section>
      <section className="adm-sheet" aria-labelledby="free-h">
        <h2 id="free-h">{t("ช่วงใช้ฟรี")}</h2>
        <span>{s.free_until ? t("ใช้ฟรีถึงสิ้นเดือน {0}", { 0: monthYear(s.free_until) }) : t("ไม่มีช่วงใช้ฟรี")}</span>
        <button type="button" className="btn" style={{ alignSelf: "flex-start" }} disabled={demo} onClick={giveFree}>
          {t("ให้ฟรีเพิ่ม 1 เดือน")}
        </button>
      </section>
    </div>
  );
}
