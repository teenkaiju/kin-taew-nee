/** แผ่นถามก่อนทำเรื่องที่ย้อนไม่ได้ในห้องแชท · มือถืออยู่ล่างจอ จอกว้างอยู่กลาง (.kc-ask ใน chat-menu.css) */
import { useId, useLayoutEffect, useRef } from "react";
import { createPortal } from "react-dom";

export function AskSheet({
  title,
  note,
  yes,
  no,
  stack = false,
  calm = false,
  onYes,
  onClose,
}: {
  title: string;
  note: string;
  /** ปุ่มที่ทำจริง (ตัวหนังสือแดง) */
  yes: string;
  no: string;
  /** ปุ่มเรียงลงมา ปุ่มถอยเป็นปุ่มหลัก */
  stack?: boolean;
  /** ปุ่มที่ทำจริงไม่ใช่เรื่องอันตราย (ไม่แดง) */
  calm?: boolean;
  onYes: () => void;
  onClose: () => void;
}) {
  const box = useRef<HTMLDialogElement>(null);
  const id = useId();
  useLayoutEffect(() => box.current?.showModal(), []);
  const close = () => box.current?.close();
  const back = (
    <button key="no" type="button" className={stack ? "main" : undefined} onClick={close}>
      {no}
    </button>
  );
  const go = (
    <button key="yes" type="button" className={calm ? "calm" : "bad"} onClick={() => (close(), onYes())}>
      {yes}
    </button>
  );
  // อยู่นอกกล่องข้อความ: กดค้างในแผ่นนี้ต้องไม่เปิดเมนูของข้อความ
  return createPortal(
    <dialog ref={box} className="kc-ask" aria-labelledby={id} onClose={onClose} onClick={(e) => e.target === box.current && close()}>
      <div className="in">
        <h2 id={id}>{title}</h2>
        <p>{note}</p>
        <div className={stack ? "col" : "two"}>{stack ? [go, back] : [back, go]}</div>
      </div>
    </dialog>,
    document.body
  );
}
