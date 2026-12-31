/** แถบพิมพ์ของห้องแชทออเดอร์ และตัวเลือกรูปที่แผง ＋ ใช้ร่วมกัน */
import { useRef, type RefObject } from "react";
import type { OrderRoom } from "@/components/chat/useOrderRoom.ts";
import { ChatInput, SendButton } from "@/components/ChatRoomParts.tsx";
import { kcIcon } from "@/components/kc-icons.tsx";
import { t } from "@/lib/i18n.ts";

export type PhotoPicker = { photo: RefObject<HTMLInputElement | null>; camera: RefObject<HTMLInputElement | null> };
export const usePhotoPicker = (): PhotoPicker => ({ photo: useRef<HTMLInputElement>(null), camera: useRef<HTMLInputElement>(null) });

function PhotoInputs({ picker, onFile }: { picker: PhotoPicker; onFile: (f: File) => void }) {
  const picked = (input: HTMLInputElement) => {
    const file = input.files?.[0];
    input.value = "";
    if (file) onFile(file);
  };
  return (
    <>
      <input ref={picker.photo} type="file" accept="image/*" hidden onChange={(e) => picked(e.currentTarget)} />
      <input ref={picker.camera} type="file" accept="image/*" capture="environment" hidden onChange={(e) => picked(e.currentTarget)} />
    </>
  );
}

export function Composer({
  room,
  picker,
  menuOpen,
  onMenu,
  onFocus,
  onFile,
  onSend,
}: {
  room: OrderRoom;
  picker: PhotoPicker;
  /** แผง ＋ เปิดอยู่ */
  menuOpen: boolean;
  onMenu: () => void;
  onFocus: () => void;
  onFile: (f: File) => void;
  onSend: () => void;
}) {
  const customer = room.me === "customer";
  const openLabel = customer ? t("แนบรูป ออเดอร์ ขอเพิ่มเมนู หรือจุดรับของ") : t("เปิดแผงเมนูแชทลูกค้า");
  const closeLabel = customer ? t("ปิดแผงแนบ") : t("ปิดแผงเมนู");
  return (
    <form
      className="kc-form"
      onSubmit={(e) => {
        e.preventDefault();
        onSend();
      }}
    >
      <button
        type="button"
        className={`kc-round${menuOpen ? " on" : ""}`}
        aria-expanded={menuOpen}
        aria-label={menuOpen ? closeLabel : openLabel}
        onClick={onMenu}
      >
        {kcIcon("plus", 22)}
      </button>
      <PhotoInputs picker={picker} onFile={onFile} />
      <ChatInput
        value={room.text}
        onChange={room.type}
        onSend={onSend}
        onFocus={onFocus}
        max={500}
        placeholder={customer ? t("พิมพ์ข้อความถึงร้าน") : t("พิมพ์ข้อความถึงลูกค้า")}
      />
      <SendButton disabled={!room.text.trim()} />
    </form>
  );
}
