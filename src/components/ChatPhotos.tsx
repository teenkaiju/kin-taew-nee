/**
 * รูปในแชททุกห้อง (แคนวาส "รูปในแชท" 30 ธ.ค. 2569 · docs/CHAT-UI.md ข้อ 7)
 * ในห้องเป็นรูปเล็ก · แตะแล้วเปิดรูปเต็มและเลื่อนดูทุกรูปในห้องได้ · เลือกส่งได้ครั้งละ 10 รูป
 * สลิปไม่อยู่ในนี้ เปิดทีละใบด้วย PhotoButton (PhotoViewer.tsx)
 */
import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { dayLabel } from "@/components/ChatBits.tsx";
import { kcIcon } from "@/components/kc-icons.tsx";
import { timeTH } from "@/lib/api.ts";
import { t } from "@/lib/i18n.ts";
import { fitBox } from "@/lib/photo-groups.ts";
import type { OutItem } from "@/lib/outbox-core.ts";
import { savePhoto } from "@/components/PhotoViewer.tsx";

export type Pic = {
  id: string;
  /** ที่อยู่รูปเต็ม (ต่อ ?s=1 = รูปเล็ก) */
  src: string;
  who: string;
  at: number;
  w?: number;
  h?: number;
  /** กำลังส่ง: รูปในเครื่อง */
  local?: boolean;
  state?: "wait" | "sending" | "failed";
};
export const MAX_PICK = 10;
const small = (p: Pic) => (p.local ? p.src : `${p.src}?s=1`);

/** รูปในกล่องรอส่ง → ช่องในแถว */
export const waiting = (p: OutItem): Pic => ({
  id: p.state === "failed" ? p.key : (p.id ?? p.key),
  src: p.preview!,
  who: t("คุณ"),
  at: p.at,
  local: true,
  state: p.state === "failed" ? "failed" : p.state === "sending" && p.tries ? "sending" : "wait",
});

/** ใต้แถวรูปที่กำลังส่ง */
export function PhotoNote({ items, onDrop }: { items: OutItem[]; onDrop?: (key: string) => void }) {
  const failed = items.filter((p) => p.state === "failed");
  if (failed.length)
    return (
      <span className="kc-fail" role="alert">
        <span>{failed[0].error ? t(failed[0].error) : t("ส่งไม่ไป {0} รูป แตะเพื่อส่งใหม่", { 0: failed.length })}</span>
        <button type="button" onClick={() => failed.forEach((p) => onDrop?.(p.key))}>
          {t("ลบ")}
        </button>
      </span>
    );
  return (
    <span className="kc-meta" role="status">
      {typeof navigator !== "undefined" && !navigator.onLine ? t("รอเน็ต จะส่งให้เอง") : t("กำลังส่ง {0} รูป", { 0: items.length })}
    </span>
  );
}

/** รูปหนึ่งช่องในแถว */
function Tile({ p, more, size, onClick }: { p: Pic; more: number; size?: { w: number; h: number }; onClick: () => void }) {
  const [state, setState] = useState<"load" | "ok" | "fail">("load");
  const [n, setN] = useState(0);
  const src = small(p);
  const failed = p.state === "failed";
  return (
    <button
      type="button"
      className={`kc-pic${state === "load" ? " load" : ""}`}
      style={size ? { width: size.w, height: size.h } : undefined}
      aria-label={
        failed
          ? t("ส่งไม่สำเร็จ แตะเพื่อส่งใหม่")
          : p.state
            ? t("รูปที่กำลังส่ง")
            : state === "fail"
              ? t("โหลดรูปไม่ได้ แตะเพื่อลองใหม่")
              : more
                ? t("เปิดรูปในแชท อีก {0} รูป", { 0: more })
                : t("เปิดรูปในแชท")
      }
      onClick={() => (state === "fail" && !p.local ? (setState("load"), setN(n + 1)) : p.state && !failed ? undefined : onClick())}
    >
      {state === "fail" ? (
        <span className="veil gone">{kcIcon("again", 20)}</span>
      ) : (
        <img key={n} src={n ? `${src}&r=${n}` : src} alt="" onLoad={() => setState("ok")} onError={() => setState("fail")} />
      )}
      {failed ? (
        <span className="veil">
          {kcIcon("again", 22)}
          {t("ส่งใหม่")}
        </span>
      ) : p.state ? (
        <span className="veil dim">{p.state === "sending" && <i className="spin" />}</span>
      ) : (
        more > 0 && <span className="veil big">+{more}</span>
      )}
    </button>
  );
}

/** แถวรูป: รูปเดียวไม่ตัด · หลายรูปเป็นช่อง 84 แถวเดียว ไม่เกิน 3 ช่อง */
export function PhotoRow({ pics, onOpen, onRetry }: { pics: Pic[]; onOpen: (id: string) => void; onRetry?: (id: string) => void }) {
  const act = (p: Pic) => (p.state === "failed" ? onRetry?.(p.id) : onOpen(p.id));
  if (pics.length === 1) {
    const p = pics[0];
    return (
      <div className="kc-pics one">
        <Tile key={p.id} p={p} more={0} size={p.w && p.h ? fitBox(p.w, p.h) : undefined} onClick={() => act(p)} />
      </div>
    );
  }
  // รูปที่ส่งไม่ไปต้องเห็นเสมอ ไม่ซ่อนใน +n
  const shown = [...pics.filter((p) => p.state === "failed"), ...pics.filter((p) => p.state !== "failed")].slice(0, 3);
  const tiles = pics.filter((p) => shown.includes(p));
  const left = pics.length - tiles.length;
  return (
    <div className="kc-pics">
      {tiles.map((p, i) => (
        <Tile key={p.id} p={p} more={left && i === 2 ? left + 1 : 0} onClick={() => act(p)} />
      ))}
    </div>
  );
}

/** รูปหนึ่งหน้าในตัวดูรูป: กางนิ้วหรือแตะสองครั้ง = ซูม · ปัดลง = ปิด */
function Slide({
  p,
  near,
  onZoom,
  onPull,
  onClose,
}: {
  p: Pic;
  near: boolean;
  onZoom: (on: boolean) => void;
  onPull: (y: number) => void;
  onClose: () => void;
}) {
  const [z, setZ] = useState({ s: 1, x: 0, y: 0 });
  const [fail, setFail] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const on = useRef(new Map<number, { x: number; y: number }>());
  const start = useRef({ d: 0, s: 1, x: 0, y: 0, px: 0, py: 0, moved: false });
  const tap = useRef(0);
  const pull = useRef(0);
  /** แตะสองครั้งบนจอสัมผัสยิง dblclick มาด้วย: นับเฉพาะเมาส์ */
  const mouse = useRef(false);
  const zoomed = z.s > 1;
  useEffect(() => onZoom(zoomed), [zoomed]);
  useEffect(() => {
    if (!near) setZ({ s: 1, x: 0, y: 0 });
  }, [near]);
  const clamp = (s: number, x: number, y: number) => {
    const r = box.current!.getBoundingClientRect();
    const mx = ((s - 1) * r.width) / 2;
    const my = ((s - 1) * r.height) / 2;
    return { s, x: Math.max(-mx, Math.min(mx, x)), y: Math.max(-my, Math.min(my, y)) };
  };
  const toggle = () => setZ((v) => (v.s > 1 ? { s: 1, x: 0, y: 0 } : { s: 2.5, x: 0, y: 0 }));
  const gap = () => {
    const [a, b] = [...on.current.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  };
  function down(e: PointerEvent) {
    mouse.current = e.pointerType === "mouse";
    on.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    start.current = { d: on.current.size === 2 ? gap() : 0, ...z, px: e.clientX, py: e.clientY, moved: on.current.size > 1 };
    if (zoomed || on.current.size === 2) box.current?.setPointerCapture(e.pointerId);
  }
  function move(e: PointerEvent) {
    if (!on.current.has(e.pointerId)) return;
    on.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const st = start.current;
    const [dx, dy] = [e.clientX - st.px, e.clientY - st.py];
    if (Math.hypot(dx, dy) > 8) st.moved = true;
    if (on.current.size === 2 && st.d) return setZ(clamp(Math.max(1, Math.min(4, (st.s * gap()) / st.d)), st.x, st.y));
    if (zoomed) return setZ(clamp(st.s, st.x + dx, st.y + dy));
    if (e.pointerType !== "mouse" && dy > 0 && dy > Math.abs(dx)) onPull((pull.current = dy));
  }
  function up(e: PointerEvent, ok: boolean) {
    on.current.delete(e.pointerId);
    const y = pull.current;
    pull.current = 0;
    onPull(0);
    if (ok && y > 110) return onClose();
    if (!ok || start.current.moved || e.pointerType === "mouse") return;
    const now = Date.now();
    if (now - tap.current < 300) toggle();
    tap.current = now - tap.current < 300 ? 0 : now;
  }
  return (
    <div
      ref={box}
      className={`kc-slide${zoomed ? " zoomed" : ""}`}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={(e) => up(e, true)}
      onPointerCancel={(e) => up(e, false)}
      onDoubleClick={() => mouse.current && toggle()}
    >
      {fail ? (
        <span className="kc-gone">{t("โหลดรูปไม่ได้")}</span>
      ) : (
        <img
          src={near ? p.src : small(p)}
          alt={t("รูปจาก {name}", { name: p.who })}
          draggable={false}
          style={{ backgroundImage: `url("${small(p)}")`, transform: zoomed ? `translate(${z.x}px, ${z.y}px) scale(${z.s})` : undefined }}
          onLoad={(e) => near && (e.currentTarget.style.backgroundImage = "none")}
          onError={() => near && setFail(true)}
        />
      )}
    </div>
  );
}

/** ดูรูปเต็มจอในหน้าเดิม เลื่อนได้ทุกรูปในห้อง */
function Gallery({ pics, first, onClose }: { pics: Pic[]; first: string; onClose: () => void }) {
  // จำรายการตอนเปิด: มีรูปใหม่เข้ามาระหว่างดู เลขและตำแหน่งไม่กระโดด
  const [list] = useState(pics);
  const [at, setAt] = useState(() =>
    Math.max(
      0,
      list.findIndex((p) => p.id === first)
    )
  );
  const [zoomed, setZoomed] = useState(false);
  const [pull, setPull] = useState(0);
  const [msg, setMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const box = useRef<HTMLDialogElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const strip = useRef<HTMLDivElement>(null);
  const p = list[at];
  useLayoutEffect(() => {
    box.current?.showModal();
    const el = track.current;
    if (el) el.scrollLeft = at * el.clientWidth;
    // หมุนจอหรือย่อหน้าต่าง: อยู่รูปเดิม
    const size = new ResizeObserver(() => el && (el.scrollLeft = now.current * el.clientWidth));
    if (el) size.observe(el);
    return () => size.disconnect();
  }, []);
  const now = useRef(at);
  now.current = at;
  useEffect(() => {
    setMsg(null);
    (strip.current?.children[at] as HTMLElement | undefined)?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [at]);
  function go(i: number) {
    const el = track.current;
    if (!el || i < 0 || i >= list.length) return;
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches || Math.abs(i - at) > 1;
    el.scrollTo({ left: i * el.clientWidth, behavior: calm ? "auto" : "smooth" });
  }
  async function save() {
    setSaving(true);
    setMsg(await savePhoto(p.src, p.at));
    setSaving(false);
  }
  return (
    <dialog
      ref={box}
      className="kc-gallery"
      aria-label={t("รูปในแชท")}
      onClose={onClose}
      style={pull ? { background: `rgb(0 0 0 / ${Math.max(0.35, 1 - pull / 400)})` } : undefined}
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft") go(at - 1);
        else if (e.key === "ArrowRight") go(at + 1);
        else return;
        e.preventDefault();
      }}
    >
      <header>
        <button type="button" className="kc-g-btn" aria-label={t("ปิด")} onClick={() => box.current?.close()}>
          {kcIcon("close", 22)}
        </button>
        <span className="tx">
          <strong>{p.who}</strong>
          <small>
            {dayLabel(p.at)} {timeTH(p.at)}
          </small>
        </span>
        {list.length > 1 && (
          <span className="n" aria-live="polite">
            {at + 1} / {list.length}
          </span>
        )}
      </header>
      <div
        ref={track}
        className={`kc-track${zoomed ? " hold" : ""}`}
        style={pull ? { transform: `translateY(${pull}px)` } : undefined}
        onScroll={(e) => {
          const el = e.currentTarget;
          const i = Math.round(el.scrollLeft / Math.max(1, el.clientWidth));
          if (list[i] && i !== at) setAt(i);
        }}
      >
        {list.map((x, i) => (
          <Slide
            key={x.id}
            p={x}
            near={Math.abs(i - at) <= 1}
            onZoom={(on) => i === now.current && setZoomed(on)}
            onPull={setPull}
            onClose={() => box.current?.close()}
          />
        ))}
      </div>
      {at > 0 && (
        <button type="button" className="kc-g-btn nav prev" aria-label={t("รูปก่อนหน้า")} onClick={() => go(at - 1)}>
          {kcIcon("back", 24)}
        </button>
      )}
      {at < list.length - 1 && (
        <button type="button" className="kc-g-btn nav next" aria-label={t("รูปถัดไป")} onClick={() => go(at + 1)}>
          {kcIcon("next", 24)}
        </button>
      )}
      <footer>
        {list.length > 1 && (
          <div className="kc-strip" ref={strip}>
            {list.map((x, i) => (
              <button key={x.id} type="button" aria-label={t("รูปที่ {0}", { 0: i + 1 })} aria-current={i === at ? "true" : undefined} onClick={() => go(i)}>
                <img src={small(x)} alt="" loading="lazy" />
              </button>
            ))}
          </div>
        )}
        <button type="button" className="kc-g-save" disabled={saving} onClick={save}>
          {saving ? t("กำลังบันทึก…") : (msg ?? t("บันทึกรูป"))}
        </button>
      </footer>
    </dialog>
  );
}

/** รูปทั้งหมดในห้อง */
function PhotoGrid({ pics, onOpen, onClose }: { pics: Pic[]; onOpen: (id: string) => void; onClose: () => void }) {
  const box = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => box.current?.showModal(), []);
  const days: { day: string; pics: Pic[] }[] = [];
  for (const p of pics) {
    const day = dayLabel(p.at);
    if (days.at(-1)?.day === day) days.at(-1)!.pics.push(p);
    else days.push({ day, pics: [p] });
  }
  return (
    <dialog ref={box} className="kc-allpics" aria-label={t("รูปในแชท")} onClose={onClose}>
      <header>
        <button type="button" className="kc-icon-btn" aria-label={t("ย้อนกลับ")} onClick={() => box.current?.close()}>
          {kcIcon("back", 24)}
        </button>
        <strong>{t("รูปในแชท")}</strong>
      </header>
      <div className="in">
        {!pics.length && <p className="kc-empty">{t("ยังไม่มีรูป")}</p>}
        {days.map((d) => (
          <section key={d.day}>
            <h2>{d.day}</h2>
            <div className="grid">
              {d.pics.map((p) => (
                <Tile key={p.id} p={p} more={0} onClick={() => onOpen(p.id)} />
              ))}
            </div>
          </section>
        ))}
      </div>
    </dialog>
  );
}

/** ดูก่อนส่ง: เอาออก เพิ่มรูป หรือเขียนข้อความได้ */
function PickSheet({ files, onSend, onClose }: { files: File[]; onSend: (files: File[], text: string) => void; onClose: () => void }) {
  const [list, setList] = useState(() => files.slice(0, MAX_PICK).map((file) => ({ file, url: URL.createObjectURL(file) })));
  const [over, setOver] = useState(files.length > MAX_PICK);
  const [at, setAt] = useState(0);
  const [text, setText] = useState("");
  const box = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const urls = useRef(list.map((x) => x.url));
  useLayoutEffect(() => box.current?.showModal(), []);
  useEffect(() => () => urls.current.forEach((u) => URL.revokeObjectURL(u)), []);
  function add(more: File[]) {
    setOver(list.length + more.length > MAX_PICK);
    const next = more.slice(0, MAX_PICK - list.length).map((file) => ({ file, url: URL.createObjectURL(file) }));
    urls.current.push(...next.map((x) => x.url));
    setList([...list, ...next]);
  }
  function drop(i: number) {
    const next = list.filter((_, k) => k !== i);
    if (!next.length) return box.current?.close();
    setOver(false);
    setList(next);
    setAt(Math.min(at > i ? at - 1 : at, next.length - 1));
  }
  return (
    <dialog ref={box} className="kc-pick" aria-label={t("ส่ง {0} รูป", { 0: list.length })} onClose={onClose}>
      <header>
        <button type="button" className="kc-icon-btn" aria-label={t("ปิด")} onClick={() => box.current?.close()}>
          {kcIcon("close", 22)}
        </button>
        <strong>{t("ส่ง {0} รูป", { 0: list.length })}</strong>
      </header>
      <div className="big">
        <img src={list[at].url} alt={t("รูปที่ {0}", { 0: at + 1 })} />
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSend(
            list.map((x) => x.file),
            text.trim()
          );
          box.current?.close();
        }}
      >
        <div className="kc-picked">
          {list.map((x, i) => (
            <span key={x.url} className={i === at ? "on" : ""}>
              <button type="button" aria-label={t("รูปที่ {0}", { 0: i + 1 })} onClick={() => setAt(i)}>
                <img src={x.url} alt="" />
              </button>
              <button type="button" className="x" aria-label={t("เอารูปที่ {0} ออก", { 0: i + 1 })} onClick={() => drop(i)}>
                {kcIcon("close", 13)}
              </button>
            </span>
          ))}
          {list.length < MAX_PICK && (
            <button type="button" className="add" aria-label={t("เพิ่มรูป")} onClick={() => input.current?.click()}>
              {kcIcon("plus", 22)}
            </button>
          )}
        </div>
        {over && (
          <span className="kc-pick-note" role="status">
            {t("ส่งได้ครั้งละ {0} รูป", { 0: MAX_PICK })}
          </span>
        )}
        <input
          ref={input}
          type="file"
          accept="image/*"
          multiple
          hidden
          onChange={(e) => (add([...(e.currentTarget.files ?? [])]), (e.currentTarget.value = ""))}
        />
        <div className="row">
          <input value={text} maxLength={500} onChange={(e) => setText(e.currentTarget.value)} placeholder={t("เขียนข้อความ")} aria-label={t("เขียนข้อความ")} />
          <button type="submit" className="kc-btn primary">
            {t("ส่ง")}
          </button>
        </div>
      </form>
    </dialog>
  );
}

/** ใช้ในห้องแชท: เปิดรูป ดูทั้งหมด และเลือกก่อนส่ง · layer = วางไว้ท้ายห้อง */
export function useChatPhotos(all: Pic[], onSend?: (files: File[], text: string) => void) {
  const [view, setView] = useState<{ pics: Pic[]; id: string } | null>(null);
  const [grid, setGrid] = useState(false);
  const [files, setFiles] = useState<File[] | null>(null);
  const layer: ReactNode = (
    <>
      {grid && <PhotoGrid pics={all} onOpen={(id) => setView({ pics: all, id })} onClose={() => setGrid(false)} />}
      {view && <Gallery pics={view.pics} first={view.id} onClose={() => setView(null)} />}
      {files && onSend && <PickSheet files={files} onSend={onSend} onClose={() => setFiles(null)} />}
    </>
  );
  return {
    layer,
    open: (id: string) => setView({ pics: all, id }),
    showAll: () => setGrid(true),
    /** เลือกรูปจากเครื่องแล้ว: ดูก่อนส่ง */
    pick(input: HTMLInputElement) {
      const picked = [...(input.files ?? [])].filter((f) => f.type.startsWith("image/") || !f.type);
      input.value = "";
      if (picked.length) setFiles(picked);
    },
  };
}
