/** พร้อมรับออเดอร์ไหม: ขึ้นเองตอนกดเปิดร้านถ้ามีเรื่องที่ทำให้ออเดอร์เข้าแล้วไม่รู้ · เข้าจากเพิ่มเติมได้ด้วย */
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Link, navigate } from "@/app/router.tsx";
import { enablePush } from "@/lib/push.ts";
import { playSound, unlockShopSound } from "@/lib/sound.ts";
import { t } from "@/lib/i18n.ts";
import type { MyShop } from "@/features/shop/ShopApp.tsx";
import { setShopOpen } from "@/features/shop/components/BusyBar.tsx";
import { Glyph } from "@/features/shop/icons.tsx";
import { acceptProblems, checkReady, problemsOf, type Ready } from "@/features/shop/ready.ts";

function Row({ icon, ok, label, sub, children }: { icon: string; ok: boolean; label: string; sub: string; children?: ReactNode }) {
  return (
    <li className="sa-ready-row">
      <span className={`ic${ok ? " ok" : " warn"}`}>
        <Glyph name={icon} />
      </span>
      <span className="txt">
        <strong>{label}</strong>
        <span>{sub}</span>
      </span>
      {children ?? (ok && <Glyph name="check" className="sa-ready-tick" />)}
    </li>
  );
}

export default function ReadyPage({ shop, onShopChange }: { shop: MyShop; onShopChange: (s: MyShop) => void }) {
  const [r, setR] = useState<Ready | null>(null);
  const [busy, setBusy] = useState(false);
  const look = useCallback(() => checkReady().then(setR), []);
  useEffect(() => {
    look();
    const back = () => document.visibilityState === "visible" && look();
    document.addEventListener("visibilitychange", back);
    window.addEventListener("online", look);
    window.addEventListener("offline", look);
    return () => {
      document.removeEventListener("visibilitychange", back);
      window.removeEventListener("online", look);
      window.removeEventListener("offline", look);
    };
  }, [look]);

  const left = r ? problemsOf(r) : [];
  const open = shop.open_state === "open";

  function ring() {
    unlockShopSound();
    setTimeout(() => {
      playSound("shop-new-order");
      look();
    }, 250);
  }
  async function allowPush() {
    setBusy(true);
    await enablePush().catch(() => {});
    await look();
    setBusy(false);
  }
  async function start() {
    setBusy(true);
    acceptProblems(left);
    await setShopOpen("open", onShopChange);
    navigate("/shop");
  }

  return (
    <div className="sa-page">
      <h1>{t("พร้อมรับออเดอร์ไหม")}</h1>
      <section className="sa-card sa-ready-sum" role="status">
        <span className={`ic${!r ? "" : left.length ? " warn" : " ok"}`}>
          <Glyph name={!r ? "clock" : left.length ? "warn" : "check"} size={24} />
        </span>
        <span className="txt">
          <strong>{!r ? t("กำลังเช็ก") : left.length ? t("เหลือ {n} อย่าง", { n: left.length }) : t("พร้อมแล้ว")}</strong>
          <span>{!r ? t("เสียง แจ้งเตือน และอินเทอร์เน็ต") : left.length ? t("ออเดอร์อาจเข้าแล้วไม่รู้") : t("ออเดอร์เข้าแล้วจะได้ยินและเห็นทันที")}</span>
        </span>
      </section>
      {r && (
        <ul className="sa-group">
          <Row icon="sound" ok={r.sound} label={t("เสียงเตือน")} sub={r.sound ? t("เปิดแล้ว · เร่งเสียงของเครื่องให้ได้ยินในครัว") : t("เบราว์เซอร์ยังปิดเสียงอยู่ แตะเพื่อเปิด")}>
            <button type="button" className={`sv2-btn${r.sound ? "" : " primary"}`} onClick={ring}>
              {r.sound ? t("ฟังเสียง") : t("เปิดเสียง")}
            </button>
          </Row>
          <Row
            icon="bell"
            ok={r.push === "on" || r.push === "unsupported" || r.push === "unavailable"}
            label={t("แจ้งเตือนตอนปิดจอ")}
            sub={
              r.push === "on"
                ? t("เปิดในเครื่องนี้แล้ว")
                : r.push === "off"
                  ? t("ยังไม่ได้เปิดในเครื่องนี้")
                  : r.push === "blocked"
                    ? t("เบราว์เซอร์บล็อกแจ้งเตือนไว้ เปิดได้ที่ตั้งค่าเว็บไซต์ของเบราว์เซอร์")
                    : r.push === "needs-install"
                      ? t('iPhone: กดปุ่มแชร์ แล้วเลือก "เพิ่มไปยังหน้าจอโฮม" ก่อน จากนั้นเปิดแอปจากไอคอน')
                      : t("เครื่องนี้ใช้ไม่ได้ เปิดหน้าออเดอร์ค้างไว้แทน")
            }
          >
            {r.push === "off" ? (
              <button type="button" className="sv2-btn primary" disabled={busy} onClick={allowPush}>
                {t("เปิด")}
              </button>
            ) : r.push === "on" ? undefined : (
              <></>
            )}
          </Row>
          <Row
            icon="net"
            ok={r.net != null}
            label={t("อินเทอร์เน็ต")}
            sub={r.net != null ? t("ต่ออยู่ · ตอบใน {0} วินาที", { 0: Math.max(0.1, r.net / 1000).toFixed(1) }) : t("ต่อไม่ได้ ออเดอร์จะไม่เข้า เช็ก Wi-Fi หรือเน็ตมือถือ")}
          >
            {r.net == null ? (
              <button type="button" className="sv2-btn" onClick={look}>
                {t("ลองใหม่")}
              </button>
            ) : undefined}
          </Row>
          <Row icon="clock" ok label={t("จอไม่ดับเอง")} sub={r.screen ? t("จอเปิดค้างเมื่ออยู่หน้าออเดอร์และร้านเปิดอยู่") : t("เครื่องนี้สั่งเองไม่ได้ ตั้งเวลาพักจอของเครื่องให้นานขึ้น")}>
            {r.screen ? undefined : <></>}
          </Row>
        </ul>
      )}
      <div className="sa-ready-go">
        {!open && !shop.bill_closed && (
          <button type="button" className="sa-go" disabled={busy || !r} onClick={start}>
            {t("เปิดร้านเลย")}
          </button>
        )}
        <Link href="/shop/practice" className="sv2-btn">
          {t("ซ้อมรับออเดอร์ก่อน")}
        </Link>
      </div>
      <p className="small muted">{t("เช็กให้เองทุกครั้งที่กดเปิดร้าน ถ้าผ่านหมดจะไม่ขึ้นหน้านี้")}</p>
    </div>
  );
}
