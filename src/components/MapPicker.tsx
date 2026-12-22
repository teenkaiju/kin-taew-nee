/**
 * แผนที่ MapLibre + OpenStreetMap (ข้อมูลแผนที่จาก OpenFreeMap — ฟรี ไม่ต้องมี key)
 * - MapPicker: เลื่อนแผนที่ให้หมุดกลางจอตรงจุดที่ต้องการ (ปักจุดส่ง / ตำแหน่งร้าน)
 * - MapView: แสดงตำแหน่งร้าน/ที่อยู่ เลื่อนและซูมได้ หมุดติดอยู่กับจุดเดิม (ปุ่มนำทางยังเปิด Google Maps ตามเดิม)
 * แผนที่ที่ไว้ดู (MapView, วงค่าส่ง) อยู่กลางหน้าที่เลื่อนได้ → นิ้วเดียวเลื่อนหน้า สองนิ้วเลื่อน/ซูมแผนที่ (มีปุ่ม + − ด้วย)
 * แผนที่ปักหมุดใช้นิ้วเดียวเลื่อนได้เลย เพราะการเลื่อนคือการปักหมุด · ค้นหาชื่อสถานที่แล้วแผนที่ไปที่นั่นได้
 * ปุ่มตำแหน่งของฉันอยู่บนแผนที่ทุกอัน: ปักหมุด = ย้ายหมุดไปที่นั่น · ไว้ดู = เลื่อนไปดูว่าเราอยู่ตรงไหน (หมุดร้านไม่ขยับ ตำแหน่งไม่ออกจากเครื่อง)
 * โหลดไลบรารีแผนที่เมื่อต้องใช้เท่านั้น ไม่ทำให้หน้าแรกช้า
 */
import { useEffect, useRef, useState } from "react";
import type { LatLng } from "@shared/geo.ts";
import { api } from "@/lib/api.ts";
import { getLocation } from "@/lib/location.ts";
import { t } from "@/lib/i18n.ts";

const STYLE_URL = "https://tiles.openfreemap.org/styles/liberty";
/** มจพ. (ใช้เป็นจุดเริ่มเมื่อยังไม่มีพิกัด) */
export const KMUTNB: LatLng = { lat: 13.8196, lng: 100.5145 };

let libPromise: Promise<typeof import("maplibre-gl")> | null = null;
function loadLib() {
  libPromise ??= Promise.all([
    import("maplibre-gl"),
    // ไฟล์ worker ของ MapLibre ต้องชี้ URL เอง (หลัง bundle ไฟล์ไม่ได้อยู่ข้างกันแล้ว)
    import("maplibre-gl/dist/maplibre-gl-worker.mjs?url"),
    import("maplibre-gl/dist/maplibre-gl.css"),
  ]).then(([m, worker]) => {
    const lib = ((m as any).default ?? m) as typeof import("maplibre-gl");
    lib.setWorkerUrl(new URL((worker as { default: string }).default, location.href).href);
    return lib;
  });
  return libPromise;
}

/** หมุดที่ติดกับพิกัด (เลื่อน/ซูมแผนที่แล้วยังอยู่จุดเดิม) */
function pinElement(color: string) {
  const el = document.createElement("div");
  el.className = "map-marker";
  el.innerHTML = `<svg width="30" height="40" viewBox="0 0 24 32" aria-hidden="true"><path d="M12 31s10-11.3 10-19A10 10 0 0 0 2 12c0 7.7 10 19 10 19z" fill="${color}" stroke="#fff" stroke-width="1.5"/><circle cx="12" cy="12" r="3.6" fill="#fff"/></svg>`;
  return el;
}

/** จุดฟ้า = เราอยู่ตรงนี้ */
function meElement() {
  const el = document.createElement("div");
  el.className = "map-me";
  el.setAttribute("role", "img");
  el.setAttribute("aria-label", t("ตำแหน่งของฉัน"));
  return el;
}

/** pin = แผนที่ไว้ดู: หมุดติดพิกัด ปุ่มซูม และนิ้วเดียวเลื่อนหน้าได้ตามปกติ · ไม่ใส่ = แผนที่ปักหมุด */
function useMap(container: React.RefObject<HTMLDivElement | null>, center: LatLng, zoom: number, pin?: string) {
  const [map, setMap] = useState<import("maplibre-gl").Map | null>(null);
  const marker = useRef<import("maplibre-gl").Marker | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let m: import("maplibre-gl").Map | null = null;
    let cancelled = false;
    loadLib()
      .then((lib) => {
        if (cancelled || !container.current) return;
        m = new lib.Map({
          container: container.current,
          style: STYLE_URL,
          center: [center.lng, center.lat],
          zoom,
          attributionControl: { compact: true },
          cooperativeGestures: Boolean(pin),
          locale: {
            "CooperativeGesturesHandler.MobileHelpText": t("ใช้ 2 นิ้วเลื่อนแผนที่"),
            "CooperativeGesturesHandler.WindowsHelpText": t("กด Ctrl ค้างแล้วเลื่อนเพื่อซูมแผนที่"),
            "CooperativeGesturesHandler.MacHelpText": t("กด ⌘ ค้างแล้วเลื่อนเพื่อซูมแผนที่"),
          },
        });
        if (pin) {
          // ไว้ดูตำแหน่ง ไม่ต้องหมุน/เอียง (สองนิ้วเลื่อนแล้วแผนที่ไม่บิด)
          m.dragRotate.disable();
          m.touchZoomRotate.disableRotation();
          m.touchPitch.disable();
          marker.current = new lib.Marker({ element: pinElement(pin), anchor: "bottom" }).setLngLat([center.lng, center.lat]).addTo(m);
        }
        m.on("error", () => {});
        // เครดิตข้อมูลแผนที่ (ต้องแสดง) ขึ้นเต็มก่อน แล้วย่อเหลือปุ่ม ⓘ จะได้ไม่บังแผนที่เล็ก
        setTimeout(() => container.current?.querySelector(".maplibregl-ctrl-attrib")?.classList.remove("maplibregl-compact-show"), 5000);
        setMap(m);
      })
      .catch(() => setFailed(true));
    return () => {
      cancelled = true;
      m?.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // จุดเปลี่ยน (เช่น ร้านย้ายหมุด) → หมุดและแผนที่ตามไป
  useEffect(() => {
    if (!map || !marker.current) return;
    marker.current.setLngLat([center.lng, center.lat]);
    map.setCenter([center.lng, center.lat]);
  }, [map, center.lat, center.lng]);
  return { map, failed };
}

type GlMap = import("maplibre-gl").Map;

/** ขอตำแหน่งเมื่อกดเท่านั้น */
function useLocate(found: (p: LatLng) => void) {
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function locate() {
    setLocating(true);
    setError(null);
    try {
      found(await getLocation());
    } catch (e: any) {
      setError(t(e.message));
    } finally {
      setLocating(false);
    }
  }
  return { locating, error, locate };
}

/** แผนที่ไว้ดู: เลื่อนไปที่ตัวเราและวางจุดฟ้า · หมุดเดิมอยู่ที่เดิม */
function useShowMe(map: GlMap | null) {
  const dot = useRef<import("maplibre-gl").Marker | null>(null);
  return useLocate((p) => {
    void loadLib().then((lib) => {
      if (!map) return;
      dot.current ??= new lib.Marker({ element: meElement() }).setLngLat([p.lng, p.lat]).addTo(map);
      dot.current.setLngLat([p.lng, p.lat]);
      map.flyTo({ center: [p.lng, p.lat], zoom: Math.max(map.getZoom(), 16) });
    });
  });
}

/** ปุ่มบนแผนที่: ตำแหน่งของฉัน · ซูม */
function MapTools({ map, locating, onLocate }: { map: GlMap; locating: boolean; onLocate: () => void }) {
  return (
    <div className="map-tools">
      <button type="button" className="map-tool" onClick={onLocate} disabled={locating} aria-busy={locating} aria-label={t("ไปตำแหน่งของฉัน")}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          <circle cx="12" cy="12" r="6.5" />
          <circle cx="12" cy="12" r="2" fill="currentColor" stroke="none" />
          <path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3" />
        </svg>
      </button>
      <div className="map-zoom">
        <button type="button" className="map-tool" onClick={() => map.zoomIn()} aria-label={t("ซูมเข้า")}>
          <svg width="18" height="18" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
            <path d="M12 5v14M5 12h14" />
          </svg>
        </button>
        <button type="button" className="map-tool" onClick={() => map.zoomOut()} aria-label={t("ซูมออก")}>
          <svg width="18" height="18" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
            <path d="M5 12h14" />
          </svg>
        </button>
      </div>
    </div>
  );
}

function LocateError({ text }: { text: string | null }) {
  if (!text) return null;
  return (
    <div className="small" style={{ color: "var(--bad)" }}>
      {text}
    </div>
  );
}

type Place = LatLng & { name: string; detail: string };

/** ค้นหาสถานที่ด้วยชื่อ → แผนที่ไปที่นั่น แล้วเลื่อนหมุดต่อเองได้ (ค้นผ่านเซิร์ฟเวอร์เรา ส่งไปแค่คำที่พิมพ์) */
function PlaceSearch({ onPick }: { onPick: (p: LatLng) => void }) {
  const [q, setQ] = useState("");
  const [state, setState] = useState<{ list: Place[] | null; busy: boolean; error: string | null }>({ list: null, busy: false, error: null });
  const picked = useRef("");
  const text = q.trim();

  useEffect(() => {
    if (text.length < 2 || text === picked.current) return setState({ list: null, busy: false, error: null });
    const stop = new AbortController();
    // รอให้หยุดพิมพ์ก่อนค่อยถาม
    const timer = setTimeout(() => {
      setState((s) => ({ ...s, busy: true, error: null }));
      api<{ places: Place[] }>("/places", { method: "POST", json: { q: text }, signal: stop.signal })
        .then((r) => setState({ list: r.places, busy: false, error: null }))
        .catch((e: Error) => !stop.signal.aborted && setState({ list: null, busy: false, error: t(e.message) }));
    }, 450);
    return () => {
      clearTimeout(timer);
      stop.abort();
    };
  }, [text]);

  function pick(p: Place) {
    picked.current = p.name;
    setQ(p.name);
    setState({ list: null, busy: false, error: null });
    (document.activeElement as HTMLElement | null)?.blur();
    onPick({ lat: p.lat, lng: p.lng });
  }

  return (
    <div className="map-search">
      <input
        className="input"
        type="search"
        enterKeyHint="search"
        autoComplete="off"
        maxLength={80}
        placeholder={t("ค้นหาสถานที่ เช่น หอพัก ตึก ซอย")}
        aria-label={t("ค้นหาสถานที่")}
        value={q}
        onChange={(e) => setQ(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== "Enter") return;
          // อยู่ในฟอร์มที่อยู่: กด Enter = เลือกที่แรก ไม่ใช่บันทึกฟอร์ม
          e.preventDefault();
          if (state.list?.[0]) pick(state.list[0]);
        }}
      />
      {state.busy && !state.list && <div className="map-search-note small muted">{t("กำลังค้นหา…")}</div>}
      {state.error && <div className="map-search-note small muted">{state.error}</div>}
      {state.list && (
        <div className="map-results" role="group" aria-label={t("ผลการค้นหา")}>
          {state.list.map((p) => (
            <button key={`${p.lat},${p.lng},${p.name}`} type="button" onClick={() => pick(p)}>
              <span>{p.name}</span>
              {p.detail && <span className="small muted">{p.detail}</span>}
            </button>
          ))}
          {!state.list.length && <div className="map-search-note small muted">{t("ไม่เจอชื่อนี้ ลองคำอื่น หรือเลื่อนแผนที่ปักหมุดเอง")}</div>}
        </div>
      )}
    </div>
  );
}

export function MapPicker({ value, onChange, height = 260 }: { value: LatLng | null; onChange: (p: LatLng) => void; height?: number }) {
  const box = useRef<HTMLDivElement>(null);
  const { map, failed } = useMap(box, value ?? KMUTNB, value ? 17 : 15);

  useEffect(() => {
    if (!map) return;
    const done = () => {
      const c = map.getCenter();
      onChange({ lat: Math.round(c.lat * 1e6) / 1e6, lng: Math.round(c.lng * 1e6) / 1e6 });
    };
    map.on("moveend", done);
    return () => void map.off("moveend", done);
  }, [map, onChange]);

  function go(p: LatLng) {
    map?.flyTo({ center: [p.lng, p.lat], zoom: 17 });
    onChange(p);
  }
  const me = useLocate(go);

  return (
    <div className="stack" style={{ gap: 6 }}>
      <PlaceSearch onPick={go} />
      <div className="map-box" style={{ height }}>
        <div ref={box} className="map-canvas" aria-label={t("แผนที่ เลื่อนให้หมุดตรงจุดที่ต้องการ")} />
        <svg className="map-pin" width="34" height="44" viewBox="0 0 24 32" aria-hidden="true">
          <path d="M12 31s10-11.3 10-19A10 10 0 0 0 2 12c0 7.7 10 19 10 19z" fill="var(--brand)" stroke="#fff" strokeWidth="1.5" />
          <circle cx="12" cy="12" r="3.6" fill="#fff" />
        </svg>
        {failed && <div className="map-fallback small muted">{t("โหลดแผนที่ไม่ได้ ใช้ปุ่มตำแหน่งปัจจุบันแทน")}</div>}
        {map && <MapTools map={map} locating={me.locating} onLocate={me.locate} />}
      </div>
      <div className="row between wrap">
        <span className="small muted">{t("เลื่อนแผนที่ให้หมุดตรงจุด")}</span>
        <button type="button" className="btn sm" onClick={me.locate} disabled={me.locating}>
          {me.locating ? t("กำลังหาตำแหน่ง…") : t("ใช้ตำแหน่งปัจจุบัน")}
        </button>
      </div>
      <LocateError text={me.error} />
    </div>
  );
}

export function MapView({ point, height = 160, label }: { point: LatLng; height?: number; label?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const { map, failed } = useMap(box, point, 16, "var(--brand)");
  const me = useShowMe(map);
  return (
    <div className="map-box" style={{ height }}>
      <div ref={box} className="map-canvas" aria-label={label ?? t("แผนที่ตำแหน่งร้าน")} role="group" />
      {!map && !failed && (
        <svg className="map-pin" width="30" height="40" viewBox="0 0 24 32" aria-hidden="true">
          <path d="M12 31s10-11.3 10-19A10 10 0 0 0 2 12c0 7.7 10 19 10 19z" fill="var(--brand)" stroke="#fff" strokeWidth="1.5" />
          <circle cx="12" cy="12" r="3.6" fill="#fff" />
        </svg>
      )}
      {failed && <div className="map-fallback small muted">{t("โหลดแผนที่ไม่ได้")}</div>}
      {map && <MapTools map={map} locating={me.locating} onLocate={me.locate} />}
      {me.error && (
        <div className="map-note small" role="status">
          {me.error}
        </div>
      )}
    </div>
  );
}

/** สีวงค่าส่ง (ใกล้ = เข้ม) */
export const RING_COLORS = ["#c2410c", "#ea580c", "#f59e0b", "#84cc16", "#0ea5e9", "#6366f1"];

/** วงกลมบนผิวโลก (รัศมีเป็นเมตร) เป็นรูปหลายเหลี่ยม 64 จุด */
function circle(center: LatLng, meters: number): [number, number][] {
  const pts: [number, number][] = [];
  const dLat = meters / 111_320;
  const dLng = meters / (111_320 * Math.cos((center.lat * Math.PI) / 180));
  for (let i = 0; i <= 64; i++) {
    const a = (i / 64) * 2 * Math.PI;
    pts.push([center.lng + dLng * Math.cos(a), center.lat + dLat * Math.sin(a)]);
  }
  return pts;
}

/**
 * แผนที่วงรัศมีค่าส่งรอบร้าน — ระบบคิดระยะถนน ≈ เส้นตรง × roadFactor จึงวาดวงที่ km ÷ roadFactor
 * tiers ต้องเรียงจากใกล้ไปไกล
 */
export function DeliveryRadiusMap({
  center,
  tiers,
  roadFactor = 1.3,
  height = 280,
}: {
  center: LatLng;
  tiers: { up_to_km: number; label: string }[];
  roadFactor?: number;
  height?: number;
}) {
  const box = useRef<HTMLDivElement>(null);
  const { map, failed } = useMap(box, center, 14, "var(--ink)");
  const me = useShowMe(map);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!map) return;
    const on = () => setReady(true);
    if (map.isStyleLoaded()) on();
    else map.once("load", on);
  }, [map]);

  useEffect(() => {
    if (!map || !ready) return;
    // วาดจากวงนอกเข้าวงใน วงในจะทับอยู่บนสุด
    const features = [...tiers]
      .map((x, i) => ({ ...x, i }))
      .reverse()
      .map((x) => ({
        type: "Feature" as const,
        properties: { color: RING_COLORS[x.i % RING_COLORS.length] },
        geometry: { type: "Polygon" as const, coordinates: [circle(center, (x.up_to_km * 1000) / roadFactor)] },
      }));
    const data = { type: "FeatureCollection" as const, features };
    const src = map.getSource("rings") as import("maplibre-gl").GeoJSONSource | undefined;
    if (src) src.setData(data);
    else {
      map.addSource("rings", { type: "geojson", data });
      map.addLayer({ id: "rings-fill", type: "fill", source: "rings", paint: { "fill-color": ["get", "color"], "fill-opacity": 0.1 } });
      map.addLayer({ id: "rings-line", type: "line", source: "rings", paint: { "line-color": ["get", "color"], "line-width": 2 } });
    }
    const far = Math.max(0.3, ...tiers.map((x) => x.up_to_km));
    const ring = circle(center, (far * 1000) / roadFactor);
    const lngs = ring.map((p) => p[0]);
    const lats = ring.map((p) => p[1]);
    map.fitBounds(
      [
        [Math.min(...lngs), Math.min(...lats)],
        [Math.max(...lngs), Math.max(...lats)],
      ],
      { padding: 24, duration: 0 }
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, ready, JSON.stringify(tiers), center.lat, center.lng, roadFactor]);

  return (
    <div className="stack" style={{ gap: 6 }}>
      <div className="map-box" style={{ height }}>
        <div ref={box} className="map-canvas" role="group" aria-label={t("แผนที่พื้นที่ส่งรอบร้าน")} />
        {map && <MapTools map={map} locating={me.locating} onLocate={me.locate} />}
        {failed && <div className="map-fallback small muted">{t("โหลดแผนที่ไม่ได้")}</div>}
      </div>
      <div className="chips" style={{ flexWrap: "wrap", gap: 6 }}>
        {tiers.map((x, i) => (
          <span key={i} className="tag" style={{ borderColor: RING_COLORS[i % RING_COLORS.length], color: RING_COLORS[i % RING_COLORS.length] }}>
            ● {x.label}
          </span>
        ))}
      </div>
    </div>
  );
}
