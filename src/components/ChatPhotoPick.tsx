/** เลือกรูปจากเครื่องแล้วดูก่อนส่ง (ทุกห้องแชท · docs/CHAT-UI.md ข้อ 7) */
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { kcIcon } from "@/components/kc-icons.tsx";
import { t } from "@/lib/i18n.ts";

export const MAX_PICK = 10;

/** ดูก่อนส่ง: เอาออก เพิ่มรูป หรือเขียนข้อความได้ */
export function PickSheet({ files, onSend, onClose }: { files: File[]; onSend: (files: File[], text: string) => void; onClose: () => void }) {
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
