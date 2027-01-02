import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { api, baht, STATUS_TH, timeTH } from "@/lib/api.ts";
import { useShopPolling } from "@/features/shop/live.ts";
import { ErrorBox, Loading } from "@/components/ui.tsx";
import { MapView, PointsMap, type MapPoint } from "@/components/MapPicker.tsx";
import { PushCard } from "@/components/PushCard.tsx";
import { Link } from "@/app/router.tsx";
import { PhotoButton } from "@/components/PhotoViewer.tsx";
import { fetchRecent, last } from "@/lib/recent.ts";
import { Sheet, SheetRow } from "@/features/shop/components/Sheet.tsx";
import { DeliverSheet } from "@/features/shop/components/DeliverSheet.tsx";
import { JOBS_PATH, jobPhoto, type Job, type Jobs } from "@/features/shop/jobs.ts";
import { BOARD_EVENT } from "@/features/shop/components/WalkinPanel.tsx";
import { hold, stepBody } from "@/features/shop/undo.ts";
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

/** ลิงก์นำทางจากตำแหน่งปัจจุบันไปจุดส่ง (เปิดแอปแผนที่ในมือถือ) */
const directions = (lat: number, lng: number) => `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;

/** ปุ่มเล็กในแถวเดียวกัน: รูป + ชื่อ */
const Tool = ({ icon, label }: { icon: ReactNode; label: string }) => (
  <>
    {icon}
    <span>{label}</span>
  </>
);

/** ทุกงานที่ยังไม่จบในแผนที่เดียว: แตะหมุดเพื่อดูที่อยู่และนำทาง · เหมือน iOS Views/JobsMap.swift */
function JobsMap({ jobs, shop, onClose }: { jobs: Job[]; shop: { lat: number; lng: number } | null; onClose: () => void }) {
  const [picked, setPicked] = useState<string | null>(null);
  const spots = jobs.filter((j) => j.delivery_lat != null && j.delivery_lng != null);
  const points = useMemo<MapPoint[]>(
    () => [
      ...(shop ? [{ id: "shop", name: t("ร้าน"), color: "#7c2d12", ...shop }] : []),
      ...spots.map((j) => ({
        id: j.id,
        name: `#${j.code}`,
        color: j.status === "delivering" ? "#c2410c" : "#1c1917",
        lat: j.delivery_lat!,
        lng: j.delivery_lng!,
      })),
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [spots.map((j) => j.id + j.status).join(), shop?.lat, shop?.lng]
  );
  const cur = spots.find((j) => j.id === picked);
  const rest = spots.filter((j) => j !== cur);
  return (
    <Sheet wide title={t("งานทั้งหมด {n} ที่", { n: spots.length })} sub={t("ส้ม = กำลังส่ง · ดำ = รอออกไปส่ง")} onClose={onClose}>
      <PointsMap points={points} picked={cur ? cur.id : null} onPick={setPicked} height="min(52vh, 460px)" label={t("แผนที่งานส่งทั้งหมด")} fit />
      {cur && (
        <div className="sa-jobspot">
          <span className="txt">
            <strong>{cur.delivery_note || t("ส่งตามหมุดบนแผนที่")}</strong>
            <span>
              #{cur.code} {cur.customer_name}
              {cur.distance_m != null && ` · ${t("{0} กม.", { 0: (cur.distance_m / 1000).toFixed(1) })}`}
            </span>
          </span>
          <a className="sa-go dark" href={directions(cur.delivery_lat!, cur.delivery_lng!)} target="_blank" rel="noopener noreferrer">
            {t("นำทาง")}
          </a>
        </div>
      )}
      {rest.length > 0 && (
        <div className="sa-group">
          {rest.map((j) => (
            <SheetRow
              key={j.id}
              icon="pin"
              label={j.delivery_note || t("ส่งตามหมุดบนแผนที่")}
              sub={[`#${j.code} ${j.customer_name}`, j.distance_m != null ? t("{0} กม.", { 0: (j.distance_m / 1000).toFixed(1) }) : ""]
                .filter(Boolean)
                .join(" · ")}
              onClick={() => setPicked(j.id)}
            />
          ))}
        </div>
      )}
    </Sheet>
  );
}

/** พนักงานส่ง: เห็นเฉพาะออเดอร์ที่ร้านมอบให้ · งานที่กำลังส่งอยู่บนสุด (เซิร์ฟเวอร์เรียงให้) */
export default function DeliveriesPage({ duty, onJobs }: { duty: Duty; onJobs: (jobs: Job[]) => void }) {
  const [jobs, setJobs] = useState<Job[] | null>(() => last<Jobs>(JOBS_PATH, 30_000)?.jobs ?? null);
  const [error, setError] = useState<string | null>(null);
  const [mapFor, setMapFor] = useState<string | null>(null);
  const [shopAt, setShopAt] = useState<{ lat: number; lng: number } | null>(null);
  const [allMap, setAllMap] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [sheet, setSheet] = useState<{ job: Job; again: boolean } | null>(null);

  const setDuty = duty.set;
  const load = useCallback(async () => {
    try {
      const asked = dutyStamp.n;
      const r = await fetchRecent<Jobs>(JOBS_PATH);
      setJobs(r.jobs);
      setShopAt(r.shop?.lat != null && r.shop.lng != null ? { lat: r.shop.lat, lng: r.shop.lng } : null);
      onJobs(r.jobs);
      if (asked === dutyStamp.n) setDuty(r.on_duty);
      setError(null);
    } catch (e: any) {
      setError(e.message);
    }
  }, [setDuty, onJobs]);
  useEffect(() => {
    load();
  }, [load]);
  useShopPolling(load, 10000);
  useEffect(() => {
    window.addEventListener(BOARD_EVENT, load);
    return () => window.removeEventListener(BOARD_EVENT, load);
  }, [load]);

  async function step(j: Job, s: "out" | "here") {
    setBusy(j.id);
    try {
      const r = await api(`/shop/deliveries/${j.id}/${s}`, { method: "POST", json: s === "out" ? stepBody(j.status) : {} });
      hold(j, r, `/shop/deliveries/${j.id}/undo`);
      await load();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(null);
    }
  }

  const active = (jobs ?? []).filter((j) => j.status === "preparing" || j.status === "delivering");
  const done = (jobs ?? []).filter((j) => j.status !== "preparing" && j.status !== "delivering");

  // กำลังมีงาน: การ์ดนี้ลงไปท้ายหน้า ปุ่มของงานต้องเห็นก่อน
  const push = <PushCard purpose={t("แจ้งเมื่อร้านมอบงานส่งใหม่ และเมื่อลูกค้าทักแชท")} compact />;

  return (
    <div className="stack shop-jobs" style={{ gap: 10, maxWidth: 640 }}>
      <h1 style={{ fontSize: 26 }}>{t("งานส่งของฉัน")}</h1>
      <DutySwitch role="delivery" duty={duty} />
      <ErrorBox message={error} />
      {active.length === 0 && push}
      {!jobs && <Loading />}
      {jobs && active.length === 0 && <div className="empty">{duty.on ? t("ยังไม่มีงานส่ง ร้านมอบงานให้เมื่อไหร่จะขึ้นที่นี่") : t("เปิดรับงานก่อน ร้านจึงจะมอบงานให้ได้")}</div>}
      {active.filter((j) => j.delivery_lat != null).length > 1 && (
        <button type="button" className="btn" onClick={() => setAllMap(true)} aria-haspopup="dialog">
          <Tool icon={<MapIcon />} label={t("ดูทุกงานในแผนที่เดียว")} />
        </button>
      )}
      {active.map((j) => {
        const point = j.delivery_lat != null && j.delivery_lng != null ? { lat: j.delivery_lat, lng: j.delivery_lng } : null;
        const going = j.status === "delivering";
        const said = j.chat_last && !j.chat_last.mine ? j.chat_last : null;
        const chat = `/shop/chat?chat=${j.id}`;
        return (
          <article key={j.id} className={`shop-job${going ? " going" : ""}`} aria-label={t("ออเดอร์ #{0}", { 0: j.code })}>
            <div className="row between">
              <strong style={{ fontSize: 16 }}>
                #{j.code} {j.customer_name}
              </strong>
              <span className={`shop-st ${going ? "blue" : "ok"}`}>{going ? t("กำลังส่ง") : t("รอออกไปส่ง")}</span>
            </div>
            <div className="shop-job-place">
              <PinIcon />
              <strong>{j.delivery_note || t("ส่งตามหมุดบนแผนที่")}</strong>
              {j.distance_m != null && <span>{t("{0} กม.", { 0: (j.distance_m / 1000).toFixed(1) })}</span>}
            </div>
            <span className="items">{j.items.map((i) => `${i.name}${i.options_text ? ` ${i.options_text}` : ""} x${i.qty}`).join(", ")}</span>
            {j.paid ? (
              <span className="shop-job-paid">{t("ลูกค้าจ่ายแล้ว ไม่ต้องเก็บเงิน")}</span>
            ) : (
              <span className="sa-note bad" role="note">
                <Glyph name="warn" />
                <strong>{t("ยังไม่จ่าย {0}", { 0: baht(j.total) })}</strong>
              </span>
            )}
            {said && (
              <Link href={chat} className={`shop-job-said${j.chat_unread ? " new" : ""}`}>
                <ChatIcon />
                <span>
                  {t("ลูกค้า:")} {t(said.body)}
                </span>
                <time>{timeTH(said.at)}</time>
              </Link>
            )}
            {point && mapFor === j.id && <MapView point={point} height={200} label={t("แผนที่จุดส่ง")} />}
            <div className="shop-job-tools">
              {point && (
                <a className="btn" href={directions(point.lat, point.lng)} target="_blank" rel="noopener noreferrer">
                  <Tool icon={<NavIcon />} label={t("นำทาง")} />
                </a>
              )}
              {point && (
                <button className="btn" onClick={() => setMapFor(mapFor === j.id ? null : j.id)} aria-expanded={mapFor === j.id}>
                  <Tool icon={<MapIcon />} label={mapFor === j.id ? t("ซ่อน") : t("แผนที่")} />
                </button>
              )}
              <Link className="btn" href={chat}>
                <Tool icon={<ChatIcon />} label={t("แชท")} />
                {j.chat_unread > 0 && (
                  <span className="sa-badge">
                    {j.chat_unread > 9 ? "9+" : j.chat_unread}
                    <span className="sr-only">{t("ยังไม่อ่าน {0}", { 0: j.chat_unread })}</span>
                  </span>
                )}
              </Link>
              {j.phone && (
                <a className="btn" href={`tel:${j.phone}`} aria-label={t("โทรหาลูกค้า")}>
                  <Tool icon={<Glyph name="phone" />} label={t("โทร")} />
                </a>
              )}
            </div>
            {going &&
              (j.arrived_at ? (
                <span className="small" role="status">
                  {t("เรียกลูกค้าแล้ว {0} น.", { 0: timeTH(j.arrived_at) })}
                </span>
              ) : (
                <button className="btn" disabled={busy === j.id} onClick={() => step(j, "here")}>
                  {t("ถึงแล้ว เรียกลูกค้ามารับ")}
                </button>
              ))}
            {going ? (
              <button className="btn primary" onClick={() => setSheet({ job: j, again: false })} aria-haspopup="dialog">
                <Glyph name="camera" />
                {t("ส่งถึงแล้ว")}
              </button>
            ) : (
              <button className="btn primary ink" disabled={busy === j.id} onClick={() => step(j, "out")}>
                {t("ออกไปส่ง")}
              </button>
            )}
          </article>
        );
      })}
      {done.length > 0 && (
        <section className="stack" style={{ gap: 6 }}>
          <h2>{t("ส่งแล้ว (6 ชม. ล่าสุด)")}</h2>
          {done.map((j) => (
            <div key={j.id} className="shop-job-done">
              {j.photo && (
                <PhotoButton
                  className="ph"
                  src={jobPhoto(j.id, j.photo)}
                  alt={t("รูปตอนส่งถึง")}
                  title={`#${j.code} ${t("รูปตอนส่งถึง")}`}
                  label={t("ดูรูปตอนส่งถึง #{0}", { 0: j.code })}
                >
                  <img src={jobPhoto(j.id, j.photo)} alt="" />
                </PhotoButton>
              )}
              <span className="txt">
                #{j.code} {j.customer_name}
                <span className="small muted">{STATUS_TH[j.status]}</span>
              </span>
              <button className="btn" onClick={() => setSheet({ job: j, again: true })} aria-haspopup="dialog">
                <Glyph name="camera" />
                {j.photo ? t("ส่งรูปใหม่") : t("ส่งรูป")}
              </button>
              <Link className="btn shop-sq" href={`/shop/chat?chat=${j.id}`} aria-label={t("แชทกับลูกค้า #{0}", { 0: j.code })}>
                <ChatIcon />
              </Link>
            </div>
          ))}
        </section>
      )}
      <p className="small muted" style={{ margin: 0 }}>
        {t("เห็นเฉพาะออเดอร์ที่ร้านมอบให้คุณ")}
      </p>
      {allMap && <JobsMap jobs={active} shop={shopAt} onClose={() => setAllMap(false)} />}
      {sheet && (
        <DeliverSheet
          job={sheet.job}
          again={sheet.again}
          onClose={() => setSheet(null)}
          onDone={async () => {
            setSheet(null);
            await load();
          }}
        />
      )}
    </div>
  );
}
