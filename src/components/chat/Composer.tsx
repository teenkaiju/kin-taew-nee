/** แถบพิมพ์ของห้องแชทออเดอร์ และตัวเลือกรูปที่แผง ＋ ใช้ร่วมกัน */
import { useRef, type ReactNode, type RefObject } from "react";
import type { OrderRoom } from "@/components/chat/useOrderRoom.ts";
import { ChatInput, SendButton } from "@/components/ChatRoomParts.tsx";
import { kcIcon } from "@/components/kc-icons.tsx";
import { t } from "@/lib/i18n.ts";

export type PhotoPicker = { photo: RefObject<HTMLInputElement | null>; camera: RefObject<HTMLInputElement | null> };
export const usePhotoPicker = (): PhotoPicker => ({ photo: useRef<HTMLInputElement>(null), camera: useRef<HTMLInputElement>(null) });

type PhotoActions = {
  /** เลือกรูปจากเครื่องแล้ว: ดูก่อนส่ง */
  onPick: (input: HTMLInputElement) => void;
  /** ถ่ายรูปแล้วส่งเลย (กล้องให้ดูรูปก่อนอยู่แล้ว) */
  onShoot: (f: File) => void;
};

function PhotoInputs({ picker, onPick, onShoot }: { picker: PhotoPicker } & PhotoActions) {
  const shot = (input: HTMLInputElement) => {
    const file = input.files?.[0];
    input.value = "";
    if (file) onShoot(file);
  };
  return (
    <>
      <input ref={picker.photo} type="file" accept="image/*" multiple hidden onChange={(e) => onPick(e.currentTarget)} />
      <input ref={picker.camera} type="file" accept="image/*" capture="environment" hidden onChange={(e) => shot(e.currentTarget)} />
    </>
  );
}

export function Composer({
  room,
  picker,
  menuOpen,
  onMenu,
  onFocus,
  onPick,
  onShoot,
  onSend,
  sticker,
}: PhotoActions & {
  room: OrderRoom;
  picker: PhotoPicker;
  /** แผง ＋ เปิดอยู่ */
  menuOpen: boolean;
  onMenu: () => void;
  onFocus: () => void;
  onSend: () => void;
  /** ปุ่มเปิดแผงสติกเกอร์ */
  sticker: ReactNode;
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
      <PhotoInputs picker={picker} onPick={onPick} onShoot={onShoot} />
      <ChatInput
        value={room.text}
        onChange={room.type}
        onSend={onSend}
        onFocus={onFocus}
        max={500}
        tail={sticker}
        placeholder={customer ? t("พิมพ์ข้อความถึงร้าน") : t("พิมพ์ข้อความถึงลูกค้า")}
      />
      <SendButton disabled={!room.text.trim()} />
    </form>
  );
}
