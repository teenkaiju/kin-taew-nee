/**
 * แผนที่ MapLibre + OpenStreetMap (ข้อมูลแผนที่จาก OpenFreeMap — ฟรี ไม่ต้องมี key)
 * - MapPicker: เลื่อนแผนที่ให้หมุดกลางจอตรงจุดที่ต้องการ (ปักจุดส่ง / ตำแหน่งร้าน)
 * - MapView: แสดงตำแหน่งร้าน/ที่อยู่ เลื่อนและซูมได้ หมุดติดอยู่กับจุดเดิม (ปุ่มนำทางยังเปิด Google Maps ตามเดิม)
 * แผนที่ที่ไว้ดู (MapView, วงค่าส่ง) อยู่กลางหน้าที่เลื่อนได้ → นิ้วเดียวเลื่อนหน้า สองนิ้วเลื่อน/ซูมแผนที่ (มีปุ่ม + − ด้วย)
 * แผนที่ปักหมุดใช้นิ้วเดียวเลื่อนได้เลย เพราะการเลื่อนคือการปักหมุด · ค้นหาชื่อสถานที่แล้วแผนที่ไปที่นั่นได้
 * ปุ่มตำแหน่งของฉันอยู่บนแผนที่ทุกอัน: ปักหมุด = ย้ายหมุดไปที่นั่น · ไว้ดู = เลื่อนไปดูว่าเราอยู่ตรงไหน (หมุดร้านไม่ขยับ ตำแหน่งไม่ออกจากเครื่อง)
 * โหลดไลบรารีแผนที่เมื่อต้องใช้เท่านั้น ไม่ทำให้หน้าแรกช้า
 */
import thaiFont from "../assets/fonts/noto-sans-thai.woff2?url";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { LatLng } from "@shared/geo.ts";
import { api } from "@/lib/api.ts";
import { getLocation } from "@/lib/location.ts";
import { t } from "@/lib/i18n.ts";

/** หน้าตาแผนที่ เปลี่ยนที่ไฟล์นี้ที่เดียว (สร้างจาก scripts/map-style.mjs · iOS และ Android ใช้ไฟล์เดียวกัน) */
const STYLE_URL = "/map-style.json";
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

/** หมุดปิ่นโต 44 × 56 ปลายหมุดอยู่ที่ (22, 55) */
const PINTO = `<path d="M22 54.5C22 54.5 42 36.6 42 21.5A20 20 0 0 0 2 21.5C2 36.6 22 54.5 22 54.5Z" fill="var(--pin, #c2410c)" stroke="#fff" stroke-width="2.5" stroke-linejoin="round"/><g transform="translate(9.4 7.6) scale(.0985) translate(-128 -112)" fill="none" stroke="#fff" stroke-width="22"><path d="M220 200V166a36 36 0 0 1 72 0V200"/><path d="M149 399V215q0-17 17-17H346q17 0 17 17V399" stroke-linecap="round"/><g fill="#fff" stroke="none"><rect x="172" y="226" width="168" height="54" rx="12"/><rect x="172" y="291" width="168" height="54" rx="12"/><rect x="172" y="356" width="168" height="54" rx="12"/></g></g>`;

/** หมุดบ้านสีดำ = จุดส่ง (ทรงเดียวกับหมุดปิ่นโต) */
const HOME = `<path d="M22 54.5C22 54.5 42 36.6 42 21.5A20 20 0 0 0 2 21.5C2 36.6 22 54.5 22 54.5Z" fill="#111" stroke="#fff" stroke-width="2.5" stroke-linejoin="round"/><path d="M22 11.5 11.5 20.5h3V31h5v-6.5h5V31h5V20.5h3z" fill="#fff"/>`;

/** หมุดที่ติดกับพิกัด (เลื่อน/ซูมแผนที่แล้วยังอยู่จุดเดิม) */
function pinElement(color: string, art = PINTO) {
  const el = document.createElement("div");
  el.className = "map-marker";
  el.style.setProperty("--pin", color);
  el.innerHTML = `<svg width="44" height="56" viewBox="0 0 44 56" aria-hidden="true">${art}</svg>`;
  return el;
}

/** หมุดกลางแผนที่ (ปักหมุด / ระหว่างรอแผนที่) */
const CenterPin = () => <svg className="map-pin" width="44" height="56" viewBox="0 0 44 56" aria-hidden="true" dangerouslySetInnerHTML={{ __html: PINTO }} />;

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
          style: new URL(STYLE_URL, location.href).href,
          transformRequest: (url) => ({ url: url.endsWith("/NotoSansThai.ttf") ? new URL(thaiFont, location.href).href : url }),
          center: [center.lng, center.lat],
          zoom,
          // เครดิตข้อมูลแผนที่แสดงเองที่มุมล่างซ้าย (MapCredit) เห็นตลอดไม่ต้องกด
          attributionControl: false,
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
          marker.current = new lib.Marker({ element: pinElement(pin), anchor: "bottom", offset: [0, 1] }).setLngLat([center.lng, center.lat]).addTo(m);
        }
        m.on("error", () => {});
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
  const [ok, setOk] = useState(false);
  async function locate() {
    setLocating(true);
    setError(null);
    try {
      found(await getLocation());
      setOk(true);
    } catch (e: any) {
      setError(t(e.message));
    } finally {
      setLocating(false);
    }
  }
  return { locating, error, locate, found: ok };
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

/** ปุ่มบนแผนที่: ซูม (มุมบนขวา) · ตำแหน่งของฉัน (มุมล่างขวา) · เครดิตข้อมูลแผนที่ (ต้องแสดงเสมอ) */
function MapTools({ map, on, locating, onLocate, zoom = true }: { map: GlMap | null; on: boolean; locating: boolean; onLocate: () => void; zoom?: boolean }) {
  return (
    <>
      <span className="map-credit">© OpenMapTiles © OpenStreetMap</span>
      <button
        type="button"
        className="map-tool map-loc"
        data-on={on || undefined}
        onClick={onLocate}
        disabled={locating}
        aria-busy={locating}
        aria-label={t("ไปตำแหน่งของฉัน")}
      >
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          <circle cx="12" cy="12" r="7" />
          <circle cx="12" cy="12" r="2.6" fill="currentColor" stroke="none" />
          <path d="M12 1.5V5M12 19v3.5M1.5 12H5M19 12h3.5" />
        </svg>
      </button>
      {map && zoom && (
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
      )}
    </>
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
function PlaceSearch({ onPick, onUse }: { onPick: (p: Place) => void; onUse?: (name: string) => void }) {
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
    onPick(p);
  }

  const list = state.list ?? (state.error && onUse ? [] : null);
  return (
    <div className="map-search">
      <svg
        className="map-search-icon"
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        aria-hidden="true"
      >
        <circle cx="11" cy="11" r="7" />
        <path d="M16.5 16.5L21 21" />
      </svg>
      <input
        type="text"
        enterKeyHint="search"
        autoComplete="off"
        maxLength={80}
        placeholder={t("ค้นหาชื่อสถานที่")}
        aria-label={t("ค้นหาชื่อสถานที่")}
        value={q}
        onChange={(e) => setQ(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== "Enter") return;
          // อยู่ในฟอร์มที่อยู่: กด Enter = เลือกที่แรก ไม่ใช่บันทึกฟอร์ม
          e.preventDefault();
          if (state.list?.[0]) pick(state.list[0]);
        }}
      />
      {q && (
        <button type="button" className="map-search-x" onClick={() => setQ("")} aria-label={t("ล้างคำค้นหา")}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
            <path d="M5 5l14 14M19 5L5 19" />
          </svg>
        </button>
      )}
      {((state.busy && !state.list) || (state.error && !onUse)) && (
        <div className="map-results">
          <div className="map-search-note small muted">{state.error ?? t("กำลังค้นหา…")}</div>
        </div>
      )}
      {/* ค้นหาล่มก็ยังใช้ชื่อที่พิมพ์ได้ */}
      {list && (
        <div className="map-results" role="group" aria-label={t("ผลการค้นหา")}>
          {list.map((p) => (
            <button key={`${p.lat},${p.lng},${p.name}`} type="button" onClick={() => pick(p)}>
              <span>{p.name}</span>
              {p.detail && <span className="small muted">{p.detail}</span>}
            </button>
          ))}
          {!list.length && !onUse && <div className="map-search-note small muted">{t("ไม่เจอชื่อนี้ ลองคำอื่น หรือเลื่อนแผนที่ปักหมุดเอง")}</div>}
          {onUse && (
            <button
              type="button"
              className="map-use"
              onClick={() => {
                picked.current = text;
                setState({ list: null, busy: false, error: null });
                (document.activeElement as HTMLElement | null)?.blur();
                onUse(text);
              }}
            >
              <span>{t("ใช้ชื่อ “{0}”", { 0: text })}</span>
              <span className="small muted">{state.error ?? (list.length ? t("ไม่ใช่ที่เหล่านี้ เลื่อนแผนที่ปักหมุดเอง") : t("ไม่มีในรายชื่อ เลื่อนแผนที่ปักหมุดเอง"))}</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/** onName = ชื่อที่ลูกค้าเลือกจากผลค้นหา (มีพิกัด) หรือชื่อที่พิมพ์แล้วไม่เจอ (ไม่มีพิกัด) */
export function MapPicker({
  value,
  onChange,
  onName,
  onMoving,
  height = 320,
  home = null,
  round = 0,
}: {
  value: LatLng | null;
  onChange: (p: LatLng) => void;
  onName?: (name: string, at?: LatLng) => void;
  /** ผู้ใช้กำลังลากแผนที่เอง */
  onMoving?: (on: boolean) => void;
  height?: number;
  /** จุดที่บันทึกไว้ · เปลี่ยน round = เลื่อนแผนที่กลับไปจุดนี้ */
  home?: LatLng | null;
  round?: number;
}) {
  const box = useRef<HTMLDivElement>(null);
  const { map, failed } = useMap(box, value ?? KMUTNB, value ? 17 : 15);

  const [lifted, setLifted] = useState(false);
  const [located, setLocated] = useState(false);
  /** เปลี่ยนเลข = เริ่มช่องค้นหาใหม่ (ล้างคำค้น) */
  const [search, setSearch] = useState(0);
  useEffect(() => {
    if (!map) return;
    const done = () => {
      const c = map.getCenter();
      onChange({ lat: Math.round(c.lat * 1e6) / 1e6, lng: Math.round(c.lng * 1e6) / 1e6 });
    };
    // ลากแผนที่เอง: หมุดยกขึ้นเล็กน้อย และล้างคำค้นหา (ไม่ใช่ที่ที่ค้นแล้ว)
    const lift = (e: { originalEvent?: unknown }) => {
      if (!e.originalEvent) return;
      setLifted(true);
      onMoving?.(true);
      setLocated(false);
      setSearch((n) => n + 1);
    };
    const drop = () => (setLifted(false), onMoving?.(false));
    map.on("movestart", lift);
    map.on("moveend", drop);
    map.on("moveend", done);
    return () => {
      map.off("movestart", lift);
      map.off("moveend", drop);
      map.off("moveend", done);
    };
  }, [map, onChange, onMoving]);

  useEffect(() => {
    if (map && round && home) map.jumpTo({ center: [home.lng, home.lat] });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [round]);

  function go(p: LatLng) {
    map?.flyTo({ center: [p.lng, p.lat], zoom: 17 });
    onChange(p);
  }
  const me = useLocate((p) => {
    setSearch((n) => n + 1);
    setLocated(true);
    go(p);
  });

  return (
    <div className="stack" style={{ gap: 6 }}>
      <div className="map-box map-pick" data-lifted={lifted || undefined} style={{ height }}>
        <div ref={box} className="map-canvas" aria-label={t("แผนที่ เลื่อนให้หมุดตรงจุดที่ต้องการ")} />
        <span className="map-pin-dot" aria-hidden="true" />
        <CenterPin />
        {failed && <div className="map-fallback small muted">{t("โหลดแผนที่ไม่ได้ ใช้ปุ่มตำแหน่งปัจจุบันแทน")}</div>}
        <MapTools map={map} on={located} locating={me.locating} onLocate={me.locate} />
        <PlaceSearch
          key={search}
          onPick={(p) => {
            setLocated(false);
            go({ lat: p.lat, lng: p.lng });
            onName?.(p.name, { lat: p.lat, lng: p.lng });
          }}
          onUse={onName && ((name) => onName(name))}
        />
      </div>
      <span className="small muted">{t("ค้นหาหรือเลื่อนแผนที่ให้หมุดตรงจุด")}</span>
      <LocateError text={me.error} />
    </div>
  );
}

export function MapView({ point, height = 240, label }: { point: LatLng; height?: number; label?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const { map, failed } = useMap(box, point, 16, "var(--brand)");
  const me = useShowMe(map);
  return (
    <div className="map-box" style={{ height }}>
      <div ref={box} className="map-canvas" aria-label={label ?? t("แผนที่ตำแหน่งร้าน")} role="group" />
      {!map && !failed && <CenterPin />}
      {failed && <div className="map-fallback small muted">{t("โหลดแผนที่ไม่ได้")}</div>}
      {!failed && <MapTools map={map} on={me.found} locating={me.locating} onLocate={me.locate} zoom={height >= 170} />}
      {me.error && (
        <div className="map-note small" role="status">
          {me.error}
        </div>
      )}
    </div>
  );
}

/** ร้านกับจุดส่งบนแผนที่เดียว (ไว้ดู) · สูงตามกล่องที่ครอบ · bottom = ที่เว้นไว้ให้ของที่ลอยทับด้านล่าง */
export function TwoPinMap({ shop, home, bottom = 0, className = "" }: { shop: LatLng | null; home: LatLng | null; bottom?: number; className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const { map, failed } = useMap(box, shop ?? home ?? KMUTNB, 16, shop ? "var(--brand)" : "transparent");
  const mark = useRef<import("maplibre-gl").Marker | null>(null);
  useEffect(() => {
    if (!map) return;
    if (!home) {
      mark.current?.remove();
      mark.current = null;
      return;
    }
    let alive = true;
    void loadLib().then((lib) => {
      if (!alive) return;
      mark.current ??= new lib.Marker({ element: pinElement("", HOME), anchor: "bottom", offset: [0, 1] }).setLngLat([home.lng, home.lat]).addTo(map);
      mark.current.setLngLat([home.lng, home.lat]);
      if (!shop) return void map.setCenter([home.lng, home.lat]);
      map.fitBounds(new lib.LngLatBounds([shop.lng, shop.lat], [shop.lng, shop.lat]).extend([home.lng, home.lat]), {
        padding: { top: 72, left: 40, right: 40, bottom: 28 + bottom },
        maxZoom: 16.5,
        duration: 0,
      });
    });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, shop?.lat, shop?.lng, home?.lat, home?.lng, bottom]);
  return (
    <div className={`map-box ${className}`}>
      <div ref={box} className="map-canvas" aria-label={home ? t("แผนที่ร้านและจุดส่ง") : t("แผนที่ตำแหน่งร้าน")} role="group" />
      {failed && <div className="map-fallback small muted">{t("โหลดแผนที่ไม่ได้")}</div>}
      <span className="map-credit">© OpenMapTiles © OpenStreetMap</span>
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
        {!failed && <MapTools map={map} on={me.found} locating={me.locating} onLocate={me.locate} />}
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

export type MapPoint = LatLng & { id: string; name: string; /** สีของจุด */ color: string };
/** แผนที่รวมหลายจุด (หน้าสถานที่ของแอดมิน): แตะจุดเพื่อเลือก · จุดเยอะจึงวาดเป็นชั้นของแผนที่ ไม่ใช่หมุดทีละอัน */
export function PointsMap({
  points,
  picked,
  onPick,
  height,
  label,
  children,
  fit,
}: {
  points: MapPoint[];
  picked: string | null;
  onPick: (id: string | null) => void;
  height: number | string;
  label: string;
  /** การ์ดของจุดที่เลือก ลอยอยู่บนแผนที่ */
  children?: ReactNode;
  /** เปิดมาเห็นครบทุกจุด */
  fit?: boolean;
}) {
  const box = useRef<HTMLDivElement>(null);
  const { map, failed } = useMap(box, KMUTNB, 14);
  const [ready, setReady] = useState(false);
  const pick = useRef(onPick);
  pick.current = onPick;
  const me = useShowMe(map);
  useEffect(() => {
    if (!map) return;
    const add = () => {
      if (map.getSource("points")) return;
      map.addSource("points", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
      map.addLayer({
        id: "points",
        type: "circle",
        source: "points",
        paint: {
          "circle-color": ["get", "color"],
          "circle-radius": ["interpolate", ["linear"], ["zoom"], 12, 5, 17, 9],
          "circle-stroke-color": "#fff",
          "circle-stroke-width": 2,
        },
      });
      map.addLayer({
        id: "points-on",
        type: "circle",
        source: "points",
        filter: ["==", ["get", "id"], ""],
        paint: { "circle-color": ["get", "color"], "circle-radius": 13, "circle-stroke-color": "#fff", "circle-stroke-width": 3 },
      });
      map.addLayer({
        id: "points-name",
        type: "symbol",
        source: "points",
        minzoom: 15,
        layout: {
          "text-field": ["get", "name"],
          "text-font": ["Noto Sans Bold"],
          "text-size": 13,
          "text-offset": [0, 1],
          "text-anchor": "top",
          "text-optional": true,
        },
        paint: { "text-color": "#1c1917", "text-halo-color": "#fff", "text-halo-width": 2 },
      });
      setReady(true);
    };
    if (map.isStyleLoaded()) add();
    else map.once("load", add);
    // เผื่อแตะพลาด: หาในกรอบ 44 จุดรอบนิ้ว เลือกจุดที่ใกล้สุด
    const click = (e: import("maplibre-gl").MapMouseEvent) => {
      if (!map.getLayer("points")) return;
      const { x, y } = e.point;
      const near = map
        .queryRenderedFeatures(
          [
            [x - 22, y - 22],
            [x + 22, y + 22],
          ],
          { layers: ["points"] }
        )
        .map((f) => {
          const at = map.project((f.geometry as { coordinates: [number, number] }).coordinates);
          return { id: String(f.properties.id), far: Math.hypot(at.x - x, at.y - y) };
        })
        .sort((a, b) => a.far - b.far)[0];
      pick.current(near?.id ?? null);
    };
    map.on("click", click);
    return () => {
      map.off("click", click);
      map.off("load", add);
    };
  }, [map]);
  useEffect(() => {
    if (!map || !ready) return;
    (map.getSource("points") as import("maplibre-gl").GeoJSONSource).setData({
      type: "FeatureCollection",
      features: points.map((p) => ({
        type: "Feature",
        properties: { id: p.id, name: p.name, color: p.color },
        geometry: { type: "Point", coordinates: [p.lng, p.lat] },
      })),
    });
  }, [map, ready, points]);
  useEffect(() => {
    if (!map || !ready || !fit || !points.length) return;
    const lats = points.map((p) => p.lat);
    const lngs = points.map((p) => p.lng);
    map.fitBounds(
      [
        [Math.min(...lngs), Math.min(...lats)],
        [Math.max(...lngs), Math.max(...lats)],
      ],
      { padding: 56, maxZoom: 16.5, duration: 0 }
    );
  }, [map, ready, fit, points]);
  useEffect(() => {
    if (!map || !ready) return;
    map.setFilter("points-on", ["==", ["get", "id"], picked ?? ""]);
    const p = points.find((x) => x.id === picked);
    if (p) map.easeTo({ center: [p.lng, p.lat], zoom: Math.max(map.getZoom(), 16) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, ready, picked]);
  return (
    <div className="stack" style={{ gap: 6 }}>
      <div className="map-box" style={{ height }}>
        <div ref={box} className="map-canvas" role="group" aria-label={label} />
        {failed && <div className="map-fallback small muted">{t("โหลดแผนที่ไม่ได้ ดูแบบรายชื่อแทน")}</div>}
        {children && <div className="map-card">{children}</div>}
        <MapTools map={map} on={me.found} locating={me.locating} onLocate={me.locate} />
      </div>
      <LocateError text={me.error} />
    </div>
  );
}
