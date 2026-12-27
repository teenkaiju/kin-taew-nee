/** เลขเวอร์ชันท้ายเมนู และหน้าต่างบอกว่ามีเวอร์ชันใหม่ (แคนวาส AD-Update) · อ่าน /version.json ที่ build เขียนไว้ */
import { useEffect, useRef, useState } from "react";
import { t } from "@/lib/i18n.ts";
import { webBuild } from "@/lib/version.ts";
import { compareVersions } from "@shared/app-version.ts";
import { Icon, Pinto } from "./AdminLayout.tsx";
import news from "../whats-new.json";

type Note = { icon: string; title: string; body: string };
type Live = { version: string; commit: string; notes: Note[] };
const LATER = "adm_update_later";
const EVERY = 5 * 60_000;

/** เวอร์ชันบนเว็บจริงตอนนี้ (แท็บที่เปิดค้างไว้อาจเก่ากว่า) */
function useLive() {
  const [live, setLive] = useState<Live | null>(null);
  useEffect(() => {
    let last = 0;
    const check = () => {
      if (document.hidden || Date.now() - last < 60_000) return;
      last = Date.now();
      fetch("/version.json", { cache: "no-store" })
        .then((r): Promise<any> | null => (r.ok && r.headers.get("content-type")?.includes("json") ? r.json() : null))
        .then((v) => v?.admin && setLive({ version: v.admin, commit: v.commit ?? "", notes: v.admin_notes ?? [] }))
        .catch(() => {});
    };
    check();
    const id = setInterval(check, EVERY);
    document.addEventListener("visibilitychange", check);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", check);
    };
  }, []);
  return live;
}

export function VersionLink() {
  const mine = webBuild("admin");
  const live = useLive();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDialogElement>(null);
  const newer = !!live && live.version !== "dev" && mine.version !== "dev" && compareVersions(live.version, mine.version) > 0;
  // เลขเดิมแต่ขึ้นรอบใหม่: จุดเล็กที่เลขเวอร์ชัน ไม่เด้งกวน
  const fresh = newer || (!!live?.commit && !!mine.commit && live.commit !== mine.commit);
  useEffect(() => {
    if (!newer) return;
    try {
      if (sessionStorage.getItem(LATER) === live!.version) return;
    } catch {}
    setOpen(true);
  }, [newer, live?.version]);
  useEffect(() => {
    if (open) box.current?.showModal();
    else box.current?.close();
  }, [open]);
  const later = () => {
    try {
      if (live) sessionStorage.setItem(LATER, live.version);
    } catch {}
    setOpen(false);
  };
  const notes = newer ? live!.notes : (news as Note[]);
  return (
    <>
      <button type="button" className="adm-ver" onClick={() => setOpen(true)} aria-label={t("เวอร์ชัน {0} ดูสิ่งที่เปลี่ยน", { 0: mine.version })}>
        <span className="lbl">{t("เวอร์ชัน")}&nbsp;</span>
        {mine.version}
        {fresh && <b aria-hidden="true" />}
      </button>
      <dialog
        ref={box}
        className="adm-update"
        aria-labelledby="update-h"
        onClose={later}
        onClick={(e) => {
          if (e.target === box.current) later();
        }}
      >
        <div className="top">
          <Pinto h={56} />
        </div>
        <div className="in">
          <h2 id="update-h">{newer ? t("มีเวอร์ชันใหม่ {0}", { 0: live!.version }) : t("เวอร์ชัน {0}", { 0: mine.version })}</h2>
          <span className="adm-muted">
            {newer ? t("ตอนนี้ใช้ {0} อยู่", { 0: mine.version }) : fresh ? t("มีการแก้ไขเล็กน้อย โหลดหน้าใหม่เพื่อใช้") : t("ใช้เวอร์ชันล่าสุดอยู่")}
          </span>
          <ul>
            {notes.map((x) => (
              <li key={x.title}>
                <span className="adm-taskic orange">
                  <Icon name={x.icon} size={22} />
                </span>
                <span>
                  <strong>{t(x.title)}</strong>
                  <span className="adm-muted">{t(x.body)}</span>
                </span>
              </li>
            ))}
          </ul>
          {fresh && (
            <button type="button" className="btn primary" onClick={() => location.reload()}>
              {t("อัปเดตตอนนี้")}
            </button>
          )}
          <button type="button" className="btn ghost" onClick={later}>
            {fresh ? t("ไว้ทีหลัง") : t("ปิด")}
          </button>
          {fresh && <span className="adm-help">{t("ใช้เวลาไม่กี่วินาที ส่งข้อความที่พิมพ์ค้างไว้ก่อน")}</span>}
        </div>
      </dialog>
    </>
  );
}
