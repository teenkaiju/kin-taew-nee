import { useCallback, useEffect, useState } from "react";
import { api, baht, STATUS_TH } from "@/lib/api.ts";
import { usePolling } from "@/lib/polling.ts";
import { ErrorBox, Loading } from "@/components/ui.tsx";
import { MapView } from "@/components/MapPicker.tsx";
import { PushCard } from "@/components/PushCard.tsx";
import { ChatPanel } from "@/components/ChatPanel.tsx";
import { t } from "@/lib/i18n.ts";

type Job = {
  id: string;
  code: string;
  status: string;
  total: number;
  paid: boolean;
  customer_name: string;
  delivery_lat: number | null;
  delivery_lng: number | null;
  delivery_note: string | null;
  distance_m: number | null;
  items: { name: string; qty: number; options_text: string | null }[];
};

/** ลิงก์นำทางจากตำแหน่งปัจจุบันไปจุดส่ง (เปิดแอปแผนที่ในมือถือ) */
const directions = (lat: number, lng: number) => `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;

/** พนักงานส่ง: เห็นเฉพาะออเดอร์ที่ร้านมอบให้ */
export default function DeliveriesPage() {
  const [jobs, setJobs] = useState<Job[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  // คุยกับลูกค้าผ่านแชตออเดอร์ (ไม่โทร: เบอร์ลูกค้าไม่แสดงให้พนักงานส่ง)
  const [chatFor, setChatFor] = useState<string | null>(null);
  const [mapFor, setMapFor] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const r = await api<{ jobs: Job[] }>("/shop/deliveries");
      setJobs(r.jobs);
      setError(null);
    } catch (e: any) {
      setError(e.message);
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);
  usePolling(load, 10000);

  async function step(j: Job, s: "out" | "done") {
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
    <div className="stack" style={{ gap: 12, maxWidth: 640 }}>
      <h1 style={{ fontSize: 26 }}>{t("งานส่งของฉัน")}</h1>
      <ErrorBox message={error} />
      <PushCard purpose={t("แจ้งเมื่อร้านมอบงานส่งใหม่ให้คุณ")} compact />
      {!jobs && <Loading />}
      {jobs && active.length === 0 && <div className="empty">{t("ยังไม่มีงานส่ง ร้านมอบงานให้เมื่อไหร่จะขึ้นที่นี่")}</div>}
      {active.map((j) => {
        const point = j.delivery_lat != null && j.delivery_lng != null ? { lat: j.delivery_lat, lng: j.delivery_lng } : null;
        return (
          <article key={j.id} className="card stack" style={{ gap: 8 }} aria-label={t("ออเดอร์ #{0}", { 0: j.code })}>
            <div className="row between">
              <strong>#{j.code}</strong>
              <span className={`badge ${j.status === "delivering" ? "brand" : "warn"}`}>{j.status === "delivering" ? t("กำลังส่ง") : t("รอออกไปส่ง")}</span>
            </div>
            <ul className="order-items">
              {j.items.map((i, n) => (
                <li key={n}>
                  <b>{i.name}</b>
                  {i.options_text ? ` ${i.options_text}` : ""} x{i.qty}
                </li>
              ))}
            </ul>
            <div className="small">
              {j.distance_m != null && <b>{t("{0} กม.", { 0: (j.distance_m / 1000).toFixed(1) })}</b>}
              {j.delivery_note ? ` · ${j.delivery_note}` : ""}
            </div>
            <div className="row between small">
              <span>
                {j.customer_name} · {j.paid ? t("จ่ายแล้ว {0}", { 0: baht(j.total) }) : t("ยังไม่จ่าย {0}", { 0: baht(j.total) })}
              </span>
              <button className="btn sm" onClick={() => setChatFor(chatFor === j.id ? null : j.id)} aria-expanded={chatFor === j.id}>
                {chatFor === j.id ? t("ปิดแชต") : t("แชตกับลูกค้า")}
              </button>
            </div>
            {chatFor === j.id && <ChatPanel orderId={j.id} peerName={j.customer_name} />}
            {point && (
              <div className="row wrap">
                <button className="btn sm" onClick={() => setMapFor(mapFor === j.id ? null : j.id)} aria-expanded={mapFor === j.id}>
                  {mapFor === j.id ? t("ซ่อนแผนที่") : t("ดูแผนที่")}
                </button>
                <a className="btn sm" href={directions(point.lat, point.lng)} target="_blank" rel="noopener noreferrer">
                  {t("นำทาง")}
                </a>
              </div>
            )}
            {point && mapFor === j.id && <MapView point={point} height={200} label={t("แผนที่จุดส่ง")} />}
            {j.status === "preparing" ? (
              <button className="btn primary block" disabled={busy === j.id} onClick={() => step(j, "out")}>
                {t("ออกไปส่ง")}
              </button>
            ) : (
              <button className="btn primary block" disabled={busy === j.id} onClick={() => step(j, "done")}>
                {t("ส่งถึงแล้ว")}
              </button>
            )}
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
              <span className="badge ok">{STATUS_TH[j.status]}</span>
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
