/** เว็บจ่ายเงินของร้าน: แท็บเติม Token และแท็บค่าบริการ (เจ้าของร้านที่อนุมัติแล้ว) */
import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api.ts";
import { fetchRecent } from "@/lib/recent.ts";
import { uploadSlip } from "@/lib/image.ts";
import { Link } from "@/app/router.tsx";
import { ErrorBox, LoadError, Loading } from "@/components/ui.tsx";
import { t } from "@/lib/i18n.ts";
import { useTokens, type TokenData } from "@/features/shop/pages/TokensPage.tsx";
import { bestPromo, type PromoRule } from "@shared/token-promo.ts";
import { dayText, monthText, n, PAY_BILLS, payBy, PayDone, PayFrame, QrPay, timeText } from "./kit.tsx";

const QR_TTL = 30 * 60;
const nowSec = () => Math.floor(Date.now() / 1000);

export default function PayApp({ path, shopName }: { path: string; shopName: string }) {
  const { data, error, load } = useTokens();
  if (!data) return <main className="pay-wait">{error ? <LoadError message={error} onRetry={load} /> : <Loading />}</main>;
  const props = { data, shopName, reload: load };
  return path.startsWith(PAY_BILLS) ? <BillsTab {...props} /> : <TokenTab {...props} />;
}

type Props = { data: TokenData; shopName: string; reload: () => void };
type Open = { id: string; amount: number; pay: number; bonus: number; expires_at: number };
type Step = { at: "pick" } | { at: "qr"; open: Open } | { at: "done" | "wait"; amount: number };

function TokenTab({ data, shopName, reload }: Props) {
  const { topup, ledger, ads } = data;
  const [step, setStep] = useState<Step>({ at: "pick" });
  const [preset, setPreset] = useState(300);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [promos, setPromos] = useState<PromoRule[]>([]);
  // โหลดใหม่ทุกครั้งที่กลับมาเลือกยอด: สิทธิ์อาจใช้ครบหรือโปรจบไปแล้ว (พลาดก็เติมราคาเต็มได้ เซิร์ฟเวอร์คิดราคาเอง)
  useEffect(() => {
    if (step.at === "pick")
      api<{ promos: PromoRule[] }>("/shop/token-promos")
        .then((r) => setPromos(r.promos))
        .catch(() => {});
  }, [step.at]);
  const amount = typed ? Number(typed) : preset;
  const deal = bestPromo(promos, amount);
  const top = promos.length ? (deal?.promo ?? [...promos].sort((a, b) => a.min_amount - b.min_amount)[0]) : null;
  const ok = amount >= topup.min && amount <= topup.max;
  const waiting = topup.recent.find((x) => x.status === "pending");
  const refused = topup.recent[0]?.status === "rejected" ? topup.recent[0] : null;
  // เปิดหน้าใหม่ระหว่างไปโอน: กลับมารายการเดิมได้ ไม่ต้องสร้าง QR ใหม่
  const half = topup.recent.find((x) => x.status === "awaiting_slip" && x.created_at + QR_TTL > nowSec());

  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  const start = () =>
    run(async () => {
      setStep({ at: "qr", open: await api<Open>("/shop/tokens/topups", { method: "POST", json: { amount } }) });
      window.scrollTo(0, 0);
    });
  const cancel = (o: Open) =>
    run(async () => {
      await api(`/shop/tokens/topups/${o.id}/cancel`, { method: "POST" });
      setStep({ at: "pick" });
      reload();
    });
  const send = (o: Open) => (f: File) =>
    run(async () => {
      const r = (await uploadSlip(`/shop/tokens/topups/${o.id}/slip`, f)) as { approved?: boolean };
      setStep({ at: r?.approved ? "done" : "wait", amount: o.amount + o.bonus });
      reload();
      window.scrollTo(0, 0);
    });

  const adsToday = ads.search.today_spent + (ads.banner.mine?.stats?.today_cost ?? 0);
  return (
    <PayFrame
      who={shopName}
      site={t("กินแถวนี้ สำหรับร้าน")}
      tab="token"
      label={t("มีอยู่ตอนนี้")}
      big={n(data.balance)}
      unit="Token"
      under={t("1 Token เท่ากับ 1 บาท ไม่มีวันหมดอายุ")}
      factsTitle={t("ใช้ Token กับอะไร")}
      facts={[
        [t("โฆษณาวันนี้"), t("{0} Token", { 0: n(adsToday) })],
        [t("ค่าบริการรายเดือน"), t("จ่ายเป็นบาท ไม่หัก Token")],
      ]}
    >
      {step.at === "pick" && (
        <>
          <h1>{t("เติมเท่าไรดี")}</h1>
          {waiting && (
            <div className="pay-note wait" role="status">
              <strong>{t("เติม {0} Token รอทีมงานตรวจสลิป", { 0: n(waiting.amount) })}</strong>
              <span>{t("ไม่ต้องโอนซ้ำ ตรวจเสร็จแล้วแจ้งในแอปร้าน")}</span>
            </div>
          )}
          {refused && (
            <div className="pay-note bad">
              <strong>{t("สลิปเติม {0} Token ไม่ผ่าน", { 0: n(refused.amount) })}</strong>
              {refused.admin_note && <span>{refused.admin_note}</span>}
            </div>
          )}
          {half && (
            <div className="pay-note">
              <strong>{t("เติม {0} Token ค้างไว้", { 0: n(half.amount) })}</strong>
              <button
                type="button"
                className="pay-link"
                onClick={() =>
                  setStep({ at: "qr", open: { id: half.id, amount: half.amount, pay: half.pay, bonus: half.bonus, expires_at: half.created_at + QR_TTL } })
                }
              >
                {t("กลับไปที่ QR เดิม")}
              </button>
            </div>
          )}
          {topup.available ? (
            <>
              {top && (
                <div className={`pay-promo${deal ? " on" : ""}`} role="status">
                  <span>{top.name}</span>
                  <strong>{top.kind === "pct" ? t("ลด {0}%", { 0: top.value }) : t("แถม {0} Token", { 0: n(top.value) })}</strong>
                  <p>
                    {top.min_amount ? t("เติมครบ {0} บาท", { 0: n(top.min_amount) }) : t("ไม่มีขั้นต่ำ")}
                    {top.ends_at && ` · ${t("ถึง {0}", { 0: dayText(top.ends_at - 1) })}`}
                  </p>
                </div>
              )}
              <div className="pay-packs">
                {[100, 300, 500, 1000].map((v) => (
                  <button
                    key={v}
                    type="button"
                    aria-pressed={!typed && preset === v}
                    onClick={() => {
                      setPreset(v);
                      setTyped("");
                    }}
                  >
                    <strong>{t("{0} Token", { 0: n(v) })}</strong>
                    {(() => {
                      const d = bestPromo(promos, v);
                      return d && <span className="deal">{d.bonus ? t("แถมอีก {0}", { 0: n(d.bonus) }) : t("จ่าย {0} บาท", { 0: n(d.pay) })}</span>;
                    })()}
                    <span>{t("โฆษณาราว {0} ออเดอร์", { 0: n(Math.floor(v / Math.max(1, ads.order_price))) })}</span>
                  </button>
                ))}
              </div>
              <label className="pay-field">
                {t("หรือใส่จำนวนเอง")}
                <input
                  inputMode="numeric"
                  value={typed}
                  placeholder={t("{0} ถึง {1}", { 0: n(topup.min), 1: n(topup.max) })}
                  aria-invalid={!ok}
                  onChange={(e) => setTyped(e.target.value.replace(/\D/g, "").slice(0, 6))}
                />
              </label>
              {!ok && (
                <p className="pay-bad" role="alert">
                  {t("เติมได้ครั้งละ {0} ถึง {1} Token", { 0: n(topup.min), 1: n(topup.max) })}
                </p>
              )}
              <div className="pay-row">
                <span>{t("จ่าย")}</span>
                <strong>
                  {ok && deal && deal.pay < amount && <s>{n(amount)}</s>} {ok ? t("{0} บาท", { 0: n(deal?.pay ?? amount) }) : "–"}
                </strong>
              </div>
              {ok && deal && (
                <div className="pay-row got">
                  <span>{t("ได้รับ")}</span>
                  <strong>{t("{0} Token", { 0: n(amount + deal.bonus) })}</strong>
                </div>
              )}
              <ErrorBox message={error} />
              <button type="button" className="pay-btn" disabled={!ok || busy} onClick={start}>
                {busy ? t("กำลังสร้าง QR…") : t("ไปสแกนจ่าย")}
              </button>
              <p className="pay-mid pay-soft">{t("คืนเป็นเงินไม่ได้ · ไม่มีวันหมดอายุ")}</p>
            </>
          ) : (
            <p>{t("ยังเติม Token ไม่ได้ — รอแอดมินเปิดบัญชีรับเงิน")}</p>
          )}
          <section className="pay-log">
            <h2>{t("ความเคลื่อนไหว Token")}</h2>
            {ledger.length === 0 ? (
              <p className="pay-soft">{t("ยังไม่มีรายการ")}</p>
            ) : (
              <ul>
                {ledger.slice(0, 8).map((l, i) => (
                  <li key={i}>
                    <span>
                      {l.note}
                      <span className="pay-soft">{dayText(l.created_at)}</span>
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
        </>
      )}
      {step.at === "qr" && (
        <>
          <div className="pay-row">
            <h1>{t("สแกนจ่าย {0} บาท", { 0: n(step.open.pay) })}</h1>
            <button type="button" className="pay-link" disabled={busy} onClick={() => cancel(step.open)}>
              {t("แก้จำนวน")}
            </button>
          </div>
          {(step.open.bonus > 0 || step.open.pay < step.open.amount) && (
            <p className="pay-soft">{t("ได้ {0} Token เข้าร้าน", { 0: n(step.open.amount + step.open.bonus) })}</p>
          )}
          <ErrorBox message={error} />
          <QrPay
            src={`/api/shop/tokens/topups/${step.open.id}/qr.svg`}
            amount={step.open.pay}
            receiver={topup.receiver_name}
            until={t("QR นี้ใช้ได้ถึง {0} น.", { 0: timeText(step.open.expires_at) })}
            file={`kintaewnee-token-${step.open.amount}`}
            onSlip={send(step.open)}
          />
        </>
      )}
      {step.at === "wait" && (
        <>
          <h1>{t("รอทีมงานตรวจ")}</h1>
          <div className="pay-note wait" role="status">
            <strong>{t("ไม่ต้องโอนซ้ำ")}</strong>
            <span>{t("ตรวจแล้ว {0} Token จะเข้าให้ครบ และแจ้งในแอปร้าน", { 0: n(step.amount) })}</span>
          </div>
          <button type="button" className="pay-btn line" onClick={() => setStep({ at: "pick" })}>
            {t("กลับหน้าเติม Token")}
          </button>
        </>
      )}
      {step.at === "done" && (
        <>
          <PayDone title={t("เข้าแล้ว {0} Token", { 0: n(step.amount) })}>
            <p className="pay-soft">{t("ใช้ได้ทันทีในแอปร้าน")}</p>
          </PayDone>
          <button type="button" className="pay-btn" onClick={() => setStep({ at: "pick" })}>
            {t("เสร็จแล้ว")}
          </button>
        </>
      )}
    </PayFrame>
  );
}

type Row = {
  id: string;
  month: string;
  no: string | null;
  orders: number;
  fee: number;
  status: "unpaid" | "paid" | "overdue" | "waived";
  free: boolean;
  due_at: number;
  paid_at: number | null;
  slip_status: "pending" | "approved" | "rejected" | null;
  path: string | null;
};

function BillsTab({ data, shopName }: Props) {
  const p = data.platform;
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => {
    setError(null);
    fetchRecent<{ history: Row[] }>("/shop/bills")
      .then((r) => setRows(r.history))
      .catch((e) => setError(e.message));
  }, []);
  useEffect(load, [load]);
  const isDue = (r: Row) => r.status === "unpaid" || r.status === "overdue";
  const due = (rows ?? []).filter(isDue).reverse();
  const past = (rows ?? []).filter((r) => !isDue(r));
  const total = due.reduce((s, r) => s + r.fee, 0);
  const late = due.some((r) => r.status === "overdue" && r.slip_status !== "pending");
  const off = p.free && !p.free_until;
  return (
    <PayFrame
      tone={late ? "red" : "brown"}
      who={shopName}
      site={t("กินแถวนี้ สำหรับร้าน")}
      tab="bills"
      label={t("ต้องจ่ายตอนนี้")}
      big={rows ? n(total) : "–"}
      unit={t("บาท")}
      under={late ? t("ร้านปิดรับออเดอร์ชั่วคราว จนกว่าจะจ่าย") : rows && !due.length ? t("ไม่มีบิลค้าง") : undefined}
      factsTitle={t("เดือนนี้")}
      facts={[
        [t("ออเดอร์สำเร็จ"), n(p.completed)],
        [t("ค่าบริการถ้าจบเดือนวันนี้"), p.free ? t("ฟรี") : t("{0} บาท", { 0: n(p.estimate.fee) })],
      ]}
    >
      {error ? (
        <LoadError message={error} onRetry={load} />
      ) : !rows ? (
        <Loading />
      ) : (
        <>
          {due.map((r) => {
            const checking = r.slip_status === "pending";
            return (
              <section key={r.id} className={`pay-due ${r.status === "overdue" && !checking ? "late" : ""}`}>
                <h1>{t("ค่าบริการ {0}", { 0: monthText(r.month) })}</h1>
                <span className="pay-big">
                  <strong>{n(r.fee)}</strong>
                  <span>{t("บาท")}</span>
                </span>
                <span>
                  {t("{0} ออเดอร์", { 0: n(r.orders) })} ·{" "}
                  {checking
                    ? t("รอทีมงานตรวจสลิป")
                    : r.status === "overdue"
                      ? t("ครบกำหนดเมื่อ {0}", { 0: payBy(r.due_at) })
                      : t("จ่ายภายใน {0}", { 0: payBy(r.due_at) })}
                </span>
                {r.path && (
                  <Link href={r.path} className={`pay-btn ${checking ? "line" : ""}`}>
                    {checking ? t("ดูสถานะ") : t("จ่ายบิลนี้")}
                  </Link>
                )}
              </section>
            );
          })}
          <section>
            <h2>{t("เดือนนี้")}</h2>
            <p>
              {off
                ? t("ตอนนี้ยังไม่คิดค่าบริการ · ขายสำเร็จ {0} ออเดอร์", { 0: n(p.completed) })
                : p.free
                  ? t("ใช้ฟรีถึงสิ้นเดือน {0} · ขายสำเร็จ {1} ออเดอร์", { 0: monthText(p.free_until!), 1: n(p.completed) })
                  : t("ขายสำเร็จ {0} ออเดอร์ อยู่ในขั้น {1} บาท", { 0: n(p.completed), 1: n(p.estimate.fee) })}
            </p>
            {!p.free && <p className="pay-soft">{t("ออกบิลวันที่ 1 ของเดือนถัดไป มีเวลาจ่าย 7 วัน ไม่หักจาก Token")}</p>}
          </section>
          <section className="pay-log">
            <h2>{t("บิลที่ผ่านมา")}</h2>
            {past.length === 0 ? (
              <p className="pay-soft">{t("ยังไม่มีบิล")}</p>
            ) : (
              <ul>
                {past.map((r) => (
                  <li key={r.id}>
                    <span>
                      {monthText(r.month)}
                      <span className="pay-soft">
                        {r.free
                          ? t("ใช้ฟรี · {0} ออเดอร์", { 0: n(r.orders) })
                          : r.status === "waived"
                            ? t("ทีมงานยกเว้นให้")
                            : t("{0} ออเดอร์ · {1} บาท", { 0: n(r.orders), 1: n(r.fee) })}
                      </span>
                    </span>
                    {r.status === "paid" && r.path ? (
                      <Link href={`${r.path}/doc`} className="pay-link">
                        {t("ดูเอกสาร")}
                      </Link>
                    ) : (
                      <span className="pay-soft">{t("{0} บาท", { 0: 0 })}</span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </PayFrame>
  );
}
