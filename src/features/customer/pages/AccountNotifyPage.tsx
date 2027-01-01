/** การแจ้งเตือน (ดีไซน์ AcctNotify): สิทธิ์แจ้งเตือนของเบราว์เซอร์ + เปิด/ปิด 6 หมวด (PUT /account/notify-prefs ทันที · พังแล้วคืนค่าเดิม) */
import { useEffect, useState, type ReactNode } from "react";
import { navigate } from "@/app/router.tsx";
import { api } from "@/lib/api.ts";
import { ErrorBox, Loading } from "@/components/ui.tsx";
import { disablePush, enablePush, pushState, type PushState } from "@/lib/push.ts";
import { t } from "@/lib/i18n.ts";
import { useWide } from "@/lib/use-wide.ts";
import { PhBar, PhRow } from "@/features/customer/phone/kit.tsx";
import { Toggle } from "@/features/customer/phone/PhoneCart.tsx";
import { AcctIcon, AcctSection, AcctSubpage, useSignedIn } from "./AccountSettingsPage.tsx";

type Key = "order" | "chat" | "daily_spin" | "review" | "fav_open" | "promo";
type Prefs = Record<Key, boolean>;

/** ชื่อ + คำอธิบายตามดีไซน์ */
const ROWS: [Key, string, string][] = [
  ["order", "สถานะออเดอร์", "ร้านรับ ทำเสร็จ พร้อมรับ ยกเลิก"],
  ["chat", "ข้อความแชท", "ร้านตอบในแชทของออเดอร์"],
  ["fav_open", "ร้านโปรดเปิดร้าน", "เฉพาะร้านที่กดหัวใจไว้"],
  ["daily_spin", "จับฉลากรายวัน", "ชวนเขย่าปิ่นโตตอนเที่ยง"],
  ["review", "ให้คะแนนหลังกิน", "เตือนครั้งเดียวหลังออเดอร์เสร็จ"],
  ["promo", "โค้ดส่วนลดและโปรโมชัน", "ไม่เกินวันละ 1 ครั้ง"],
];

export default function AccountNotifyPage() {
  const user = useSignedIn("/account/notify");
  const wide = useWide();
  const device = useDevicePush();
  const [prefs, setPrefs] = useState<Prefs | null>(null);
  const [saving, setSaving] = useState<Key | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!user) return;
    api<{ prefs: Prefs }>("/account/notify-prefs")
      .then((r) => setPrefs(r.prefs))
      .catch((e) => setError(e.message));
  }, [user?.id]);

  async function toggle(k: Key) {
    if (!prefs) return;
    const before = prefs;
    const next = { ...prefs, [k]: !prefs[k] };
    setPrefs(next);
    setSaving(k);
    setError(null);
    try {
      const r = await api<{ prefs: Prefs }>("/account/notify-prefs", { method: "PUT", json: { [k]: next[k] } });
      setPrefs((cur) => (cur ? { ...cur, [k]: r.prefs[k] } : r.prefs));
    } catch {
      // คืนค่าเดิม · ErrorBox แปลข้อความเอง
      setPrefs((cur) => (cur ? { ...cur, [k]: before[k] } : before));
      setError("บันทึกไม่สำเร็จ ลองใหม่อีกครั้ง");
    } finally {
      setSaving(null);
    }
  }

  if (!user) return <Loading />;
  if (!wide)
    return (
      <PhoneNotify error={error} loading={!prefs && !error} push={device}>
        {prefs &&
          PHONE_GROUPS.map(([title, keys]) => (
            <section key={title} className={device.state === "on" || !device.state ? "" : "ph-dim"}>
              <h2 className="ph-sec">{t(title)}</h2>
              <div className="ph-group">
                {ROWS.filter(([k]) => keys.includes(k)).map(([k, name, sub]) => (
                  <PhRow key={k} label={t(name)} sub={t(sub)}>
                    <Toggle on={prefs[k]} label={t(name)} onChange={() => toggle(k)} />
                  </PhRow>
                ))}
              </div>
            </section>
          ))}
      </PhoneNotify>
    );
  return (
    <AcctSubpage back="/account/settings" title={t("การแจ้งเตือน")}>
      <DevicePush device={device} />
      <section aria-labelledby="ntf-topics">
        <AcctSection id="ntf-topics">{t("เลือกเรื่องที่อยากรู้")}</AcctSection>
        {!prefs ? (
          error ? null : (
            <Loading />
          )
        ) : (
          <div className="acct-card">
            {ROWS.map(([k, title, sub]) => (
              <div key={k} className="acct-row static">
                <span className="acct-row-text" id={`ntf-${k}`}>
                  <span>{t(title)}</span>
                  <span className="acct-row-sub" id={`ntf-${k}-sub`}>
                    {t(sub)}
                  </span>
                </span>
                <button
                  type="button"
                  role="switch"
                  className="switch acct-switch"
                  aria-checked={prefs[k]}
                  aria-labelledby={`ntf-${k}`}
                  aria-describedby={`ntf-${k}-sub`}
                  aria-busy={saving === k}
                  onClick={() => toggle(k)}
                >
                  <span className="track" aria-hidden="true">
                    <span className="thumb" />
                  </span>
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
      <ErrorBox message={error} />
      <p className="acct-note">{t("แจ้งเตือนทุกอย่างดูย้อนหลังได้ที่กระดิ่งหน้าแรก")}</p>
    </AcctSubpage>
  );
}

/** สิทธิ์แจ้งเตือนของเครื่องนี้ (Web Push) · ปิดในเบราว์เซอร์ = ไม่มีแจ้งเตือนเด้งเลย */
type DevicePushState = ReturnType<typeof useDevicePush>;
function useDevicePush() {
  const [state, setState] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    pushState().then(setState);
  }, []);
  async function toggle() {
    setBusy(true);
    try {
      setState(state === "on" ? await disablePush() : await enablePush());
    } catch {
      setState(await pushState());
    } finally {
      setBusy(false);
    }
  }
  return { state, busy, toggle };
}

const pushHelp = (state: PushState) =>
  state === "needs-install"
    ? t('iPhone: กดปุ่มแชร์ แล้วเลือก "เพิ่มไปยังหน้าจอโฮม" ก่อน จากนั้นเปิดแอปจากไอคอน')
    : state === "blocked"
      ? t("เบราว์เซอร์บล็อกแจ้งเตือนไว้ เปิดได้ที่ตั้งค่าเว็บไซต์ของเบราว์เซอร์")
      : state === "unsupported"
        ? t("เบราว์เซอร์นี้ไม่รองรับแจ้งเตือน ยังดูได้ที่กระดิ่งหน้าแรก")
        : state === "unavailable"
          ? t("ระบบแจ้งเตือนยังไม่พร้อม")
          : null;

const PHONE_GROUPS: [string, Key[]][] = [
  ["ออเดอร์ที่สั่ง", ["order", "chat"]],
  ["ชวนกิน", ["fav_open", "daily_spin", "review", "promo"]],
];

/** มือถือ (M-Notify): การ์ดบอกว่าเครื่องนี้เปิดอยู่ไหม แล้วค่อยเลือกเรื่อง */
function PhoneNotify({ error, loading, push, children }: { error: string | null; loading: boolean; push: DevicePushState; children: ReactNode }) {
  const { state, busy, toggle } = push;
  const on = state === "on";
  return (
    <div className="phone ph">
      <PhBar title={t("การแจ้งเตือน")} back={() => (history.length > 1 ? history.back() : navigate("/account/settings"))} />
      <div className="phone-body">
        {state && (
          <div className="ph-group ph-push">
            <div className="ph-noti center">
              <span className={`ic ${on ? "ok" : "brand"}`}>
                <AcctIcon name="bell" />
              </span>
              <span className="txt" role="status">
                <strong>{on ? t("เปิดอยู่ในเครื่องนี้") : t("ปิดอยู่ในเครื่องนี้")}</strong>
                <span className="say">{on ? t("แจ้งเตือนเด้งขึ้นหน้าจอ") : (pushHelp(state) ?? t("อาหารพร้อมหรือร้านตอบแชท จะไม่เด้งเตือน"))}</span>
              </span>
              {on && (
                <button type="button" className="ph-link" disabled={busy} onClick={toggle} aria-label={t("ปิดแจ้งเตือนในเครื่องนี้")}>
                  {t("ปิด")}
                </button>
              )}
            </div>
            {state === "off" && (
              <button type="button" className="ph-btn primary" disabled={busy} aria-busy={busy} onClick={toggle}>
                {t("เปิดแจ้งเตือน")}
              </button>
            )}
          </div>
        )}
        <ErrorBox message={error} />
        {loading ? <Loading /> : children}
        <p className="ph-small center">
          {t("เรื่องเงินคืนแจ้งเสมอ ปิดไม่ได้")}
          <br />
          {t("ทุกเรื่องดูย้อนหลังได้ที่กระดิ่งหน้าแรก")}
        </p>
      </div>
    </div>
  );
}

function DevicePush({ device: { state, busy, toggle } }: { device: DevicePushState }) {
  if (!state) return null;
  const canToggle = state === "on" || state === "off";
  const value =
    state === "on"
      ? t("เปิดอยู่")
      : state === "off"
        ? t("ปิดอยู่")
        : state === "blocked"
          ? t("ถูกบล็อก")
          : state === "needs-install"
            ? t("ต้องเพิ่มลงหน้าจอโฮม")
            : t("ใช้ไม่ได้");
  const help = pushHelp(state) ?? t("ถ้าปิดในเครื่องนี้ จะไม่มีแจ้งเตือนเด้งเลย");
  return (
    <div className="acct-group">
      <div className="acct-card">
        <div className="acct-row static">
          <AcctIcon name="bell" />
          <span className="acct-row-text" id="ntf-device">
            <span>{t("แจ้งเตือนในเครื่องนี้")}</span>
          </span>
          {canToggle ? (
            <>
              <span className="acct-row-val" aria-hidden="true">
                {value}
              </span>
              <button
                type="button"
                role="switch"
                className="switch acct-switch"
                aria-checked={state === "on"}
                aria-labelledby="ntf-device"
                aria-describedby="ntf-device-help"
                disabled={busy}
                onClick={toggle}
              >
                <span className="track" aria-hidden="true">
                  <span className="thumb" />
                </span>
              </button>
            </>
          ) : (
            <span className="acct-row-val">{value}</span>
          )}
        </div>
      </div>
      <p className="acct-note" id="ntf-device-help">
        {help}
      </p>
    </div>
  );
}
