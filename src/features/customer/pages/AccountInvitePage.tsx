/**
 * ชวนเพื่อน (/account/invite) ตามดีไซน์ AcctInvite: การ์ดหัว (ยอดจริงจากแอดมิน) · โค้ดของฉัน + คัดลอก · แชร์ · ทำยังไง 3 ขั้น · เพื่อนที่ชวนแล้ว
 * GET /account/invite · แอดมินปิด/งบเดือนนี้หมด = enabled:false
 * ลิงก์แชร์เป็นหน้าแรกของเว็บ (ยังไม่มีหน้าไหนอ่านโค้ดจากลิงก์) จึงใส่โค้ดไว้ในข้อความแชร์
 */
import { useEffect, useState } from "react";
import { api, baht } from "@/lib/api.ts";
import { Link, navigate } from "@/app/router.tsx";
import { useSession } from "@/app/session.tsx";
import { ErrorBox, Loading } from "@/components/ui.tsx";
import { PageHead } from "@/features/customer/components/kit.tsx";
import { TabBar } from "@/features/customer/components/TabBar.tsx";
import { toast } from "@/lib/motion.tsx";
import { locale, t } from "@/lib/i18n.ts";

type Invite =
  | { enabled: false }
  | {
      enabled: true;
      code: string;
      friend_amount: number;
      reward_amount: number;
      min_order: number;
      reward_days: number;
      invited_count: number;
      invited: { name: string; state: "ordered" | "completed"; at: number }[];
    };

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export default function AccountInvitePage() {
  const { me } = useSession();
  const [d, setD] = useState<Invite | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (me && !me.user) navigate("/login?next=/account/invite", true);
  }, [me?.user?.id]);
  useEffect(() => {
    if (!me?.user) return;
    api<Invite>("/account/invite")
      .then(setD)
      .catch((e) => setError(e.message));
  }, [me?.user?.id]);

  if (!me || !me.user) return <Loading />;

  const body = !d ? (
    !error && <Loading />
  ) : !d.enabled ? (
    <div className="acd-card acd-pad acd-empty" role="status">
      <strong>{t("ยังไม่เปิดชวนเพื่อนตอนนี้")}</strong>
      <span className="acd-hint">{t("เปิดเมื่อไหร่ การ์ดชวนเพื่อนจะขึ้นที่หน้าบัญชี")}</span>
      <Link href="/account" className="btn" style={{ alignSelf: "flex-start" }}>
        {t("กลับหน้าบัญชี")}
      </Link>
    </div>
  ) : (
    <InviteBody d={d} open={open} setOpen={setOpen} />
  );

  return (
    <div className="phone acd-page">
      <PageHead href="/account" title={t("ชวนเพื่อน")} />
      <div className="phone-body acd-body">
        <ErrorBox message={error} />
        {body}
      </div>
      <TabBar active="account" />
    </div>
  );
}

function InviteBody({ d, open, setOpen }: { d: Extract<Invite, { enabled: true }>; open: boolean; setOpen: (v: boolean) => void }) {
  const reward = d.reward_amount > 0;
  const rewards = d.invited.filter((f) => f.state === "completed").length;
  const shareText = t("ใช้โค้ด {0} ตอนสั่งครั้งแรกในกินแถวนี้ ลด {1}", { 0: d.code, 1: baht(d.friend_amount) });

  async function copyCode() {
    if (await copyText(d.code)) toast(t("คัดลอกโค้ดแล้ว"));
    else toast(t("คัดลอกไม่ได้ จดรหัสไว้แทน"));
  }
  async function share() {
    const url = `${location.origin}/`;
    if (navigator.share) {
      try {
        await navigator.share({ title: t("ชวนเพื่อนมาสั่ง"), text: shareText, url });
      } catch {
        // ผู้ใช้ปิดหน้าแชร์เอง: ไม่ต้องแจ้งอะไร
      }
      return;
    }
    if (await copyText(`${shareText} ${url}`)) toast(t("คัดลอกข้อความชวนแล้ว ส่งให้เพื่อนได้เลย"));
    else toast(t("คัดลอกไม่ได้ จดรหัสไว้แทน"));
  }

  const rules = [
    t("กินแถวนี้ออกส่วนลดให้ ร้านได้เงินเต็มราคา"),
    t("ใช้ได้กับเพื่อนที่ยังไม่เคยสั่ง 1 บัญชีครั้งเดียว ใช้รหัสตัวเองไม่ได้"),
    d.min_order > 0 ? t("ค่าอาหารขั้นต่ำ {0}", { 0: baht(d.min_order) }) : null,
    reward ? t("โค้ดรางวัลใช้ได้ทุกร้าน ภายใน {0} วัน · ออเดอร์ที่ยกเลิกไม่นับ", { 0: d.reward_days }) : null,
  ].filter(Boolean);

  return (
    <>
      <section className="acd-hero" aria-labelledby="acd-hero-title">
        <span className="acd-hero-ic" aria-hidden="true">
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <rect x="3.5" y="8" width="17" height="4" rx="1" />
            <path d="M5 12v8.5h14V12M12 8v12.5M12 8S10.5 3.5 8 4.5 9 8 12 8zm0 0s1.5-4.5 4-3.5S15 8 12 8z" />
          </svg>
        </span>
        <h2 id="acd-hero-title" className="acd-hero-title">
          {t("ชวนเพื่อนมาสั่ง")}
          {reward && (
            <>
              <br />
              {t("ได้ส่วนลดทั้งคู่")}
            </>
          )}
        </h2>
        <p className="acd-hero-sub">
          {reward
            ? t("เพื่อนได้ส่วนลด {0} ออเดอร์แรก คุณได้ {1} เมื่อเพื่อนสั่งสำเร็จ", { 0: baht(d.friend_amount), 1: baht(d.reward_amount) })
            : t("เพื่อนได้ส่วนลด {0} ออเดอร์แรก", { 0: baht(d.friend_amount) })}
        </p>
      </section>

      <div className="acd-card acd-code-row">
        <span className="stack spacer" style={{ gap: 0, minWidth: 0 }}>
          <span className="acd-hint">{t("โค้ดของคุณ")}</span>
          <span className="acd-code">{d.code}</span>
        </span>
        <button type="button" className="acd-pill-btn" onClick={copyCode} aria-label={t("คัดลอกโค้ด {0}", { 0: d.code })}>
          <svg
            width="15"
            height="15"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <rect x="8" y="8" width="12" height="12" rx="2" />
            <path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3" />
          </svg>
          {t("คัดลอก")}
        </button>
      </div>

      <button type="button" className="acd-btn" onClick={share}>
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M12 15V3.5M7.5 8 12 3.5 16.5 8" />
          <path d="M5 12v8h14v-8" />
        </svg>
        {t("แชร์ลิงก์ชวนเพื่อน")}
      </button>

      <h2 className="acd-label">{t("ทำยังไง")}</h2>
      <ol className="acd-card acd-steps">
        <li>
          <span className="acd-num" aria-hidden="true">
            1
          </span>
          {t("ส่งลิงก์หรือโค้ดให้เพื่อน")}
        </li>
        <li>
          <span className="acd-num" aria-hidden="true">
            2
          </span>
          {t("เพื่อนสมัครแล้วใส่โค้ดตอนสั่งครั้งแรก")}
        </li>
        <li>
          <span className="acd-num" aria-hidden="true">
            3
          </span>
          {reward ? t("เพื่อนรับอาหารแล้ว คุณได้โค้ด") : t("เพื่อนได้ส่วนลดออเดอร์แรก")}
        </li>
      </ol>

      <div className="acd-card">
        <button type="button" className="acd-row acd-row-btn" aria-expanded={open} aria-controls="acd-friends" onClick={() => setOpen(!open)}>
          <svg
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <circle cx="9" cy="8.5" r="3.5" />
            <path d="M2.5 20c1-3.5 3.6-5 6.5-5s5.5 1.5 6.5 5" />
            <circle cx="17" cy="9" r="2.8" />
            <path d="M17 14.5c2.2 0 4 1.3 4.6 4" />
          </svg>
          <span className="spacer">{t("ชวนแล้ว {0} คน", { 0: d.invited_count })}</span>
          {reward && <span className="acd-muted">{t("ได้โค้ด {0} ใบ", { 0: rewards })}</span>}
          <svg
            className={`acd-chev${open ? " open" : ""}`}
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="m9 5 7 7-7 7" />
          </svg>
        </button>
        {open && (
          <ul id="acd-friends" className="acd-friends">
            {d.invited.length === 0 ? (
              <li className="acd-hint">{t("ยังไม่มีเพื่อนใช้โค้ดของคุณ")}</li>
            ) : (
              d.invited.map((f, i) => (
                <li key={`${f.at}-${i}`} className="acd-row">
                  <span className="stack spacer" style={{ gap: 0 }}>
                    <span>{f.name === "เพื่อน" ? t("เพื่อน") : f.name}</span>
                    <span className="acd-hint">{new Date(f.at * 1000).toLocaleDateString(locale(), { day: "numeric", month: "short" })}</span>
                  </span>
                  <span className={`pill ${f.state === "completed" ? "ok" : "warn"}`}>
                    {f.state === "completed" ? (reward ? t("สำเร็จ · ได้โค้ดแล้ว") : t("สำเร็จ")) : t("สั่งแล้ว รอรับอาหาร")}
                  </span>
                </li>
              ))
            )}
            {rewards > 0 && (
              <li className="acd-row">
                <Link href="/account/codes" className="acd-link">
                  {t("ดูโค้ดรางวัลในโค้ดของฉัน")}
                </Link>
              </li>
            )}
          </ul>
        )}
      </div>
      <p className="acd-foot">{rules.join(" · ")}</p>
    </>
  );
}
