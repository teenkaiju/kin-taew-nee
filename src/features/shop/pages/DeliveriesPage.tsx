import { useCallback, useEffect, useState } from "react";
import { api, baht, STATUS_TH, timeTH } from "@/lib/api.ts";
import { usePolling } from "@/lib/polling.ts";
import { ErrorBox, Loading } from "@/components/ui.tsx";
import { MapView } from "@/components/MapPicker.tsx";
import { PushCard } from "@/components/PushCard.tsx";
import { ChatPanel } from "@/components/ChatPanel.tsx";
import { t } from "@/lib/i18n.ts";
import { Glyph } from "@/features/shop/icons.tsx";
import { DutySwitch, dutyStamp, type Duty } from "@/features/shop/components/DutySwitch.tsx";
import { ChatIcon } from "@/features/shop/icons.tsx";

const PinIcon = () => (
  <svg
    width="16"
    height="16"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M12 21s7-6.2 7-12a7 7 0 0 0-14 0c0 5.8 7 12 7 12z" />
    <circle cx="12" cy="9" r="2.5" />
  </svg>
);
const MapIcon = () => (
  <svg
    width="20"
    height="20"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2z" />
    <path d="M9 4v14M15 6v14" />
  </svg>
);
const NavIcon = () => (
  <svg
    width="20"
    height="20"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="m3 11 18-8-8 18-2-8-8-2z" />
  </svg>
);

type Job = {
  id: string;
  code: string;
  status: string;
  total: number;
  paid: boolean;
  customer_name: string;
  /** มีเฉพาะตอนกำลังไปส่ง */
  phone?: string | null;
  delivery_lat: number | null;
  delivery_lng: number | null;
  delivery_note: string | null;
  distance_m: number | null;
  /** เรียกลูกค้ามารับแล้วเมื่อไหร่ */
  arrived_at?: number | null;
  items: { name: string; qty: number; options_text: string | null }[];
};

/** ลิงก์นำทางจากตำแหน่งปัจจุบันไปจุดส่ง (เปิดแอปแผนที่ในมือถือ) */
const directions = (lat: number, lng: number) => `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;

/** พนักงานส่ง: เห็นเฉพาะออเดอร์ที่ร้านมอบให้ */
export default function DeliveriesPage({ duty }: { duty: Duty }) {
  const [jobs, setJobs] = useState<Job[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  // คุยกับลูกค้าผ่านแชทออเดอร์ · โทรได้เฉพาะระหว่างไปส่ง
  const [chatFor, setChatFor] = useState<string | null>(null);
  const [mapFor, setMapFor] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const setDuty = duty.set;
  const load = useCallback(async () => {
    try {
      const asked = dutyStamp.n;
      const r = await api<{ jobs: Job[]; on_duty: boolean }>("/shop/deliveries");
      setJobs(r.jobs);
      if (asked === dutyStamp.n) setDuty(r.on_duty);
      setError(null);
    } catch (e: any) {
      setError(e.message);
    }
  }, [setDuty]);
  useEffect(() => {
    load();
  }, [load]);
  usePolling(load, 10000);

  async function step(j: Job, s: "out" | "here" | "done") {
    setBusy(j.id);
    try {
      await api(`/shop/deliveries/${j.id}/${s}`, { method: "POST", json: {} });
      await load();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(null);
    }
  }

  const active = (jobs ?? []).filter((j) => j.status === "preparing" || j.status === "delivering");
  const done = (jobs ?? []).filter((j) => j.status !== "preparing" && j.status !== "delivering");

  return (
    <div className="stack shop-jobs" style={{ gap: 10, maxWidth: 640 }}>
      <h1 style={{ fontSize: 26 }}>{t("งานส่งของฉัน")}</h1>
      <DutySwitch role="delivery" duty={duty} />
      <ErrorBox message={error} />
      <PushCard purpose={t("แจ้งเมื่อร้านมอบงานส่งใหม่ให้คุณ")} compact />
      {!jobs && <Loading />}
      {jobs && active.length === 0 && <div className="empty">{duty.on ? t("ยังไม่มีงานส่ง ร้านมอบงานให้เมื่อไหร่จะขึ้นที่นี่") : t("เปิดรับงานก่อน ร้านจึงจะมอบงานให้ได้")}</div>}
      {active.map((j) => {
        const point = j.delivery_lat != null && j.delivery_lng != null ? { lat: j.delivery_lat, lng: j.delivery_lng } : null;
        return (
          <article key={j.id} className="shop-job" aria-label={t("ออเดอร์ #{0}", { 0: j.code })}>
            <div className="row between">
              <strong style={{ fontSize: 16 }}>#{j.code}</strong>
              <span className={`shop-st ${j.status === "delivering" ? "blue" : "ok"}`}>{j.status === "delivering" ? t("กำลังส่ง") : t("รอออกไปส่ง")}</span>
            </div>
            <span className="items">{j.items.map((i) => `${i.name}${i.options_text ? ` ${i.options_text}` : ""} x${i.qty}`).join(", ")}</span>
            {(j.distance_m != null || j.delivery_note) && (
              <div className="shop-job-note">
                <PinIcon />
                <span>
                  {j.distance_m != null && <b>{t("{0} กม.", { 0: (j.distance_m / 1000).toFixed(1) })}</b>}
                  {j.delivery_note ? ` · ${j.delivery_note}` : ""}
                </span>
              </div>
            )}
            <span className="small muted">
              {j.customer_name} · {j.paid ? t("จ่ายแล้ว {0}", { 0: baht(j.total) }) : t("ยังไม่จ่าย {0}", { 0: baht(j.total) })}
            </span>
            {chatFor === j.id && <ChatPanel orderId={j.id} peerName={j.customer_name} />}
            {j.phone && (
              <a className="btn shop-call" href={`tel:${j.phone}`}>
                <Glyph name="phone" />
                {t("โทรหาลูกค้า")}
              </a>
            )}
            {point && mapFor === j.id && <MapView point={point} height={200} label={t("แผนที่จุดส่ง")} />}
            {j.status === "delivering" &&
              (j.arrived_at ? (
                <span className="small" role="status">
                  {t("เรียกลูกค้าแล้ว {0} น.", { 0: timeTH(j.arrived_at) })}
                </span>
              ) : (
                <button className="btn" disabled={busy === j.id} onClick={() => step(j, "here")}>
                  {t("ถึงแล้ว เรียกลูกค้ามารับ")}
                </button>
              ))}
            <div className="row" style={{ gap: 8 }}>
              {j.status === "preparing" ? (
                <button className="btn primary spacer" disabled={busy === j.id} onClick={() => step(j, "out")}>
                  {t("ออกไปส่ง")}
                </button>
              ) : (
                <button className="btn primary spacer" disabled={busy === j.id} onClick={() => step(j, "done")}>
                  {t("ส่งถึงแล้ว")}
                </button>
              )}
              <button
                className="btn shop-sq"
                onClick={() => setChatFor(chatFor === j.id ? null : j.id)}
                aria-expanded={chatFor === j.id}
                aria-label={chatFor === j.id ? t("ปิดแชต") : t("แชตกับลูกค้า")}
              >
                <ChatIcon />
              </button>
              {point && (
                <>
                  <button
                    className="btn shop-sq"
                    onClick={() => setMapFor(mapFor === j.id ? null : j.id)}
                    aria-expanded={mapFor === j.id}
                    aria-label={mapFor === j.id ? t("ซ่อนแผนที่") : t("ดูแผนที่")}
                  >
                    <MapIcon />
                  </button>
                  <a
                    className="btn shop-sq"
                    href={directions(point.lat, point.lng)}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={t("นำทางด้วย Google Maps")}
                  >
                    <NavIcon />
                  </a>
                </>
              )}
            </div>
          </article>
        );
      })}
      {done.length > 0 && (
        <section className="stack" style={{ gap: 6 }}>
          <h2>{t("ส่งแล้ว (6 ชม. ล่าสุด)")}</h2>
          {done.map((j) => (
            <div key={j.id} className="row between small" style={{ borderBottom: "1px solid var(--line-soft)", paddingBottom: 6 }}>
              <span>
                #{j.code} · {j.customer_name}
              </span>
              <span className="shop-st ok">{STATUS_TH[j.status]}</span>
            </div>
          ))}
        </section>
      )}
      <p className="small muted" style={{ margin: 0 }}>
        {t("เห็นเฉพาะออเดอร์ที่ร้านมอบให้คุณ")}
      </p>
    </div>
  );
}
