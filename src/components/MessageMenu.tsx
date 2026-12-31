/**
 * เมนูของข้อความ ใช้ทุกห้องแชท (#212 #229): จอสัมผัสกดค้าง · คอมกดปุ่ม ⋯ ตอนชี้ (หรือ Tab ไปที่ปุ่ม) · รูปคลิกขวาได้
 * ห้องวาง bind ไว้ที่กล่องรายการ และใส่ data-mid ที่ข้อความ · รายการในเมนูมาจาก itemsOf(รหัสข้อความ)
 */
import { useLayoutEffect, useRef, useState, type MouseEvent, type PointerEvent, type ReactNode } from "react";
import { kcIcon, type KcIcon } from "@/components/kc-icons.tsx";
import { haptic } from "@/lib/haptics.ts";
import { t } from "@/lib/i18n.ts";

export type MenuItem = { icon: KcIcon; label: string; bad?: boolean; run: () => void };

const HOLD_MS = 420;
const MOVED = 10;
const EDGE = 16;

/** ปุ่ม ⋯ ข้างข้อความ (เห็นตอนชี้หรือโฟกัส) · การกดจับที่กล่องรายการ */
export const MoreButton = () => (
  <button type="button" className="kc-more" aria-haspopup="menu" aria-label={t("ตัวเลือกข้อความ")}>
    {kcIcon("more", 18)}
  </button>
);

type Open = { el: HTMLElement; mine: boolean; items: MenuItem[] };

function Menu({ el, mine, items, onClose }: Open & { onClose: () => void }) {
  const box = useRef<HTMLDialogElement>(null);
  const lift = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const armed = useRef(false);
  useLayoutEffect(() => {
    box.current?.showModal();
    const [slot, menu] = [lift.current!, list.current!];
    const r = el.getBoundingClientRect();
    // สำเนาของข้อความยกขึ้นมาให้เห็นว่ากำลังเลือกอันไหน (จอสั้น: ตัดท้ายข้อความยาว ไม่ให้เมนูตกจอ)
    const copy = el.cloneNode(true) as HTMLElement;
    copy.querySelectorAll(".kc-more").forEach((x) => x.remove());
    copy.removeAttribute("data-mid");
    slot.replaceChildren(copy);
    const room = innerHeight - menu.offsetHeight - EDGE * 2 - 10;
    const h = Math.min(r.height, Math.max(44, room));
    const top = Math.max(EDGE, Math.min(r.top, innerHeight - EDGE - menu.offsetHeight - 10 - h));
    const side = (width: number) => Math.max(EDGE, Math.min(mine ? r.right - width : r.left, innerWidth - EDGE - width));
    Object.assign(slot.style, { top: `${top}px`, left: `${side(r.width)}px`, width: `${r.width}px`, height: `${h}px` });
    Object.assign(menu.style, { top: `${top + h + 10}px`, left: `${side(menu.offsetWidth)}px` });
    menu.querySelector("button")?.focus();
  }, []);
  const pick = (x: MenuItem) => {
    box.current?.close();
    x.run();
  };
  return (
    <dialog
      ref={box}
      className="kc-mm"
      aria-label={t("ตัวเลือกข้อความ")}
      onClose={onClose}
      // นิ้วที่ยังกดค้างอยู่ตอนเมนูเปิดไม่นับเป็นการแตะพื้นหลัง
      onPointerDown={() => (armed.current = true)}
      onClick={(e) => armed.current && e.target === box.current && box.current?.close()}
      onKeyDown={(e) => {
        const step = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
        if (!step) return;
        e.preventDefault();
        const all = [...list.current!.querySelectorAll("button")];
        all[(all.indexOf(document.activeElement as HTMLButtonElement) + step + all.length) % all.length]?.focus();
      }}
    >
      <div ref={lift} className={`lift kc-msg${mine ? " mine" : ""}`} aria-hidden="true" inert />
      <div ref={list} className="rows" role="menu">
        {items.map((x) => (
          <button key={x.label} type="button" role="menuitem" className={x.bad ? "bad" : undefined} onClick={() => pick(x)}>
            {kcIcon(x.icon, 20)}
            {x.label}
          </button>
        ))}
      </div>
    </dialog>
  );
}

const messageOf = (target: EventTarget | null) => (target as Element | null)?.closest<HTMLElement>("[data-mid]") ?? null;

export function useMessageMenu(itemsOf: (id: string) => MenuItem[]) {
  const [open, setOpen] = useState<Open | null>(null);
  const hold = useRef<{ timer: ReturnType<typeof setTimeout>; x: number; y: number } | null>(null);
  /** เปิดเมนูแล้ว: การแตะเดียวกันต้องไม่เปิดรูปหรือลิงก์ต่อ */
  const held = useRef(false);
  const show = (el: HTMLElement | null) => {
    const items = el ? itemsOf(el.dataset.mid!) : [];
    if (!el || !items.length) return false;
    setOpen({ el, mine: !!el.closest(".mine"), items });
    return true;
  };
  const stop = () => {
    if (hold.current) clearTimeout(hold.current.timer);
    hold.current = null;
  };
  const bind = {
    onPointerDown(e: PointerEvent) {
      stop();
      held.current = false;
      const el = e.pointerType === "mouse" ? null : messageOf(e.target);
      if (!el || !e.isPrimary) return;
      const timer = setTimeout(() => {
        hold.current = null;
        if (!show(el)) return;
        held.current = true;
        haptic("select");
      }, HOLD_MS);
      hold.current = { timer, x: e.clientX, y: e.clientY };
    },
    onPointerMove(e: PointerEvent) {
      if (hold.current && Math.hypot(e.clientX - hold.current.x, e.clientY - hold.current.y) > MOVED) stop();
    },
    onPointerUp: stop,
    onPointerCancel: stop,
    onContextMenu(e: MouseEvent) {
      const el = messageOf(e.target);
      // จอสัมผัส: ใช้เมนูของเราแทนของเบราว์เซอร์ · เมาส์: เฉพาะรูป (ข้อความยังคลิกขวาคัดลอกบางส่วนได้)
      const touch = !!hold.current || held.current || matchMedia("(hover: none)").matches;
      if (!el || (!touch && !(e.target as Element).closest(".kc-pic"))) return;
      if (held.current || show(el)) e.preventDefault();
      if (touch) held.current = true;
      stop();
    },
    onClickCapture(e: MouseEvent) {
      if (held.current) {
        held.current = false;
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      const more = (e.target as Element).closest(".kc-more");
      if (!more) return;
      e.stopPropagation();
      show(messageOf(more));
    },
  };
  const layer: ReactNode = open && <Menu {...open} onClose={() => setOpen(null)} />;
  return { bind, layer };
}

/** ถามก่อนยกเลิกข้อความ */
export function UnsendSheet({ note, onYes, onClose }: { note: string; onYes: () => void; onClose: () => void }) {
  const box = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => box.current?.showModal(), []);
  const close = () => box.current?.close();
  return (
    <dialog ref={box} className="kc-ask" aria-labelledby="kc-ask-h" onClose={onClose} onClick={(e) => e.target === box.current && close()}>
      <div className="in">
        <h2 id="kc-ask-h">{t("ยกเลิกข้อความนี้?")}</h2>
        <p>{note}</p>
        <div className="two">
          <button type="button" onClick={close}>
            {t("เก็บไว้")}
          </button>
          <button type="button" className="bad" onClick={() => (close(), onYes())}>
            {t("ยกเลิกข้อความ")}
          </button>
        </div>
      </div>
    </dialog>
  );
}
