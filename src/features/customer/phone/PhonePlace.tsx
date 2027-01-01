/** "สั่งจาก" บนมือถือ: แผนที่เต็มจอ หมุดอยู่กลาง แผ่นล่างเปลี่ยนตามสถานการณ์ (แบบ home-p1..p11) · เหมือน iOS Views/PlacePin.swift
 * ใช้ที่นี่ = เก็บจุดไว้ในเครื่อง · บันทึกเข้าบัญชีเมื่อตั้งชื่อเรียก พิมพ์ชื่อเอง หรือบอกร้านเพิ่ม */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { savedBody } from "@shared/drop-note.ts";
import { formatDistance, haversineKm, type LatLng } from "@shared/geo.ts";
import { namesNear } from "@shared/spot-name.ts";
import { Link } from "@/app/router.tsx";
import { useSession } from "@/app/session.tsx";
import { KMUTNB, MapPicker } from "@/components/MapPicker.tsx";
import { ErrorBox } from "@/components/ui.tsx";
import { api } from "@/lib/api.ts";
import { t } from "@/lib/i18n.ts";
import { setMyLocation } from "@/lib/location.ts";
import { toast } from "@/lib/motion.tsx";
import { loadNames, refreshSpot, type Names, type SavedPlace } from "@/lib/spot-name.ts";
import { PhIcon } from "./kit.tsx";

/** ask = ยังไม่รู้ตำแหน่ง · find = กำลังหา · denied = หาไม่ได้ · saved = เลือกจากที่บันทึก · pin = ปักหมุด · names = เลือกชื่อ · type = พิมพ์ชื่อเอง */
type Step = "ask" | "find" | "denied" | "saved" | "pin" | "names" | "type";
const NICKS = ["บ้าน", "คอนโด", "หอ", "ห้อง", "ที่ทำงาน"];
/** ใกล้กว่านี้ = ตรงที่นั่น ไกลกว่า = "ใกล้ ..." (ตำแหน่งมือถือคลาดได้หลายสิบเมตร) */
const HERE_M = 25;

export function PhonePlace({ loc, askLoc, onClose }: { loc: LatLng | null; askLoc: () => Promise<void>; onClose: () => void }) {
  const { me } = useSession();
  const user = !!me?.user;
  const [step, setStep] = useState<Step>(loc ? "pin" : "ask");
  const [pin, setPin] = useState<LatLng | null>(loc);
  /** จุดที่เปิดแผนที่ · เปลี่ยน = เปิดแผนที่ใหม่ที่จุดนั้น */
  const [start, setStart] = useState<LatLng | null>(loc);
  const [moving, setMoving] = useState(false);
  const [names, setNames] = useState<Names>([]);
  const [saved, setSaved] = useState<SavedPlace[]>([]);
  const [chosen, setChosen] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [typed, setTyped] = useState("");
  const [note, setNote] = useState("");
  const [nick, setNick] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  /** ระหว่างลาก แผ่นล่างสูงเท่าเดิม ไม่งั้นแผนที่เปลี่ยนขนาดแล้วการลากหลุด */
  const [tall, setTall] = useState(0);

  useEffect(() => {
    void loadNames().then(setNames);
    if (!user) return;
    api<{ addresses: SavedPlace[] }>("/account/addresses").then(
      (r) => {
        setSaved(r.addresses);
        if (!r.addresses.length) return;
        const near = loc && r.addresses.find((a) => haversineKm(loc.lat, loc.lng, a.lat, a.lng) < 0.1);
        setChosen(near ? near.id : null);
        // ระหว่างโหลด ผู้ใช้เริ่มทำอย่างอื่นแล้ว = ไม่แย่งหน้า
        setStep((s) => (s === "ask" || (s === "pin" && !touched.current) ? "saved" : s));
      },
      () => {}
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const touched = useRef(false);

  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const back = document.activeElement as HTMLElement | null;
    box.current?.focus();
    const over = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const key = (e: KeyboardEvent) => e.key === "Escape" && close.current();
    document.addEventListener("keydown", key);
    return () => {
      document.body.style.overflow = over;
      document.removeEventListener("keydown", key);
      back?.focus?.({ preventScroll: true });
    };
  }, []);

  const onPin = useCallback((p: LatLng) => setPin(p), []);
  const onMoving = useCallback((on: boolean) => {
    touched.current = true;
    if (on) setTall(sheet.current?.getBoundingClientRect().height ?? 0);
    setMoving(on);
    if (!on) return;
    // หมุดไปที่ใหม่: ชื่อเดิมไม่ตรงแล้ว
    setPicked(null);
    setTyped("");
    setStep("pin");
  }, []);
  const near = useMemo(() => (pin ? namesNear(pin, names) : []), [pin, names]);
  const first = near[0];
  const place = picked ?? (typed.trim() || first?.name || null);
  const gap = near.find((n) => n.name === place)?.m ?? null;
  const far = !typed.trim() && gap != null && gap > HERE_M;

  async function find() {
    touched.current = true;
    setStep("find");
    try {
      await askLoc();
      const l = JSON.parse(sessionStorage.getItem("ktn_loc") ?? "null") as LatLng | null;
      setStart(l);
      setPin(l);
      // กดเลือกบนแผนที่เองไประหว่างรอ = อยู่ที่เดิม
      setStep((s) => (s === "find" ? "pin" : s));
    } catch {
      setStep((s) => (s === "find" ? "denied" : s));
    }
  }
  const byHand = () => {
    touched.current = true;
    setPin((p) => p ?? KMUTNB);
    setStep("pin");
  };
  const pickSpot = (at: LatLng) => {
    setMyLocation({ lat: at.lat, lng: at.lng });
    refreshSpot();
    onClose();
  };
  async function done() {
    if (!pin) return;
    const keep = user && place && (nick?.trim() || note.trim() || (typed.trim() && !picked));
    if (!keep) return pickSpot(pin);
    setBusy(true);
    setError(null);
    const body = savedBody(nick ?? "", place);
    const json = { ...body, note: note.trim(), lat: pin.lat, lng: pin.lng };
    // ชื่อเรียกเดิม = ย้ายที่เดิม ไม่สร้างซ้ำ
    const old = saved.find((a) => a.label === body.label);
    try {
      await (old ? api(`/account/addresses/${old.id}`, { method: "PATCH", json }) : api("/account/addresses", { method: "POST", json }));
      toast(t("บันทึก {0} แล้ว", { 0: body.label }));
      pickSpot(pin);
    } catch (e: any) {
      setError(e.message);
      setBusy(false);
    }
  }

  const noteBox = (
    <label className="ask">
      <span>
        <b>{t("บอกร้านเพิ่ม")}</b> {t("(ไม่บังคับ)")}
      </span>
      <input value={note} maxLength={160} placeholder={t("ชั้น ห้อง หรือจุดสังเกต")} onChange={(e) => setNote(e.target.value)} />
    </label>
  );
  const confirm = (
    <button type="button" className="ph-btn primary" disabled={busy || (step === "type" && !typed.trim())} aria-busy={busy} onClick={done}>
      {busy ? t("กำลังบันทึก…") : t("ใช้ที่นี่")}
    </button>
  );

  const panel = () => {
    if (step === "ask")
      return (
        <>
          <h2>{t("คุณอยู่ที่ไหน")}</h2>
          <p className="ph-sub">{t("ใช้ตำแหน่งเพื่อเรียงร้านใกล้คุณก่อน และบอกร้านว่าไปส่งที่ไหน")}</p>
          <button type="button" className="ph-btn primary" onClick={find}>
            {t("ใช้ตำแหน่งของฉัน")}
          </button>
          <button type="button" className="ph-btn soft s50" onClick={byHand}>
            {t("เลือกบนแผนที่เอง")}
          </button>
          <p className="ph-small center">{t("ตอนนี้แสดงร้านแถวหลัง มจพ.")}</p>
        </>
      );
    if (step === "find")
      return (
        <>
          <h2>{t("กำลังหาตำแหน่ง")}</h2>
          <div className="spot" role="status">
            <span className="ph-spinner" aria-hidden="true" />
            <span className="txt">
              <b>{t("รอสักครู่")}</b>
              <small>{t("อยู่ในตึกอาจใช้เวลานานขึ้น")}</small>
            </span>
          </div>
          <button type="button" className="ph-btn soft s50" onClick={byHand}>
            {t("เลือกบนแผนที่เอง")}
          </button>
        </>
      );
    if (step === "denied")
      return (
        <>
          <h2>{t("หาตำแหน่งไม่ได้")}</h2>
          <p className="ph-sub" role="status">
            {t("เบราว์เซอร์ไม่ให้ใช้ตำแหน่ง เลือกบนแผนที่เองได้เลย หรือเปิดตำแหน่งในการตั้งค่าเบราว์เซอร์แล้วลองใหม่")}
          </p>
          <button type="button" className="ph-btn primary" onClick={byHand}>
            {t("เลือกบนแผนที่เอง")}
          </button>
          <button type="button" className="ph-btn soft s50" onClick={find}>
            {t("ลองใหม่")}
          </button>
        </>
      );
    if (step === "saved") {
      const at = saved.find((a) => a.id === chosen);
      return (
        <>
          <h2>{t("สั่งจากที่ไหน")}</h2>
          <div className="list" role="radiogroup" aria-label={t("ที่อยู่ที่บันทึกไว้")}>
            {saved.map((a) => (
              <button
                key={a.id}
                type="button"
                role="radio"
                aria-checked={a.id === chosen}
                onClick={() => {
                  setChosen(a.id);
                  setStart({ lat: a.lat, lng: a.lng });
                  setPin({ lat: a.lat, lng: a.lng });
                }}
              >
                <i>
                  <PhIcon name={a.label === "ที่ทำงาน" ? "store" : "pin"} size={20} />
                </i>
                <span className="txt">
                  <b>{a.label}</b>
                  <small>{[a.place !== a.label && a.place, a.note].filter(Boolean).join(" ")}</small>
                </span>
                {a.id === chosen && <PhIcon name="check" size={20} width={2.4} />}
              </button>
            ))}
            <button type="button" role="radio" aria-checked={false} onClick={find}>
              <i>
                <PhIcon name="way" size={20} />
              </i>
              <span className="txt">
                <b>{t("ตำแหน่งตอนนี้")}</b>
                <small>{t("หาใหม่จากที่คุณอยู่")}</small>
              </span>
            </button>
          </div>
          <button type="button" className="ph-btn soft s50" onClick={byHand}>
            {t("ปักหมุดที่ใหม่")}
          </button>
          <button type="button" className="ph-btn primary" disabled={!at} onClick={() => at && pickSpot(at)}>
            {t("ใช้ที่นี่")}
          </button>
        </>
      );
    }
    if (moving)
      return (
        <div className="center drag" role="status">
          <h2>{t("ปล่อยนิ้วตรงที่คุณอยู่")}</h2>
          <p className="ph-sub">{t("ปล่อยแล้วชื่อสถานที่จะขึ้นเอง")}</p>
          <button type="button" className="ph-btn primary" disabled>
            {t("ใช้ที่นี่")}
          </button>
        </div>
      );
    if (step === "names")
      return (
        <>
          <h2>{t("เลือกชื่อสถานที่")}</h2>
          <p className="ph-sub">{t("ที่อยู่ใกล้หมุด")}</p>
          <div className="list" role="radiogroup" aria-label={t("ที่อยู่ใกล้หมุด")}>
            {near.map((n) => (
              <button key={n.name} type="button" role="radio" aria-checked={n.name === place} onClick={() => (setPicked(n.name), setTyped(""))}>
                <PhIcon name="pin" size={20} />
                <span className="txt">
                  <b>{n.name}</b>
                  <small>{n.m <= HERE_M ? t("ตรงหมุด") : formatDistance(n.m)}</small>
                </span>
                {n.name === place && <PhIcon name="check" size={20} width={2.4} />}
              </button>
            ))}
          </div>
          <button type="button" className="ph-btn line s50 plus" onClick={() => (setPicked(null), setStep("type"))}>
            <PhIcon name="plus" size={18} width={2.2} />
            {t("พิมพ์ชื่อเอง")}
          </button>
          <button type="button" className="ph-btn primary" onClick={() => setStep("pin")}>
            {t("เลือกชื่อนี้")}
          </button>
        </>
      );
    // ไม่มีชื่อใกล้หมุด: เข้าสู่ระบบแล้วพิมพ์ชื่อไว้ให้ร้านหาเจอ · ยังไม่เข้าระบบใช้จุดนี้ได้เลย
    if (step === "type" || (!place && user))
      return (
        <>
          <h2>{t("ที่นี่ชื่ออะไร")}</h2>
          <p className="ph-sub">{near.length ? t("พิมพ์ให้ร้านหาเจอ") : t("ยังไม่มีชื่อสถานที่ใกล้หมุด พิมพ์ให้ร้านหาเจอ")}</p>
          <label className="ask">
            <span>
              <b>{t("ชื่อสถานที่")}</b> {t("ร้านเห็นตอนส่ง")}
            </span>
            <input
              value={typed}
              maxLength={80}
              placeholder={t("เช่น หอพักสีฟ้า ซอย 2")}
              onFocus={() => setStep("type")}
              onChange={(e) => (setPicked(null), setTyped(e.target.value))}
            />
          </label>
          {noteBox}
          <ErrorBox message={error} />
          {confirm}
        </>
      );
    return (
      <>
        <h2>{t("คุณอยู่ที่ไหน")}</h2>
        <p className="ph-sub">{t("เลื่อนแผนที่ให้หมุดตรงกับที่คุณอยู่")}</p>
        <div className="spot">
          <PhIcon name="pin" size={22} />
          <span className="txt" role="status">
            <b>{!place ? t("จุดที่ปักหมุดไว้") : far ? t("ใกล้ {0}", { 0: place }) : place}</b>
            <small>
              {!place
                ? t("ยังไม่มีชื่อสถานที่ใกล้หมุด")
                : far
                  ? t("ห่างจากหมุดราว {0}", { 0: formatDistance(gap!) })
                  : typed.trim()
                    ? t("ชื่อที่คุณพิมพ์")
                    : gap == null
                      ? t("ที่ที่คุณเลือก")
                      : t("สถานที่ใกล้หมุดที่สุด")}
            </small>
          </span>
          {place && (
            <button type="button" className="ph-link" onClick={() => setStep(near.length ? "names" : "type")}>
              {t("เปลี่ยน")}
            </button>
          )}
        </div>
        {user ? (
          <>
            {noteBox}
            {nick == null ? (
              <button type="button" className="ph-link start" onClick={() => setNick("")}>
                <PhIcon name="plus" size={18} width={2.2} />
                {t("ตั้งชื่อเรียก เช่น บ้าน หอ")}
              </button>
            ) : (
              <div className="nick">
                <span>
                  <b>{t("ชื่อเรียก")}</b> {t("คุณเห็นคนเดียว")}
                </span>
                <div className="ph-chips scroll" role="group" aria-label={t("ชื่อเรียกที่เลือกได้")}>
                  {NICKS.map((n) => (
                    <button key={n} type="button" aria-pressed={nick === t(n)} onClick={() => setNick(nick === t(n) ? "" : t(n))}>
                      {t(n)}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </>
        ) : (
          <Link href="/login?next=%2F" className="keep">
            <span className="txt">
              <b>{t("จำที่นี่ไว้ใช้ครั้งหน้า")}</b>
              <small>{t("เข้าสู่ระบบแล้วไม่ต้องปักใหม่")}</small>
            </span>
            <b>{t("เข้าสู่ระบบ")}</b>
          </Link>
        )}
        <ErrorBox message={error} />
        {confirm}
      </>
    );
  };

  return createPortal(
    <div className="cust">
      <div className="ph">
        <div ref={box} className={`ph-addr ph-place at-${step}`} role="dialog" aria-modal="true" aria-label={t("สั่งจากที่ไหน")} tabIndex={-1}>
          <button type="button" className="ph-round solid back" aria-label={t("ปิด")} onClick={onClose}>
            <PhIcon name="close" size={22} />
          </button>
          <MapPicker
            key={start ? `${start.lat},${start.lng}` : "none"}
            value={start}
            onChange={onPin}
            onMoving={onMoving}
            onName={(name, at) => {
              touched.current = true;
              setPicked(at ? name : null);
              setTyped(at ? "" : name);
              setPin((p) => p ?? KMUTNB);
              setStep("pin");
            }}
          />
          <div ref={sheet} className="panel" style={moving ? { height: tall, boxSizing: "border-box" } : undefined}>
            {panel()}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
