/** กระเป๋าโค้ดส่วนลด: โค้ดร้านที่เก็บไว้ + โค้ดของแอป (รางวัลชวนเพื่อน ใช้ได้ทุกร้าน) · แท็บ ใช้ได้ / ใช้แล้ว / หมดอายุ */
import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api.ts";
import { Link, navigate } from "@/app/router.tsx";
import { useSession } from "@/app/session.tsx";
import { ErrorBox, Loading } from "@/components/ui.tsx";
import { Icon } from "@/features/customer/components/kit.tsx";
import { TabBar } from "@/features/customer/components/TabBar.tsx";
import { CopyIcon, SlideMark, useCopied } from "@/lib/transitions.tsx";
import { toast } from "@/lib/motion.tsx";
import { getLang, locale, t } from "@/lib/i18n.ts";

const PATH = "/account/codes";

type CodeState = "available" | "used" | "expired";
type Code = {
  id: string;
  code: string;
  source: "invite" | "platform" | "shop";
  shop_id: string | null;
  shop_name: string | null;
  description: string;
  /** ยอดลดแยกช่อง · baht: value = สตางค์ · percent: value = 1..100, max_discount = ลดสูงสุด (สตางค์) */
  discount?: { kind: "baht" | "percent"; value: number; min_order: number; max_discount: number | null };
  expires_at: number | null;
  state: CodeState;
};

const TABS: [CodeState, string][] = [
  ["available", "ใช้ได้"],
  ["used", "ใช้แล้ว"],
  ["expired", "หมดอายุ"],
];
const SOURCE: Record<Code["source"], string> = { invite: "ชวนเพื่อน", platform: "แอป", shop: "ร้าน" };

function SubHead({ title }: { title: string }) {
  return (
    <header className="ac3-head">
      <Link href="/account" className="ac3-back">
        <svg
          width="24"
          height="24"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="m15 5-7 7 7 7" />
        </svg>
        <span>{t("บัญชี")}</span>
      </Link>
      <h1>{title}</h1>
      <span aria-hidden="true" />
    </header>
  );
}

/** วันที่สั้น เช่น 31 ธ.ค. (คนละปีใส่ปีด้วย) */
function shortDate(sec: number) {
  const d = new Date(sec * 1000);
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return d.toLocaleDateString(locale(), { day: "numeric", month: "short", ...(sameYear ? {} : { year: "numeric" }) });
}

/** ยอดลดตัวใหญ่จากช่อง discount ของ API เช่น 20฿ หรือ 15% */
function amountText(d: NonNullable<Code["discount"]>): string {
  return d.kind === "percent" ? `${d.value}%` : `${(d.value / 100).toLocaleString(locale())}฿`;
}

/**
 * ยอดลดตัวใหญ่ + เงื่อนไข · ยอดลดมาจากช่อง discount (API เก่าไม่มีช่องนี้ จึงอ่านจากคำอธิบายแทน)
 * เงื่อนไขตัดจากคำอธิบายของเซิร์ฟเวอร์ (เช่น "ลด 15% สูงสุด 30฿ เมื่อซื้อครบ 100฿")
 */
function splitDescription(c: Code): { amount: string | null; cond: string } {
  const m = /^ลด\s*([\d,.]+\s*[฿%])\s*(.*)$/.exec(c.description.trim());
  const fromField = c.discount && c.discount.value > 0 ? amountText(c.discount) : null;
  if (!m) return { amount: fromField, cond: c.description };
  if (getLang() === "en") return { amount: fromField ?? m[1].replace(/\s+/g, ""), cond: c.description };
  const rest = m[2]
    .replace(/\s*·?\s*ใช้ได้ทุกร้าน\s*$/, "")
    .replace(/^สูงสุด/, "ลดสูงสุด")
    .trim();
  return { amount: fromField ?? m[1].replace(/\s+/g, ""), cond: rest };
}

export default function AccountCodesPage() {
  const { me } = useSession();
  const [codes, setCodes] = useState<Code[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [tab, setTab] = useState<CodeState>("available");
  const [input, setInput] = useState("");
  const [addError, setAddError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const signedIn = Boolean(me?.user);

  const load = useCallback(
    () =>
      api<{ codes: Code[] }>("/account/codes")
        .then((r) => {
          setCodes(r.codes);
          setLoadError(null);
        })
        .catch((e) => setLoadError(e.message)),
    []
  );

  useEffect(() => {
    if (me && !me.user) navigate(`/login?next=${encodeURIComponent(PATH)}`, true);
  }, [me]);
  useEffect(() => {
    if (signedIn) load();
  }, [signedIn, load]);

  if (!me?.user) return <Loading />;

  async function add(e: React.FormEvent) {
    e.preventDefault();
    const code = input.replace(/\s+/g, "").toUpperCase();
    if (!code) return;
    setAdding(true);
    setAddError(null);
    try {
      await api("/account/codes", { method: "POST", json: { code } });
      setInput("");
      setTab("available");
      toast(t("เก็บโค้ด {0} แล้ว", { 0: code }));
      await load();
    } catch (err: any) {
      setAddError(err.message);
    } finally {
      setAdding(false);
    }
  }

  async function remove(c: Code) {
    try {
      await api(`/account/codes/${c.id}`, { method: "DELETE" });
      setCodes((prev) => prev?.filter((x) => x.id !== c.id) ?? prev);
      toast(t("ลบโค้ด {0} แล้ว", { 0: c.code }), {
        action: {
          label: t("เอาคืน"),
          run: () => {
            api("/account/codes", { method: "POST", json: { code: c.code, shop_id: c.shop_id } })
              .then(load)
              .catch((err) => toast(t(err.message)));
          },
        },
      });
    } catch (err: any) {
      toast(t(err.message));
    }
  }

  const { copied, mark } = useCopied();
  async function copy(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      mark(code);
      toast(t("คัดลอกโค้ด {0} แล้ว", { 0: code }));
    } catch {
      toast(t("คัดลอกไม่ได้ จดโค้ด {0} ไว้ใส่ตอนจ่ายเงิน", { 0: code }));
    }
  }

  const shown = (codes ?? []).filter((c) => c.state === tab);
  const availableCount = (codes ?? []).filter((c) => c.state === "available").length;

  return (
    <div className="phone ac3 ac3-codes">
      <SubHead title={t("โค้ดส่วนลดของฉัน")} />
      <div className="phone-body" style={{ gap: 10 }}>
        <form className="ac3-code-form" onSubmit={add} noValidate>
          <label htmlFor="ac3-code-in" className="sr-only">
            {t("ใส่โค้ดส่วนลด")}
          </label>
          <input
            id="ac3-code-in"
            className="ac3-code-input"
            value={input}
            maxLength={16}
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            placeholder={t("ใส่โค้ดส่วนลด")}
            aria-invalid={!!addError}
            aria-describedby={addError ? "ac3-code-err" : undefined}
            onChange={(e) => {
              setInput(e.target.value.toUpperCase());
              setAddError(null);
            }}
          />
          <button type="submit" className="ac3-dark-btn" disabled={!input.trim() || adding}>
            {adding ? t("กำลังเพิ่ม…") : t("เพิ่ม")}
          </button>
        </form>
        {addError && (
          <div id="ac3-code-err" className="ac3-err" role="alert">
            {t(addError)}
          </div>
        )}
        <div className="ac3-seg slide" role="group" aria-label={t("สถานะโค้ด")}>
          <SlideMark on={tab} />
          {TABS.map(([key, label]) => (
            <button key={key} type="button" aria-pressed={tab === key} onClick={() => setTab(key)}>
              {key === "available" && codes ? t("ใช้ได้ ({0})", { 0: availableCount }) : t(label)}
            </button>
          ))}
        </div>
        <ErrorBox message={loadError} />
        {!codes ? (
          !loadError && <Loading />
        ) : shown.length === 0 ? (
          <div className="ac3-empty">
            <strong>{tab === "available" ? t("ยังไม่มีโค้ดที่ใช้ได้") : tab === "used" ? t("ยังไม่มีโค้ดที่ใช้แล้ว") : t("ไม่มีโค้ดที่หมดอายุ")}</strong>
            {tab === "available" && <span className="ac3-sub">{t("กดเก็บโค้ดจากหน้าโปรของร้าน หรือพิมพ์โค้ดร้านในช่องด้านบน")}</span>}
          </div>
        ) : (
          <ul className="stack" style={{ gap: 10, listStyle: "none", margin: 0, padding: 0 }} aria-label={t("โค้ดส่วนลด")}>
            {shown.map((c) => (
              <li key={`${c.source}:${c.id}`}>
                <Ticket code={c} copied={copied(c.code)} onCopy={copy} onRemove={remove} />
              </li>
            ))}
          </ul>
        )}
        <p className="ac3-foot" style={{ marginTop: 0 }}>
          {t("แตะโค้ดเพื่อคัดลอก แล้วใส่ในช่องโค้ดส่วนลดตอนจ่ายเงิน · ใช้ได้ 1 โค้ดต่อออเดอร์")}
        </p>
      </div>
      <TabBar active="account" />
    </div>
  );
}

function Ticket({ code: c, copied, onCopy, onRemove }: { code: Code; copied: boolean; onCopy: (code: string) => void; onRemove: (c: Code) => void }) {
  const { amount, cond } = splitDescription(c);
  const conds = [cond, c.source === "invite" ? t("ได้จากชวนเพื่อน") : null, c.source !== "shop" ? t("1 ครั้ง") : null].filter(Boolean).join(" · ");
  const expired = c.expires_at != null && c.expires_at * 1000 < Date.now();
  const when =
    c.state === "used"
      ? t("ใช้แล้ว")
      : c.state === "expired"
        ? expired
          ? t("หมดอายุ {0}", { 0: shortDate(c.expires_at!) })
          : t("ร้านปิดโค้ดนี้แล้ว")
        : c.expires_at
          ? t("หมด {0}", { 0: shortDate(c.expires_at) })
          : t("ไม่มีวันหมดอายุ");
  const title = c.shop_name ?? t("ใช้ได้ทุกร้าน");
  return (
    <article className={`ac3-ticket${c.state === "available" ? "" : " off"}`} aria-label={`${title} · ${c.code}`}>
      <div className="ac3-ticket-amt">
        {amount ? (
          <>
            <strong>{amount}</strong>
            <span>{t("ส่วนลด")}</span>
          </>
        ) : (
          <Icon name="tag" size={26} width={1.8} />
        )}
      </div>
      <div className="ac3-ticket-body">
        <span className="ac3-ticket-title">
          <strong>{title}</strong>
          {c.source !== "shop" && <span className={`ac3-pill${c.source === "invite" ? " brand" : ""}`}>{t(SOURCE[c.source])}</span>}
        </span>
        {conds && <span className="ac3-ticket-cond">{conds}</span>}
        <button type="button" className="ac3-code-copy" aria-label={t("คัดลอกโค้ด {0}", { 0: c.code })} onClick={() => onCopy(c.code)}>
          {c.code}
          <CopyIcon copied={copied} size={14} />
        </button>
        <span className="ac3-ticket-foot">
          <span className="ac3-sub">{when}</span>
          <span className="ac3-ticket-acts">
            {c.source === "shop" && (
              <button type="button" className="ac3-icon-btn" aria-label={t("ลบโค้ด {0} ออกจากกระเป๋า", { 0: c.code })} onClick={() => onRemove(c)}>
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" />
                </svg>
              </button>
            )}
            {c.state === "available" && (
              <Link href={c.shop_id ? `/s/${c.shop_id}` : "/"} className="ac3-go" aria-label={`${t("ใช้เลย")} ${c.code}`}>
                {t("ใช้เลย")}
              </Link>
            )}
          </span>
        </span>
      </div>
    </article>
  );
}
