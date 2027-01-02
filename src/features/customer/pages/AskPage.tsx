/** ถามร้านก่อนสั่ง (/s/:id/ask): เปิดจากหน้าร้านหรือหน้ารวมแชท · ร้านเห็นชื่อเล่นอย่างเดียว · เงียบ 3 วันลบเอง */
import { useState } from "react";
import { api } from "@/lib/api.ts";
import { Link, navigate } from "@/app/router.tsx";
import { useSession } from "@/app/session.tsx";
import { kcIcon } from "@/components/kc-icons.tsx";
import { AskRoom, type AskData } from "@/components/AskRoom.tsx";
import { customerSound } from "@/lib/sound.ts";
import { toast } from "@/lib/motion.tsx";
import { useWide } from "@/lib/use-wide.ts";
import { useNeedLogin } from "@/lib/need-login.ts";
import { initialOf } from "@/lib/initial.ts";
import { t } from "@/lib/i18n.ts";
import { PhThumb, shopPhoto } from "@/features/customer/phone/kit.tsx";
import { REASONS } from "@/features/customer/pages/ChatRoomPage.tsx";

const ASKS = ["วันนี้เปิดถึงกี่โมง", "มีที่นั่งไหม", "รอนานไหม"];

export default function AskPage({ shopId }: { shopId: string }) {
  const { me } = useSession();
  const wide = useWide();
  const [data, setData] = useState<AskData | null>(null);
  const [menu, setMenu] = useState<"menu" | "report" | "block" | "delete" | null>(null);
  const [reason, setReason] = useState(REASONS[0]);
  const [version, setVersion] = useState(0);
  useNeedLogin(`/s/${shopId}/ask`);
  if (!me?.user) return <div className="kc-page" />;
  const name = data?.shop?.name ?? t("ร้าน");

  const act = async (run: () => Promise<unknown>, done: string) => {
    setMenu(null);
    try {
      await run();
      toast(done);
      setVersion((v) => v + 1);
    } catch (e: any) {
      toast(t(e.message));
    }
  };
  const close = () => setMenu(null);
  const remove = async () => {
    setMenu(null);
    try {
      await api(`/shops/${shopId}/ask`, { method: "DELETE" });
      toast(t("ลบแชทแล้ว"));
      navigate("/chats", true);
    } catch (e: any) {
      toast(t(e.message));
    }
  };

  return (
    <div className={`kc-page${wide ? "" : " ph-room"}`}>
      <header className="kc-head">
        <button type="button" className="kc-icon-btn" onClick={() => (history.length > 1 ? history.back() : navigate(`/s/${shopId}`))} aria-label={t("ย้อนกลับ")}>
          {kcIcon("back", 24)}
        </button>
        <span className="kc-av" aria-hidden="true">
          {initialOf(name)}
        </span>
        <div className="kc-head-txt">
          <h1>{name}</h1>
          <span>{data?.shop ? (data.shop.open ? t("ถามก่อนสั่ง · ร้านเปิดอยู่") : t("ถามก่อนสั่ง · ร้านปิดอยู่")) : t("ถามก่อนสั่ง")}</span>
        </div>
        <button type="button" className="kc-icon-btn" aria-label={t("ตัวเลือกแชท")} aria-haspopup="dialog" onClick={() => setMenu("menu")}>
          {kcIcon("more", 22)}
        </button>
      </header>
      <AskRoom
        key={`${shopId}-${version}`}
        path={`/shops/${shopId}/ask`}
        sendPath={`/shops/${shopId}/ask`}
        peer={name}
        quick={data?.messages.length === 0 ? ASKS.map((x) => t(x)) : undefined}
        blockedText={t("คุณบล็อกร้านนี้อยู่ เลิกบล็อกก่อนจึงจะคุยได้")}
        onData={setData}
        onNew={() => customerSound("chat")}
        intro={
          <div className="kc-empty kc-hello">
            <PhThumb src={shopPhoto(shopId)} size={88} round />
            <strong>{t("ถามอะไรร้านก็ได้ก่อนสั่ง")}</strong>
            {t("ร้านเห็นแค่ชื่อเล่น · แชทลบเองเมื่อเงียบ 3 วัน")}
          </div>
        }
      />
      {menu && (
        <div className="kc-scrim" onClick={close}>
          <div className="kc-menu" role="dialog" aria-modal="true" aria-label={t("ตัวเลือกแชท")} onClick={(e) => e.stopPropagation()}>
            <span className="kc-menu-grab" aria-hidden="true" />
            {menu === "menu" && (
              <>
                <Link href={`/s/${shopId}`} className="kc-menu-row">
                  {kcIcon("store")}
                  <span>{t("ไปหน้าร้าน")}</span>
                </Link>
                {!!data?.messages.length && (
                  <button type="button" className="kc-menu-row" onClick={() => setMenu("report")}>
                    {kcIcon("flag")}
                    <span>
                      {t("รายงานข้อความ")}
                      <small>{t("ส่งให้ทีมงานตรวจ ร้านไม่เห็นว่าใครรายงาน")}</small>
                    </span>
                  </button>
                )}
                {!!data?.messages.length && (
                  <button type="button" className="kc-menu-row bad" onClick={() => setMenu("delete")}>
                    {kcIcon("trash")}
                    <span>
                      {t("ลบแชท")}
                      <small>{t("หายจากฝั่งคุณเท่านั้น ร้านยังเห็นข้อความเดิม")}</small>
                    </span>
                  </button>
                )}
                {data?.blocked ? (
                  <button
                    type="button"
                    className="kc-menu-row"
                    onClick={() => act(() => api(`/shops/${shopId}/block`, { method: "DELETE" }), t("เลิกบล็อกร้านนี้แล้ว"))}
                  >
                    {kcIcon("block")}
                    <span>{t("เลิกบล็อกร้านนี้")}</span>
                  </button>
                ) : (
                  <button type="button" className="kc-menu-row bad" onClick={() => setMenu("block")}>
                    {kcIcon("block")}
                    <span>
                      {t("บล็อกร้านนี้")}
                      <small>{t("ร้านนี้ส่งข้อความหาคุณไม่ได้ เลิกบล็อกได้จากเมนูนี้")}</small>
                    </span>
                  </button>
                )}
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
                  onClick={() => act(() => api(`/shops/${shopId}/ask/report`, { method: "POST", json: { reason } }), t("ส่งรายงานแล้ว ทีมงานจะตรวจ"))}
                >
                  {t("ส่งรายงาน")}
                </button>
              </>
            )}
            {menu === "block" && (
              <>
                <div className="kc-menu-row" role="heading" aria-level={2}>
                  <span>
                    {t("บล็อก {name}?", { name })}
                    <small>{t("ร้านนี้ส่งข้อความหาคุณไม่ได้ เลิกบล็อกได้จากเมนูนี้")}</small>
                  </span>
                </div>
                <button type="button" className="kc-btn ink" onClick={() => act(() => api(`/shops/${shopId}/block`, { method: "POST" }), t("บล็อกร้านนี้แล้ว"))}>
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
                <button type="button" className="kc-btn danger" onClick={remove}>
                  {t("ลบแชท")}
                </button>
              </>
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
