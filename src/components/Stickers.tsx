/** สติกเกอร์ปิ่นโตในแชท ใช้ทุกห้อง (#216 · docs/CHAT-UI.md ข้อ 9): รูปฝังมากับเว็บ · ปุ่มหน้ายิ้มในช่องพิมพ์เปิดแผงแทนแป้นพิมพ์ แตะแล้วส่งทันที */
import { useState } from "react";
import { isSticker, STICKERS, type StickerCode } from "../../shared/stickers.ts";
import { kcIcon } from "@/components/kc-icons.tsx";
import { t } from "@/lib/i18n.ts";

const FILES = import.meta.glob<string>("../assets/stickers/*.svg", { eager: true, import: "default", query: "?inline" });
const srcOf = (code: StickerCode) => FILES[`../assets/stickers/${code}.svg`];
const CODES = Object.keys(STICKERS) as StickerCode[];
export const stickerName = (code: StickerCode) => t("สติกเกอร์ {name}", { name: t(STICKERS[code]) });

/** รหัสที่เว็บรุ่นนี้รู้จัก · ไม่รู้จัก = ห้องแสดงชื่อเป็นข้อความธรรมดา */
export const stickerOf = (m: { kind?: string; sticker?: string }) => (m.kind === "sticker" && isSticker(m.sticker) ? m.sticker : undefined);

export const Sticker = ({ code, small }: { code: StickerCode; small?: boolean }) => (
  <img
    className={small ? "kc-sticker small" : "kc-sticker"}
    src={srcOf(code)}
    alt={stickerName(code)}
    width={small ? 32 : 116}
    height={small ? 35 : 127}
    draggable={false}
  />
);

const KEY = "ktn-stickers";
const RECENT_MAX = 8;
const recent = (): StickerCode[] => {
  try {
    return (JSON.parse(localStorage.getItem(KEY) ?? "[]") as unknown[]).filter(isSticker).slice(0, RECENT_MAX);
  } catch {
    return [];
  }
};
function remember(code: StickerCode) {
  try {
    localStorage.setItem(KEY, JSON.stringify([code, ...recent().filter((c) => c !== code)].slice(0, RECENT_MAX)));
  } catch {
    // เครื่องไม่ให้เก็บ: ไม่มีแถว "ใช้ล่าสุด" แต่ส่งได้ปกติ
  }
}

function Panel({ onPick }: { onPick: (code: StickerCode) => void }) {
  const [last, setLast] = useState(false);
  // จำไว้ตอนเปิดแผง: แตะแล้วปุ่มไม่สลับที่ใต้นิ้ว
  const [used] = useState(recent);
  const list = last ? used : CODES;
  const tab = (on: boolean, label: string, click: () => void) => (
    <button type="button" className={on ? "on" : ""} aria-pressed={on} onClick={click}>
      {label}
    </button>
  );
  return (
    <div className="kc-stickers" role="group" aria-label={t("สติกเกอร์")}>
      <div className="tabs">
        {tab(!last, t("ทั้งหมด"), () => setLast(false))}
        {tab(last, t("ใช้ล่าสุด"), () => setLast(true))}
      </div>
      {list.length ? (
        <div className="grid">
          {list.map((c) => (
            <button key={c} type="button" onClick={() => (remember(c), onPick(c))}>
              <Sticker code={c} />
            </button>
          ))}
        </div>
      ) : (
        <p className="kc-hint">{t("สติกเกอร์ที่ส่งจะขึ้นที่นี่")}</p>
      )}
    </div>
  );
}

/** ปุ่มและแผงของห้อง · button ใส่ใน ChatInput, panel วางใต้แถบพิมพ์ · onOpen = ปิดแผงอื่นของห้อง */
export function useStickers(onPick: (code: StickerCode) => void, onOpen?: () => void) {
  const [open, setOpen] = useState(false);
  const toggle = () => {
    // แผงมาแทนแป้นพิมพ์
    if (!open) (document.activeElement as HTMLElement | null)?.blur();
    if (!open) onOpen?.();
    setOpen(!open);
  };
  return {
    open,
    close: () => setOpen(false),
    button: (
      <button type="button" className={`kc-smile${open ? " on" : ""}`} aria-expanded={open} aria-label={open ? t("ปิดสติกเกอร์") : t("สติกเกอร์")} onClick={toggle}>
        {kcIcon("smile", 22)}
      </button>
    ),
    panel: open && <Panel onPick={onPick} />,
  };
}
