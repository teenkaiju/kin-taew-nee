/**
 * ห้องแชทของออเดอร์ (ใช้ทั้งลูกค้า ร้าน และคนส่ง) ตามแคนวาส "ระบบแชท" · ไฟล์นี้ประกอบส่วนต่าง ๆ เข้าด้วยกันเท่านั้น
 * - ข้อมูลและการส่ง: chat/useOrderRoom.ts · แถวในห้อง: chat/ChatRows.tsx · เนื้อหาแต่ละแบบ: chat/MessageBody.tsx
 * - แถบพิมพ์: chat/Composer.tsx · แผง ＋: chat/CustomerMenu.tsx (ลูกค้า) ShopChatMenu.tsx (ร้าน) · ข้อความด่วน: shared/chat-quick.ts (เซิร์ฟเวอร์เลือกให้) · สติกเกอร์: Stickers.tsx
 */
import { useEffect, useState, type ReactNode } from "react";
import { ChargeSheet } from "@/components/chat/ChargeSheet.tsx";
import { ChatRows, picOf } from "@/components/chat/ChatRows.tsx";
import { useOrderNotes } from "@/components/chat/OrderNoteSheet.tsx";
import { Composer, usePhotoPicker } from "@/components/chat/Composer.tsx";
import { CustomerSheetPanel, CustomerTiles, type CustomerSheet } from "@/components/chat/CustomerMenu.tsx";
import { satangText } from "@/components/chat/money.ts";
import { useStickers } from "@/components/Stickers.tsx";
import { ClosedRoom, EmptyRoom, OrderBar, RoomSkeleton } from "@/components/chat/RoomStates.tsx";
import type { ChatResp } from "@/components/chat/types.ts";
import { useOrderRoom } from "@/components/chat/useOrderRoom.ts";
import { useChatPhotos } from "@/components/ChatPhotos.tsx";
import { quoteWho } from "@/components/chat/MessageBody.tsx";
import { useStick } from "@/components/ChatRoomParts.tsx";
import { ShopChatMenu } from "@/components/ShopChatMenu.tsx";
import { useMessageActions, useUnsend } from "@/components/useMessageActions.tsx";
import { haptic } from "@/lib/haptics.ts";
import { t } from "@/lib/i18n.ts";

/** หน้าที่ครอบเรียก current() เพื่อเปิด "รูปในแชท" */
export type PhotosRef = { current: (() => void) | null };

export function ChatPanel({
  orderId,
  peerName,
  onSeen,
  shopId,
  fill = false,
  orderHref,
  onData,
  foot,
  bare = false,
  rider = false,
  photosRef,
}: {
  orderId: string;
  peerName: string;
  onSeen?: () => void;
  shopId?: string;
  /** เต็มพื้นที่ของหน้า (ห้องเต็มจอ) · ไม่ใส่ = กล่องแชทในการ์ดออเดอร์ */
  fill?: boolean;
  /** ลิงก์ "ดูออเดอร์" บนแถบออเดอร์ (ไม่ใส่ = ไม่มีปุ่ม) */
  orderHref?: string;
  /** ส่งข้อมูลที่โหลดได้ให้หน้าที่ครอบ (หัวห้องใช้ชื่อร้าน สถานะบล็อก) */
  onData?: (r: ChatResp) => void;
  /** ใต้ข้อความ เหนือแถบพิมพ์ (รายการอาหารบนจอกว้าง) */
  foot?: ReactNode;
  /** ไม่แสดงแถบออเดอร์บนสุด (หน้าที่ครอบบอกอยู่แล้ว) */
  bare?: boolean;
  /** คนส่งเปิดอยู่: เสนอเมนูแทนไม่ได้ (เป็นงานของหน้าร้าน) */
  rider?: boolean;
  /** ให้เมนูของหน้าที่ครอบเปิด "รูปในแชท" ได้ */
  photosRef?: PhotosRef;
}) {
  const room = useOrderRoom({ orderId, rider, onSeen, onData });
  const { me, order, msgs, open, busy, deletesAt } = room;
  const [menu, setMenu] = useState(false);
  const [sheet, setSheet] = useState<CustomerSheet | null>(null);
  const picker = usePhotoPicker();
  const stick = useStick(msgs === null ? undefined : (msgs.filter((m) => !m.mine).at(-1)?.id ?? ""), [
    msgs?.length,
    room.extras.length,
    room.pending.length,
    room.peerTyping,
    room.events.length,
  ]);

  const isCustomer = me === "customer";
  const closeMenus = () => {
    setMenu(false);
    setSheet(null);
  };
  const unsend = useUnsend(`/orders/${orderId}/messages`, isCustomer, room.load);
  /** ร้านเก็บเงินเพิ่ม: ข้อความ = หมายเหตุที่ใส่ไว้ให้ */
  const [charge, setCharge] = useState<string | null>(null);
  const notes = useOrderNotes({
    orderId,
    on: me === "shop" && !room.courier && !rider,
    reload: room.load,
    onCharge: room.canCharge ? setCharge : undefined,
  });
  const actions = useMessageActions({
    messages: msgs ?? [],
    pending: room.pending,
    drop: room.drop,
    who: (q) => quoteWho(q, me, peerName),
    open,
    onUnsend: unsend.ask,
    extra: notes.menu,
  });
  const say = (body: string, files?: File[]) => {
    setMenu(false);
    room.say(body, files, body ? actions.take() : undefined);
    stick.toEnd();
  };
  const stickers = useStickers((code) => {
    room.sendSticker(code, actions.take());
    stick.toEnd();
  }, closeMenus);
  const send = () => {
    const body = room.takeDraft();
    if (body) say(body);
  };
  const photos = useChatPhotos(
    (msgs ?? []).filter((m) => m.kind === "image").map((m) => picOf(m, room, peerName)),
    (files, body) => say(body, files),
    actions.photo
  );
  useEffect(() => {
    if (photosRef) photosRef.current = photos.showAll;
  });
  const pickPhoto = () => picker.photo.current?.click();
  const pickCamera = () => picker.camera.current?.click();

  return (
    <section ref={actions.root} className={`kc${fill ? " fill" : ""}`} aria-label={t("แชทกับ {name}", { name: peerName })}>
      {/* มีการ์ดออเดอร์ในห้องแล้ว ไม่ต้องมีแถบซ้ำด้านบน */}
      {!bare && !order?.placed_at && <OrderBar room={room} href={orderHref} />}
      {!room.online && (
        <div className="kc-offline" role="status">
          {t("ไม่มีอินเทอร์เน็ต · ข้อความจะส่งเมื่อกลับมาออนไลน์")}
        </div>
      )}
      <div className="kc-list" ref={stick.ref} role="log" aria-live="polite" {...actions.bind}>
        {msgs === null && <RoomSkeleton />}
        {msgs?.length === 0 && !room.pending.length && !room.events.length && <EmptyRoom room={room} />}
        <ChatRows room={room} peerName={peerName} onPhoto={photos.open} actions={actions} onNote={notes.edit} />
      </div>
      {stick.jump}
      {foot}
      {room.error && (
        <p className="kc-err" role="alert">
          {room.error}
        </p>
      )}
      {/* การ์ดออเดอร์บอกยอดใหม่แล้ว */}
      {isCustomer && order && !order.placed_at && order.new_total !== order.total && (
        <div className="kc-total">{t("ยอดรวมใหม่หลังเพิ่มเมนู {0} → {1}", { 0: satangText(order.total), 1: satangText(order.new_total) })}</div>
      )}
      {open && isCustomer && sheet && <CustomerSheetPanel room={room} sheet={sheet} shopId={shopId} onClose={() => setSheet(null)} onSent={closeMenus} />}
      {open && isCustomer && menu && !sheet && (
        <CustomerTiles room={room} shopId={shopId} onPhoto={pickPhoto} onCamera={pickCamera} onSheet={setSheet} onSent={closeMenus} />
      )}
      {open && me === "shop" && menu && (
        <ShopChatMenu
          orderId={orderId}
          status={order?.status ?? ""}
          quick={room.courier ? room.quickNow : (room.ownQuick ?? room.quickNow)}
          rider={room.courier}
          shop={room.shop}
          busy={busy}
          onPhoto={pickPhoto}
          onCamera={pickCamera}
          onCharge={room.canCharge ? () => (closeMenus(), setCharge("")) : undefined}
          onText={(q) => say(q)}
          onCard={(json) => room.post("messages", json, closeMenus)}
          onSent={() => {
            haptic("success");
            closeMenus();
            room.load();
          }}
          onError={room.setError}
        />
      )}
      {open && !!deletesAt && (
        <p className="kc-left">{t("ออเดอร์จบแล้ว คุยต่อได้อีก {0} ชม. แล้วแชทนี้ลบเอง", { 0: Math.max(1, Math.ceil((deletesAt - Date.now() / 1000) / 3600)) })}</p>
      )}
      {open && !!room.quickNow.length && !sheet && !menu && !stickers.open && !room.text && (
        <div className="kc-quick" role="group" aria-label={t("ข้อความด่วน")}>
          {room.quickNow.map((q) => (
            <button key={q} type="button" onClick={() => say(q)}>
              {t(q)}
            </button>
          ))}
        </div>
      )}
      {!open && me && <ClosedRoom room={room} />}
      {actions.bar}
      {open && me && (
        <Composer
          room={room}
          picker={picker}
          menuOpen={menu || !!sheet}
          onMenu={() => {
            stickers.close();
            if (menu || sheet) closeMenus();
            else setMenu(true);
          }}
          onFocus={() => {
            setMenu(false);
            stickers.close();
          }}
          sticker={stickers.button}
          onPick={photos.pick}
          onShoot={(f) => say("", [f])}
          onSend={send}
        />
      )}
      {open && me && stickers.panel}
      {photos.layer}
      {actions.layer}
      {unsend.layer}
      {notes.layer(actions.reply)}
      {charge !== null && order && (
        <ChargeSheet orderId={orderId} who={peerName} code={order.code} note={charge} onSent={() => void room.load()} onClose={() => setCharge(null)} />
      )}
    </section>
  );
}
