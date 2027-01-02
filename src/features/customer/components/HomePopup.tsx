/**
 * หน้าต่างกลางจอหลังเปิดแอป (#313) · คนละไม่เกิน 1 อันต่อวัน · ปิดด้วยกากบาท แตะข้างนอก Esc หรือ "ไม่ต้องแสดงอันนี้อีก"
 * ไม่ขึ้นตอน: เปิดเว็บครั้งแรก มาจากลิงก์หรือแจ้งเตือน เน็ตหลุด มีแผ่นอื่นเปิดอยู่ · มีออเดอร์ค้างหรือประกาศด่วน เซิร์ฟเวอร์ตัดให้แล้ว
 */
import { useEffect, useRef, useState } from "react";
import { endPopup, notePopup, pickPopup, targetPath, type Popup, type PopupLog } from "@shared/home-extras.ts";
import { navigate } from "@/app/router.tsx";
import { useSession } from "@/app/session.tsx";
import { PopupCard } from "@/components/PopupCard.tsx";
import { api } from "@/lib/api.ts";
import { noteHome } from "@/lib/home-extras.ts";
import { readJson, writeJson } from "@/lib/json-store.ts";
import { reducedMotion } from "@/lib/motion.tsx";

const LOG = "ktn_popups";
const OPENED = "ktn_opened";
/** รูปโหลดไม่ทันเท่านี้ = ไม่ขึ้นรอบนี้ */
const IMAGE_MS = 3000;
const dayOf = () => new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);

/** เปิดเว็บที่หน้าแรกตรง ๆ ไม่ใช่ลิงก์ และเคยเปิดมาก่อน · คิดครั้งเดียวต่อการเปิดเว็บ */
const openedHome = location.pathname === "/" && !location.search && !location.hash;
const openedBefore = readJson<boolean>(OPENED, false);
if (!openedBefore) writeJson(OPENED, true);
let asked = false;

const loadImage = (src: string) =>
  new Promise<boolean>((done) => {
    const im = new Image();
    const late = setTimeout(() => done(false), IMAGE_MS);
    im.onload = () => (clearTimeout(late), done(true));
    im.onerror = () => (clearTimeout(late), done(false));
    im.src = src;
  });

export function HomePopup() {
  const { me, offline } = useSession();
  const [p, setP] = useState<Popup | null>(null);
  const ready = !!me && !offline && !me.needs;
  useEffect(() => {
    if (!ready || asked || !openedHome || !openedBefore) return;
    asked = true;
    let alive = true;
    void (async () => {
      const log = readJson<PopupLog>(LOG, {});
      if (log.day === dayOf()) return;
      const r = await api<{ popups: Popup[] }>("/home/popups").catch(() => null);
      const got = r && pickPopup(r.popups, log, dayOf());
      if (!got || (got.image_url && !(await loadImage(got.image_url)))) return;
      // ระหว่างรอ ลูกค้าไปหน้าอื่นหรือเปิดแผ่นอื่นแล้ว = ไม่แทรก
      if (!alive || location.pathname !== "/" || document.querySelector('[role="dialog"]')) return;
      writeJson(LOG, notePopup(log, got.id, dayOf()));
      noteHome(got.id);
      setP(got);
    })();
    return () => {
      alive = false;
    };
  }, [ready]);
  return p ? <PopupDialog p={p} onClose={() => setP(null)} /> : null;
}

function PopupDialog({ p, onClose }: { p: Popup; onClose: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [leaving, setLeaving] = useState(false);
  const close = () => {
    setLeaving(true);
    setTimeout(onClose, reducedMotion() ? 0 : 180);
  };
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    box.current?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") return close();
      if (e.key !== "Tab" || !box.current) return;
      // โฟกัสวนอยู่ในหน้าต่าง
      const all = [...box.current.querySelectorAll<HTMLElement>("button")];
      const at = all.indexOf(document.activeElement as HTMLElement);
      const next = e.shiftKey ? (at <= 0 ? all.length - 1 : at - 1) : (at + 1) % all.length;
      e.preventDefault();
      all[next]?.focus();
    };
    document.addEventListener("keydown", key);
    const scroll = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", key);
      document.body.style.overflow = scroll;
      before?.focus?.();
    };
  }, []);
  const end = () => writeJson(LOG, endPopup(readJson<PopupLog>(LOG, {}), p.id));
  return (
    <div className={`pop-wrap${leaving ? " leaving" : ""}`} onClick={(e) => e.target === e.currentTarget && close()}>
      <div ref={box} role="dialog" aria-modal="true" aria-label={p.title} tabIndex={-1}>
        <PopupCard
          p={p}
          onClose={close}
          onNever={() => (end(), close())}
          onGo={() => {
            end();
            noteHome(p.id, true);
            const path = targetPath(p.target);
            onClose();
            if (path) navigate(path);
          }}
        />
      </div>
    </div>
  );
}
