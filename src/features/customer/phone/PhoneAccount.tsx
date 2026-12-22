/** บัญชี (M-Me) และตั้งค่า (M-Settings) บนมือถือ · การโหลดข้อมูลหน้าบัญชีอยู่ใน AccountPage · เหมือน iOS Views/PhoneAccount.swift */
import { useEffect, useState } from "react";
import { api, baht } from "@/lib/api.ts";
import { Link } from "@/app/router.tsx";
import { useSession, type Me } from "@/app/session.tsx";
import { ErrorBox } from "@/components/ui.tsx";
import { LangSwitch } from "@/components/LangSwitch.tsx";
import { logoutTo } from "@/features/auth/LoginOptions.tsx";
import { AcctIcon } from "@/features/customer/pages/AccountSettingsPage.tsx";
import type { SavedRefundAccount } from "@/features/customer/components/RefundBlock.tsx";
import { TabBar } from "@/features/customer/components/TabBar.tsx";
import { enablePush, pushState, type PushState } from "@/lib/push.ts";
import { customerSound, setSoundEnabled, soundEnabled, unlockSound } from "@/lib/sound.ts";
import { CopyIcon, useCopied } from "@/lib/transitions.tsx";
import { locale, t } from "@/lib/i18n.ts";
import { PhBar, PhIcon, PhRow, PhSheet, PhTitle, PullPinto } from "./kit.tsx";
import { Toggle } from "./PhoneCart.tsx";

const VIA: Record<string, string> = { google: "Google", line: "LINE", apple: "Apple" };

export type AccountView = {
  user: NonNullable<Me["user"]>;
  me: Me;
  summary: { orders: number; spent: number } | null;
  invite: { enabled: false } | { enabled: true; code: string } | null;
  counts: { favorites?: number; addresses?: number; addressName?: string; codes?: number; reviews?: number; written?: number; diet?: string };
  problemHref: string;
  contact: string;
  reload: () => Promise<unknown>;
};

export function PhoneAccount({ user, me, summary, invite, counts, problemHref, contact, reload }: AccountView) {
  const name = user.nickname || user.name || t("ผู้ใช้");
  return (
    <div className="phone ph">
      <PullPinto onRefresh={reload}>
        <PhTitle
          title={t("บัญชี")}
          right={
            <Link href="/account/settings" className="ph-round solid" aria-label={t("ตั้งค่า")}>
              <PhIcon name="gear" />
            </Link>
          }
        />
        <div className="phone-body">
          <section className="ph-me" aria-label={t("โปรไฟล์")}>
            <div className="who">
              <span className="av" aria-hidden="true">
                {name.slice(0, 1)}
              </span>
              <span className="txt">
                <strong>{name}</strong>
                <span>{user.is_demo ? t("บัญชีทดลอง") : VIA[user.via ?? ""] ? t("เข้าด้วย {0}", { 0: VIA[user.via ?? ""] }) : user.email}</span>
              </span>
              {!user.is_demo && (
                <Link href="/account/profile" className="ph-link" aria-label={t("แก้ไขโปรไฟล์")}>
                  {t("แก้ไข")}
                </Link>
              )}
            </div>
            <Link href="/account/summary" className="nums" aria-label={t("ดูสรุปการกิน")}>
              <span>
                <b>{(summary?.orders ?? 0).toLocaleString(locale())}</b>
                {t("มื้อเดือนนี้")}
              </span>
              <span>
                <b>{baht(summary?.spent ?? 0)}</b>
                {t("จ่ายไป")}
              </span>
              <span>
                <b>{counts.favorites ?? 0}</b>
                {t("ร้านโปรด")}
              </span>
            </Link>
          </section>
          {user.is_demo && <div className="ph-note">{t("บัญชีนี้ใช้ร่วมกันทุกคน สั่งได้เฉพาะร้านทดลอง ออเดอร์ไม่ใช่ของจริง")}</div>}
          {invite?.enabled && <Invite code={invite.code} />}
          <div className="ph-group">
            <PhRow icon={<AcctIcon name="heart" />} label={t("ร้านและเมนูโปรด")} value={counts.favorites} href="/account/favorites" />
            <PhRow
              icon={<AcctIcon name="pin" />}
              label={t("ที่อยู่ของฉัน")}
              value={counts.addresses === 0 ? t("ยังไม่มี") : (counts.addressName ?? counts.addresses)}
              href="/account/addresses"
            />
            <PhRow icon={<AcctIcon name="bowl" />} label={t("แพ้อาหาร")} sub={counts.diet ?? t("เลือกใส่ทีละออเดอร์")} href="/account/diet" />
            <PhRow icon={<AcctIcon name="star" />} label={t("รีวิวของฉัน")} value={counts.reviews ? undefined : counts.written} href="/account/reviews">
              {counts.reviews ? <span className="ph-pill brand">{t("รอให้คะแนน {0}", { 0: counts.reviews })}</span> : undefined}
            </PhRow>
          </div>
          <div className="ph-group">
            <PhRow icon={<AcctIcon name="ticket" />} label={t("โค้ดส่วนลด")} href="/account/codes">
              {counts.codes ? <span className="ph-pill brand">{t("ใช้ได้ {0}", { 0: counts.codes })}</span> : undefined}
            </PhRow>
            {!user.is_demo && <PhRow icon={<AcctIcon name="wallet" />} label={t("ประวัติการจ่าย")} href="/account/payments" />}
            <PhRow icon={<AcctIcon name="receipt" />} label={t("ประวัติการสั่ง")} href="/account/history" />
          </div>
          <div className="ph-group">
            {me.staff ? (
              <PhRow icon={<AcctIcon name="store" />} label={t("ร้านที่ทำงาน · {0}", { 0: me.staff.name })} href="/shop" />
            ) : (
              <>
                <PhRow icon={<AcctIcon name="store" />} label={me.shop ? t("ร้านของฉัน · {0}", { 0: me.shop.name }) : t("สมัครเปิดร้าน")} href="/shop" />
                {!me.shop && <PhRow icon={<AcctIcon name="team" />} label={t("เข้าร่วมร้าน (พนักงาน)")} href="/shop/join" />}
              </>
            )}
            {user.role === "admin" && <PhRow icon={<AcctIcon name="key" />} label={t("แอปเจ้าของเว็บ")} href="/admin" />}
          </div>
          <div className="ph-group">
            <PhRow icon={<AcctIcon name="warn" />} label={t("แจ้งปัญหา")} href={problemHref} />
            <PhRow
              icon={<AcctIcon name="help" />}
              label={t("ติดต่อและช่วยเหลือ")}
              sub={contact}
              href={`mailto:${contact}?subject=${encodeURIComponent(t("ติดต่อทีมงาน กินแถวนี้"))}`}
            />
          </div>
        </div>
      </PullPinto>
      <TabBar active="account" />
    </div>
  );
}

function Invite({ code }: { code: string }) {
  const { copied, mark } = useCopied();
  return (
    <div className="ph-invite">
      <Link href="/account/invite" className="txt" aria-label={t("ชวนเพื่อนด้วยรหัส {0} ดูรายละเอียด", { 0: code })}>
        <span>{t("ชวนเพื่อนด้วยรหัส")}</span>
        <strong>{code}</strong>
      </Link>
      <button
        type="button"
        className="ph-btn s42"
        onClick={() =>
          navigator.clipboard?.writeText(code).then(
            () => mark(code),
            () => {}
          )
        }
      >
        <CopyIcon copied={copied(code)} size={20} />
        <span aria-live="polite">{copied(code) ? t("คัดลอกแล้ว") : t("คัดลอก")}</span>
      </button>
    </div>
  );
}

/* ---------- ตั้งค่า ---------- */

type Prefs = Record<"order" | "chat" | "promo", boolean>;

export function PhoneSettings({ user }: { user: NonNullable<Me["user"]> }) {
  const { reload } = useSession();
  const [prefs, setPrefs] = useState<Prefs | null>(null);
  const [push, setPush] = useState<PushState | null>(null);
  const [blocked, setBlocked] = useState<number | null>(null);
  const [refund, setRefund] = useState<SavedRefundAccount | null>(null);
  const [sound, setSound] = useState(soundEnabled);
  const [error, setError] = useState<string | null>(null);
  // ออกจากระบบ: ถามก่อน · มีออเดอร์ที่ยังทำอยู่ เตือนว่าเครื่องนี้จะไม่ได้รับแจ้งเตือน
  const [leaving, setLeaving] = useState<{ active: string | null } | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const skip = () => {};
    pushState().then(setPush, skip);
    api<{ prefs: Prefs }>("/account/notify-prefs").then((r) => setPrefs(r.prefs), skip);
    api<{ shop_ids: string[] }>("/blocks").then((r) => setBlocked(r.shop_ids.length), skip);
    if (!user.is_demo) api<{ saved: SavedRefundAccount | null }>("/account/refund-account").then((r) => setRefund(r.saved), skip);
  }, [user.id]);
  async function save(key: keyof Prefs, on: boolean) {
    setPrefs((p) => p && { ...p, [key]: on });
    setError(null);
    try {
      await api("/account/notify-prefs", { method: "PUT", json: { [key]: on } });
    } catch {
      setPrefs((p) => p && { ...p, [key]: !on });
      setError("บันทึกไม่สำเร็จ ลองใหม่อีกครั้ง");
    }
  }
  async function askLogout() {
    if (user.is_demo) return logoutTo(reload, "/login");
    const r = await api<{ orders: { code: string; status: string }[] }>("/orders").catch(() => ({ orders: [] }));
    const live = r.orders.find((o) => !["completed", "cancelled", "rejected", "delivered", "served"].includes(o.status));
    setLeaving({ active: live?.code ?? null });
  }
  async function dropRefund() {
    if (!window.confirm(t("ลบบัญชีรับเงินคืนที่บันทึกไว้?"))) return;
    setError(null);
    try {
      await api("/account/refund-account", { method: "DELETE" });
      setRefund(null);
    } catch (e: any) {
      setError(e.message);
    }
  }
  const pref = (key: keyof Prefs, icon: "bell" | "chat" | "tag", label: string) =>
    prefs && (
      <PhRow icon={icon === "bell" ? <AcctIcon name="bell" /> : icon} label={label}>
        <Toggle on={prefs[key]} label={label} onChange={(on) => save(key, on)} />
      </PhRow>
    );
  return (
    <div className="phone ph">
      <PhBar title={t("ตั้งค่า")} back="/account" />
      <div className="phone-body">
        <ErrorBox message={error} />
        <section>
          <h2 className="ph-sec">{t("แจ้งเตือน")}</h2>
          <div className="ph-group">
            {push === "off" && (
              <PhRow
                icon={<AcctIcon name="bell" />}
                label={t("เปิดแจ้งเตือนในเครื่องนี้")}
                sub={t("ถ้าปิดในเครื่องนี้ จะไม่มีแจ้งเตือนเด้งเลย")}
                onClick={() => enablePush().then(setPush, async () => setPush(await pushState()))}
              >
                <b className="go">{t("เปิด")}</b>
              </PhRow>
            )}
            {pref("order", "bell", t("สถานะออเดอร์"))}
            {pref("chat", "chat", t("แชทจากร้าน"))}
            {pref("promo", "tag", t("โปรโมชัน"))}
            <PhRow icon={<AcctIcon name="sound" />} label={t("เสียงในแอป")}>
              <Toggle
                on={sound}
                label={t("เสียงในแอป")}
                onChange={(on) => {
                  setSoundEnabled(on);
                  setSound(on);
                  if (!on) return;
                  unlockSound();
                  setTimeout(() => customerSound("chat"), 150);
                }}
              />
            </PhRow>
            <PhRow label={t("แจ้งเตือนเรื่องอื่น")} href="/account/notify" />
          </div>
        </section>
        <section>
          <h2 className="ph-sec">{t("หน้าจอ")}</h2>
          <div className="ph-group">
            <PhRow icon={<AcctIcon name="globe" />} label={t("ภาษา")} sub="Language">
              <LangSwitch />
            </PhRow>
          </div>
        </section>
        <section>
          <h2 className="ph-sec">{t("บัญชี")}</h2>
          <div className="ph-group">
            {!user.is_demo && (
              <PhRow icon={<AcctIcon name="link" />} label={t("บัญชีที่เชื่อมไว้")} value={VIA[user.via ?? ""] ?? t("อีเมล")} href="/account/linked" />
            )}
            <PhRow
              icon={<AcctIcon name="block" />}
              label={t("ร้านที่บล็อก")}
              value={blocked == null ? undefined : blocked || t("ไม่มี")}
              href="/account/blocked"
            />
            {refund && (
              <PhRow
                icon="undo"
                label={t("บัญชีรับเงินคืน")}
                sub={`${refund.channel === "bank" ? t(refund.bank ?? "บัญชีธนาคาร") : t("พร้อมเพย์")} ${refund.account_hint}`}
              >
                <button type="button" className="ph-link bad" onClick={dropRefund}>
                  {t("ลบ")}
                </button>
              </PhRow>
            )}
            <PhRow icon={<AcctIcon name="doc" />} label={t("ข้อกำหนดการใช้งาน")} href="/terms" />
            <PhRow icon={<AcctIcon name="shield" />} label={t("นโยบายความเป็นส่วนตัว")} href="/privacy" />
            <PhRow icon="undo" label={user.is_demo ? t("ออกจากโหมดทดลอง") : t("ออกจากระบบ")} onClick={askLogout} />
          </div>
        </section>
        {!user.is_demo && (
          <Link href="/account/delete" className="ph-link bad">
            {t("ลบบัญชี")}
          </Link>
        )}
        <p className="ph-small center">
          {t("กินแถวนี้ · เวอร์ชันเว็บ")}{" "}
          <a href="https://github.com/teenkaiju/kin-taew-nee/blob/main/public/demo-photos/CREDITS.md" target="_blank" rel="noopener noreferrer">
            {t("เครดิตรูปภาพร้านตัวอย่าง")}
          </a>
        </p>
      </div>
      {leaving && (
        <PhSheet label={t("ออกจากระบบเครื่องนี้?")} onClose={() => setLeaving(null)}>
          {(close) => (
            <div className="ph-ask">
              <h2>{t("ออกจากระบบเครื่องนี้?")}</h2>
              <span className="ph-sub">{t("ออเดอร์ ประวัติ และร้านโปรดยังอยู่ในบัญชี")}</span>
              {leaving.active && (
                <div className="ph-note warn" role="status">
                  {t("มีออเดอร์ #{0} กำลังทำอยู่ ออกแล้วจะไม่ได้รับแจ้งเตือนในเครื่องนี้", { 0: leaving.active })}
                </div>
              )}
              <button
                type="button"
                className="ph-btn ink"
                disabled={busy}
                onClick={() => {
                  setBusy(true);
                  logoutTo(reload, "/");
                }}
              >
                {t("ออกจากระบบ")}
              </button>
              <button type="button" className="ph-link quiet" disabled={busy} onClick={close}>
                {t("ยกเลิก")}
              </button>
            </div>
          )}
        </PhSheet>
      )}
    </div>
  );
}
