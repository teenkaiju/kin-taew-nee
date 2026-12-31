/**
 * ห้องแชทเต็มจอของลูกค้า (/chat/:orderId) ตามแคนวาส "ระบบแชท"
 * หัว: ย้อนกลับ · ชื่อร้าน · ⋯ (ดูออเดอร์ · ปิดเสียงแจ้งเตือน · รายงานข้อความ · บล็อก/เลิกบล็อกร้าน) — เนื้อหาห้องใช้ ChatPanel ร่วมกับฝั่งร้าน
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { api, STATUS_TH } from "@/lib/api.ts";
import { Link, navigate } from "@/app/router.tsx";
import { useSession } from "@/app/session.tsx";
import { ChatPanel } from "@/components/ChatPanel.tsx";
import { kcIcon } from "@/components/kc-icons.tsx";
import type { ChatResp } from "@/components/chat/types.ts";
import { toast } from "@/lib/motion.tsx";
import { t } from "@/lib/i18n.ts";
import { useWide } from "@/lib/use-wide.ts";
import { PhIcon } from "@/features/customer/phone/kit.tsx";
import { useReplySound } from "@/lib/reply-sound.ts";
import { useNeedLogin } from "@/lib/need-login.ts";
import { initialOf } from "@/lib/initial.ts";

/** เหตุผลรายงาน (เหมือนแอป iOS) */
export const REASONS = ["ข้อความหยาบคายหรือคุกคาม", "สแปมหรือโฆษณา", "หลอกลวงหรือขอเงินนอกระบบ", "อื่น ๆ"];
type Menu = null | "menu" | "report" | "block" | "delete";

export default function ChatRoomPage({ orderId }: { orderId: string }) {
  const { me } = useSession();
  const [info, setInfo] = useState<ChatResp | null>(null);
  const [menu, setMenu] = useState<Menu>(null);
  const [reason, setReason] = useState(REASONS[0]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  // เปลี่ยนค่า = โหลดห้องใหม่ (หลังบล็อก/เลิกบล็อก ข้อความของร้านซ่อนหรือกลับมา)
  const [round, setRound] = useState(0);
  const wide = useWide();
  const [phone, setPhone] = useState("");
  // มือถือมีปุ่มโทรบนหัว: เบอร์ร้านอยู่ในออเดอร์ ไม่ได้มากับแชท
  useEffect(() => {
    if (wide || !me?.user) return;
    api<{ shop: { phone: string | null } }>(`/orders/${orderId}`)
      .then((d) => setPhone((d.shop.phone ?? "").replace(/[^\d+]/g, "")))
      .catch(() => {});
  }, [wide, me?.user?.id, orderId]);

  useNeedLogin(`/chat/${orderId}`);
  const heard = useReplySound(orderId);
  const onData = useCallback((r: ChatResp) => (heard(r), setInfo(r)), [heard]);

  const photosRef = useRef<(() => void) | null>(null);
  const back = () => (history.length > 1 ? history.back() : navigate("/chats"));
  const shop = info?.shop;
  const close = () => {
    setMenu(null);
    setErr(null);
  };

  /** ปิด/เปิดเสียงแจ้งเตือนแชทนี้ (ยังเห็นในกล่องแจ้งเตือน แต่ไม่เด้ง) */
  async function mute(muted: boolean) {
    setBusy(true);
    setErr(null);
    try {
      await api(`/orders/${orderId}/chat/mute`, { method: "POST", json: { muted } });
      setInfo((i) => (i ? { ...i, muted } : i));
      close();
      toast(muted ? t("ปิดเสียงแจ้งเตือนแชทนี้แล้ว") : t("เปิดเสียงแจ้งเตือนแชทนี้แล้ว"));
    } catch (e: any) {
      setErr(t(e.message));
    } finally {
      setBusy(false);
    }
  }

  async function run(fn: () => Promise<unknown>, done: string) {
    setBusy(true);
    setErr(null);
    try {
      await fn();
      close();
      toast(t(done));
      setRound((n) => n + 1);
    } catch (e: any) {
      setErr(t(e.message));
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    setBusy(true);
    setErr(null);
    try {
      await api(`/orders/${orderId}/chat`, { method: "DELETE" });
      toast(t("ลบแชทแล้ว"));
      navigate("/chats", true);
    } catch (e: any) {
      setErr(t(e.message));
      setBusy(false);
    }
  }

  if (!me?.user) return <div className="kc-page" />;

  return (
    <div className={`kc-page${wide ? "" : " ph-room"}`}>
      <header className="kc-head">
        <button type="button" className="kc-icon-btn" onClick={back} aria-label={t("ย้อนกลับ")}>
          {kcIcon("back", 24)}
        </button>
        <span className="kc-av" aria-hidden="true">
          {initialOf(shop?.name, "·")}
        </span>
        <div className="kc-head-txt">
          <h1>{shop?.name ?? t("แชท")}</h1>
          <span>
            {info?.order ? `${t("ออเดอร์ #{code}", { code: info.order.code })} · ${STATUS_TH[info.order.status] ?? info.order.status}` : " "}
            {info?.muted ? ` · ${t("ปิดเสียงอยู่")}` : ""}
          </span>
        </div>
        {phone && (
          <a className="kc-icon-btn kc-call" href={`tel:${phone}`} aria-label={t("โทรหาร้าน")}>
            <PhIcon name="phone" size={20} />
          </a>
        )}
        <button type="button" className="kc-icon-btn" onClick={() => setMenu("menu")} aria-label={t("ตัวเลือกแชท")} aria-haspopup="dialog">
          {kcIcon("more", 24)}
        </button>
      </header>
      {info?.blocked && (
        <div className="kc-sys" role="status">
          {t("คุณบล็อกร้านนี้อยู่ จึงไม่เห็นข้อความของร้าน")}
        </div>
      )}
      <ChatPanel
        key={round}
        orderId={orderId}
        peerName={shop?.name ?? ""}
        shopId={shop?.id}
        fill
        orderHref={`/o/${orderId}`}
        onData={onData}
        photosRef={photosRef}
      />

      {menu && (
        <div className="kc-scrim" onClick={close}>
          <div className="kc-menu" role="dialog" aria-modal="true" aria-label={t("ตัวเลือกแชท")} onClick={(e) => e.stopPropagation()}>
            <span className="kc-menu-grab" aria-hidden="true" />
            {menu === "menu" && (
              <>
                <Link href={`/o/${orderId}`} className="kc-menu-row">
                  {kcIcon("receipt")}
                  <span>{info?.order ? t("ดูออเดอร์ #{code}", { code: info.order.code }) : t("ดูออเดอร์")}</span>
                </Link>
                <button type="button" className="kc-menu-row" onClick={() => (close(), photosRef.current?.())}>
                  {kcIcon("photo")}
                  <span>{t("รูปในแชท")}</span>
                </button>
                {info?.open && (
                  <button type="button" className="kc-menu-row" disabled={busy} onClick={() => mute(!info.muted)}>
                    {kcIcon(info.muted ? "bell" : "bellOff")}
                    <span>
                      {info.muted ? t("เปิดเสียงแจ้งเตือนแชทนี้") : t("ปิดเสียงแจ้งเตือนแชทนี้")}
                      <small>{info.muted ? t("ข้อความใหม่จะเด้งแจ้งเตือนอีกครั้ง") : t("ยังเห็นข้อความใหม่ในกล่องแจ้งเตือน แต่ไม่เด้ง")}</small>
                    </span>
                  </button>
                )}
                <button type="button" className="kc-menu-row" onClick={() => setMenu("report")}>
                  {kcIcon("flag")}
                  <span>
                    {t("รายงานข้อความ")}
                    <small>{t("ส่งให้ทีมงานตรวจ ร้านไม่เห็นว่าใครรายงาน")}</small>
                  </span>
                </button>
                <button type="button" className="kc-menu-row bad" onClick={() => setMenu("delete")}>
                  {kcIcon("trash")}
                  <span>
                    {t("ลบแชท")}
                    <small>{t("หายจากฝั่งคุณเท่านั้น ร้านยังเห็นข้อความเดิม")}</small>
                  </span>
                </button>
                {shop &&
                  (info?.blocked ? (
                    <button
                      type="button"
                      className="kc-menu-row"
                      disabled={busy}
                      onClick={() => run(() => api(`/shops/${shop.id}/block`, { method: "DELETE" }), "เลิกบล็อกร้านนี้แล้ว")}
                    >
                      {kcIcon("block")}
                      <span>
                        {t("เลิกบล็อกร้านนี้")}
                        <small>{t("ร้านนี้ส่งข้อความหาคุณได้อีกครั้ง")}</small>
                      </span>
                    </button>
                  ) : (
                    <button type="button" className="kc-menu-row bad" onClick={() => setMenu("block")}>
                      {kcIcon("block")}
                      <span>
                        {t("บล็อกร้านนี้")}
                        <small>{t("ร้านนี้ส่งข้อความหาคุณไม่ได้ เลิกบล็อกได้จากเมนูนี้")}</small>
                      </span>
                    </button>
                  ))}
              </>
            )}
            {menu === "report" && (
              <>
                <div className="kc-menu-row" role="heading" aria-level={2}>
                  <span>
                    {t("รายงานข้อความในแชทนี้")}
                    <small>{t("เลือกเหตุผล ทีมงานจะตรวจข้อความในแชทนี้")}</small>
                  </span>
                </div>
                <div className="kc-reasons" role="group" aria-label={t("เหตุผล")}>
                  {REASONS.map((r) => (
                    <button key={r} type="button" aria-pressed={reason === r} onClick={() => setReason(r)}>
                      {t(r)}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  className="kc-btn primary"
                  disabled={busy}
                  onClick={() => run(() => api(`/orders/${orderId}/report`, { method: "POST", json: { reason } }), "ส่งรายงานแล้ว ทีมงานจะตรวจ")}
                >
                  {t("ส่งรายงาน")}
                </button>
              </>
            )}
            {menu === "block" && shop && (
              <>
                <div className="kc-menu-row" role="heading" aria-level={2}>
                  <span>
                    {t("บล็อก {name}?", { name: shop.name })}
                    <small>{t("ร้านนี้ส่งข้อความหาคุณไม่ได้ เลิกบล็อกได้จากเมนูนี้")}</small>
                  </span>
                </div>
                <button
                  type="button"
                  className="kc-btn ink"
                  disabled={busy}
                  onClick={() => run(() => api(`/shops/${shop.id}/block`, { method: "POST" }), "บล็อกร้านนี้แล้ว")}
                >
                  {t("บล็อกร้านนี้")}
                </button>
              </>
            )}
            {menu === "delete" && (
              <>
                <div className="kc-menu-row" role="heading" aria-level={2}>
                  <span>
                    {t("ลบแชทนี้?")}
                    <small>{t("ข้อความจะหายจากฝั่งคุณและเอากลับมาไม่ได้ ร้านยังเห็นข้อความเดิม ถ้าร้านทักมาใหม่ แชทจะกลับมา")}</small>
                  </span>
                </div>
                <button type="button" className="kc-btn danger" disabled={busy} onClick={remove}>
                  {t("ลบแชท")}
                </button>
              </>
            )}
            {err && (
              <p className="kc-err" role="alert">
                {err}
              </p>
            )}
            <button type="button" className="kc-btn" onClick={close}>
              {t("ปิด")}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
