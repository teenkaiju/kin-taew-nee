/**
 * แจ้งปัญหาออเดอร์ (/o/:id/problem) ตามดีไซน์ AcctProblem
 * โหลด GET /orders/:id + GET /orders/:id/problem · มีเรื่องค้างอยู่ = แสดงสถานะ · ไม่มี = ฟอร์ม (หมวด · เล่าเพิ่มเติม · รูปไม่เกิน 4)
 * ส่ง POST /orders/:id/problem แล้วแนบรูปต่อทีละรูปด้วย POST /orders/:id/messages/photo (ทางเดียวกับห้องแชท) → ไปห้องแชทของออเดอร์
 */
import { useEffect, useRef, useState } from "react";
import { api, baht, timeTH } from "@/lib/api.ts";
import { Link, navigate } from "@/app/router.tsx";
import { useSession } from "@/app/session.tsx";
import { ErrorBox, Loading } from "@/components/ui.tsx";
import { Note, PageHead } from "@/features/customer/components/kit.tsx";
import { TabBar } from "@/features/customer/components/TabBar.tsx";
import { uploadChatPhoto } from "@/lib/image.ts";
import { toast } from "@/lib/motion.tsx";
import { locale, t } from "@/lib/i18n.ts";
import { PROBLEM_CATEGORIES, PROBLEM_WINDOW_DAYS, type ProblemCategory, type ProblemStatus } from "@shared/problems.ts";

const MAX_PHOTOS = 4;
const MAX_BODY = 500;
/** ออเดอร์ปิดแล้ว แชทรับรูปไม่ได้ (เซิร์ฟเวอร์ปฏิเสธ) */
const TERMINAL = ["completed", "cancelled", "rejected"];

type OrderInfo = {
  order: { id: string; code: string; status: string; total: number; created_at: number; customer_id?: string };
  shop: { id: string; name: string };
};
export type Problem = {
  id: string;
  category: ProblemCategory;
  category_text: string;
  body: string;
  status: ProblemStatus;
  created_at: number;
  shop_replied_at: number | null;
  escalated_at: number | null;
  closed_at: number | null;
};

/** ข้อความสถานะเรื่องที่แจ้ง (ใช้ในหน้านี้) */
function statusLine(p: Problem): string {
  if (p.status === "closed") return t("เรื่องนี้ปิดแล้ว");
  if (p.status === "escalated") return t("ร้านยังไม่ตอบเกิน 24 ชม. ทีมงานกินแถวนี้กำลังช่วยดู");
  if (p.status === "following") return t("ทีมงานกินแถวนี้กำลังช่วยตามเรื่องกับร้าน");
  return p.shop_replied_at ? t("ร้านตอบแล้ว คุยต่อในแชทของออเดอร์") : t("ส่งเรื่องให้ร้านแล้ว รอร้านตอบในแชท");
}

const dateText = (sec: number) => `${new Date(sec * 1000).toLocaleDateString(locale(), { day: "numeric", month: "short" })} ${timeTH(sec)}`;

export default function ProblemPage({ orderId }: { orderId: string }) {
  const { me } = useSession();
  const [info, setInfo] = useState<OrderInfo | null>(null);
  const [problem, setProblem] = useState<Problem | null | undefined>(undefined);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [again, setAgain] = useState(false);

  useEffect(() => {
    if (me && !me.user) navigate(`/login?next=${encodeURIComponent(`/o/${orderId}/problem`)}`, true);
  }, [me?.user?.id]);
  useEffect(() => {
    if (!me?.user) return;
    Promise.all([api<OrderInfo>(`/orders/${orderId}`), api<{ problem: Problem | null }>(`/orders/${orderId}/problem`)])
      .then(([o, p]) => {
        setInfo(o);
        setProblem(p.problem);
      })
      .catch((e) => setLoadError(e.message));
  }, [orderId, me?.user?.id]);

  if (!me || !me.user) return <Loading />;

  let content;
  if (!info || problem === undefined) content = !loadError && <Loading />;
  else {
    const { order } = info;
    const mine = !order.customer_id || order.customer_id === me.user.id;
    const tooOld = Date.now() / 1000 - order.created_at > PROBLEM_WINDOW_DAYS * 86400;
    const blocked = !mine
      ? t("แจ้งปัญหาได้เฉพาะออเดอร์ของคุณ")
      : order.status === "pending_payment"
        ? t("ออเดอร์นี้ยังไม่ได้จ่ายเงิน")
        : tooOld
          ? t("แจ้งปัญหาได้ภายใน {0} วันหลังสั่ง", { 0: PROBLEM_WINDOW_DAYS })
          : null;
    const showForm = !blocked && (!problem || (problem.status === "closed" && again));
    content = (
      <>
        <h2 className="acd-label">{t("ออเดอร์ที่มีปัญหา")}</h2>
        <Link href={`/o/${order.id}`} className="acd-card acd-order">
          <span className="acd-order-ic" aria-hidden="true">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6" />
            </svg>
          </span>
          <span className="stack spacer" style={{ gap: 0, minWidth: 0 }}>
            <span className="acd-order-name">
              {info.shop.name} · #{order.code}
            </span>
            <span className="acd-hint">
              {dateText(order.created_at)} · {baht(order.total)}
            </span>
          </span>
          <span className="acd-muted">{t("ดูออเดอร์")}</span>
        </Link>

        {problem && (
          <section className="acd-card acd-pad acd-status" aria-labelledby="acd-status-h" role="status">
            <span className="acd-hint" id="acd-status-h">
              {t("เรื่องที่แจ้งไว้ · {0}", { 0: dateText(problem.created_at) })}
            </span>
            <strong>{t(problem.category_text)}</strong>
            {problem.body && <span className="acd-status-body">{problem.body}</span>}
            <span className={`pill ${problem.status === "closed" ? "" : problem.status === "open" ? "warn" : "blue"}`}>{statusLine(problem)}</span>
            {problem.status !== "closed" ? (
              <Link href={`/chat/${order.id}`} className="acd-btn">
                {t("ไปที่แชทของออเดอร์")}
              </Link>
            ) : (
              !blocked &&
              !again && (
                <button type="button" className="btn" style={{ alignSelf: "flex-start" }} onClick={() => setAgain(true)}>
                  {t("แจ้งเรื่องใหม่")}
                </button>
              )
            )}
          </section>
        )}
        {blocked && !problem && <Note tone="warn">{blocked}</Note>}
        {showForm && <ProblemForm orderId={order.id} chatOpen={!TERMINAL.includes(order.status)} />}
      </>
    );
  }

  return (
    <div className="phone acd-page">
      <PageHead href={`/o/${orderId}`} title={t("แจ้งปัญหาออเดอร์")} />
      <div className="phone-body acd-body">
        <ErrorBox message={loadError} />
        {content}
      </div>
      <TabBar active="orders" />
    </div>
  );
}

function ProblemForm({ orderId, chatOpen }: { orderId: string; chatOpen: boolean }) {
  const [category, setCategory] = useState<ProblemCategory | null>(null);
  const [body, setBody] = useState("");
  const [photos, setPhotos] = useState<{ file: File; url: string }[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<"category" | "body" | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const firstRadio = useRef<HTMLInputElement>(null);
  const urls = useRef<string[]>([]);
  useEffect(() => () => urls.current.forEach((u) => URL.revokeObjectURL(u)), []);

  function addFiles(list: FileList | null) {
    if (!list) return;
    const room = MAX_PHOTOS - photos.length;
    const picked = Array.from(list)
      .filter((f) => f.type.startsWith("image/"))
      .slice(0, room)
      .map((file) => {
        const url = URL.createObjectURL(file);
        urls.current.push(url);
        return { file, url };
      });
    if (list.length > room) toast(t("แนบได้ไม่เกิน {0} รูป", { 0: MAX_PHOTOS }));
    setPhotos([...photos, ...picked]);
    if (fileRef.current) fileRef.current.value = "";
  }
  function removePhoto(i: number) {
    URL.revokeObjectURL(photos[i].url);
    setPhotos(photos.filter((_, j) => j !== i));
  }

  async function submit() {
    setError(null);
    if (!category) {
      setFieldError("category");
      firstRadio.current?.focus();
      return;
    }
    if (category === "other" && !body.trim()) {
      setFieldError("body");
      bodyRef.current?.focus();
      return;
    }
    setFieldError(null);
    setBusy(t("กำลังส่งเรื่อง…"));
    try {
      await api<{ id: string }>(`/orders/${orderId}/problem`, { method: "POST", json: { category, body: body.trim() } });
    } catch (e: any) {
      setError(e.message);
      setBusy(null);
      return;
    }
    // ส่งเรื่องแล้ว: แนบรูปต่อ · รูปไหนส่งไม่ได้ ยังไปห้องแชทได้ แจ้งจำนวนที่ไม่สำเร็จ
    let failed = 0;
    for (let i = 0; i < photos.length; i++) {
      setBusy(t("กำลังส่งรูป {0}/{1}…", { 0: i + 1, 1: photos.length }));
      try {
        await uploadChatPhoto(orderId, photos[i].file);
      } catch {
        failed++;
      }
    }
    toast(failed ? t("ส่งเรื่องแล้ว แต่ส่งรูปไม่สำเร็จ {0} รูป ลองส่งในแชทอีกครั้ง", { 0: failed }) : t("ส่งเรื่องให้ร้านแล้ว"));
    navigate(`/chat/${orderId}`, true);
  }

  return (
    <form
      className="stack acd-form"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <fieldset className="acd-fieldset" aria-describedby={fieldError === "category" ? "acd-cat-err" : undefined}>
        <legend className="acd-label">{t("เกิดอะไรขึ้น")}</legend>
        <div className="acd-card">
          {(Object.keys(PROBLEM_CATEGORIES) as ProblemCategory[]).map((k, i) => (
            <label key={k} className="acd-radio">
              <input
                ref={i === 0 ? firstRadio : undefined}
                type="radio"
                name="problem"
                value={k}
                checked={category === k}
                onChange={() => {
                  setCategory(k);
                  if (fieldError === "category") setFieldError(null);
                }}
              />
              <span className="acd-radio-dot" aria-hidden="true" />
              <span>{t(PROBLEM_CATEGORIES[k])}</span>
            </label>
          ))}
        </div>
        {fieldError === "category" && (
          <span id="acd-cat-err" className="acd-err" role="alert">
            {t("เลือกเรื่องที่เกิดขึ้นก่อน")}
          </span>
        )}
      </fieldset>

      <label className="acd-field">
        <span className="acd-label">
          {t("เล่าเพิ่มเติม")}
          {category === "other" ? ` (${t("จำเป็น")})` : ""}
        </span>
        <textarea
          ref={bodyRef}
          className="acd-textarea"
          rows={3}
          maxLength={MAX_BODY}
          value={body}
          placeholder={t("เช่น ขาดเก๊กฮวย 1 แก้ว")}
          required={category === "other"}
          aria-invalid={fieldError === "body"}
          aria-describedby={fieldError === "body" ? "acd-body-err" : undefined}
          onChange={(e) => {
            setBody(e.target.value);
            if (fieldError === "body") setFieldError(null);
          }}
        />
        {fieldError === "body" && (
          <span id="acd-body-err" className="acd-err" role="alert">
            {t("เล่าเรื่องที่เกิดขึ้นสั้น ๆ")}
          </span>
        )}
      </label>

      {chatOpen && (
        <div className="stack" style={{ gap: 8 }}>
          <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={(e) => addFiles(e.target.files)} />
          {photos.length > 0 && (
            <ul className="acd-photos" aria-label={t("รูปที่แนบ")}>
              {photos.map((p, i) => (
                <li key={p.url}>
                  <img src={p.url} alt={t("รูปที่ {0}", { 0: i + 1 })} />
                  <button type="button" className="acd-photo-x" aria-label={t("เอารูปที่ {0} ออก", { 0: i + 1 })} onClick={() => removePhoto(i)}>
                    ×
                  </button>
                </li>
              ))}
            </ul>
          )}
          {photos.length < MAX_PHOTOS && (
            <button type="button" className="acd-attach" onClick={() => fileRef.current?.click()}>
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M4 8h3l1.5-2.5h7L17 8h3v11H4z" />
                <circle cx="12" cy="13" r="3.5" />
              </svg>
              {photos.length ? t("แนบรูปเพิ่ม ({0}/{1})", { 0: photos.length, 1: MAX_PHOTOS }) : t("แนบรูป (ไม่เกิน 4 รูป)")}
            </button>
          )}
        </div>
      )}

      <ErrorBox message={error} />
      <button type="submit" className="acd-btn" disabled={!!busy}>
        {busy ?? t("ส่งเรื่องให้ร้าน")}
      </button>
      <span className="sr-only" aria-live="polite">
        {busy ?? ""}
      </span>
      <p className="acd-foot">{t("ร้านตอบในแชทของออเดอร์ ถ้าร้านเงียบเกิน 24 ชม. เรื่องจะส่งถึงทีมงานกินแถวนี้เอง")}</p>
    </form>
  );
}
