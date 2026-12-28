/** หน้าต่างรายละเอียดจากการ์ดในแชท: ออเดอร์ที่ร้านส่งมา และคำขอช่วยตั้งค่าร้าน (เจ้าของสั่ง 28 ธ.ค. 2569) */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { api, METHOD_TH, STATUS_TH } from "@/lib/api.ts";
import { Link } from "@/app/router.tsx";
import { ErrorBox } from "@/components/ui.tsx";
import { GrantEdits, dayTime, grantResult, type GrantMeta, type HelpEdit, type HelpGrant } from "@/components/SupportThread.tsx";
import { t } from "@/lib/i18n.ts";
import type { Hours } from "@shared/hours.ts";
import { hoursLines } from "../lib/format.ts";
import { Icon } from "./AdminLayout.tsx";
import { Loading } from "./Skeleton.tsx";

/** ปิดได้ด้วยปุ่ม กด Esc หรือกดนอกกรอบ */
export function Popup({ title, tag, onClose, children, foot }: { title: string; tag?: ReactNode; onClose: () => void; children: ReactNode; foot?: ReactNode }) {
  const box = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    box.current?.showModal();
  }, []);
  return (
    <dialog ref={box} className="adm-pop" aria-labelledby="adm-pop-h" onClose={onClose} onClick={(e) => e.target === e.currentTarget && box.current?.close()}>
      <div className="in">
        <header>
          <h2 id="adm-pop-h">{title}</h2>
          {tag}
          <button type="button" className="x" aria-label={t("ปิด")} onClick={() => box.current?.close()}>
            <Icon name="x" size={22} />
          </button>
        </header>
        <div className="body">{children}</div>
        {foot && <footer>{foot}</footer>}
      </div>
    </dialog>
  );
}

type Order = {
  code: string;
  method: string;
  status: string;
  queue_no: number | null;
  created_at: number;
  pay_at: number | null;
  paid_at: number | null;
  updated_at: number;
  pickup_at: number | null;
  reject_reason: string | null;
  cancel_reason: string | null;
  items: { name: string; qty: number; options: string | null; note: string | null }[];
};
const MADE = ["ready", "delivering", "delivered", "served", "completed"];
const OFF = ["cancelled", "rejected"];

export function OrderPopup({ shopId, messageId, code, onClose }: { shopId: string; messageId: string; code: string; onClose: () => void }) {
  const [o, setO] = useState<Order | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    api<{ order: Order }>(`/admin/support/${shopId}/orders/${messageId}`).then(
      (r) => setO(r.order),
      (e) => setError(e.message)
    );
  }, [shopId, messageId]);
  const step = (label: string, at: number | null | undefined, done = at != null) => (
    <li className={done ? "done" : ""}>
      <span>{label}</span>
      <span className="small muted">{at ? dayTime(at) : "–"}</span>
    </li>
  );
  return (
    <Popup
      title={t("ออเดอร์ #{code}", { code })}
      tag={
        o && <span className={`adm-tag ${OFF.includes(o.status) ? "bad" : o.status === "completed" ? "ok" : "warn"}`}>{STATUS_TH[o.status] ?? o.status}</span>
      }
      onClose={onClose}
    >
      <ErrorBox message={error} />
      {!o && !error && <Loading />}
      {o && (
        <>
          <p className="adm-muted">
            {[
              METHOD_TH[o.method] ?? o.method,
              o.queue_no != null && t("คิว {0}", { 0: String(o.queue_no).padStart(2, "0") }),
              o.pickup_at && t("นัดรับ {0}", { 0: dayTime(o.pickup_at) }),
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
          <ul className="adm-items">
            {o.items.map((i, k) => (
              <li key={k}>
                <span className="q">{i.qty}×</span>
                <span>
                  {i.name}
                  {i.options && <small>{i.options}</small>}
                  {i.note && <small>{t("หมายเหตุ: {0}", { 0: i.note })}</small>}
                </span>
              </li>
            ))}
          </ul>
          <ol className="timeline">
            {step(t("สั่งออเดอร์"), o.created_at)}
            {step(t("ลูกค้าแจ้งจ่ายเงิน"), o.pay_at)}
            {step(t("ร้านยืนยันเงินเข้า"), o.paid_at)}
            {OFF.includes(o.status) ? (
              <li className="late">
                <span>{STATUS_TH[o.status]}</span>
                <span className="small muted">{[dayTime(o.updated_at), o.reject_reason ?? o.cancel_reason].filter(Boolean).join(" · ")}</span>
              </li>
            ) : (
              step(t("ร้านทำเสร็จ / ส่ง"), MADE.includes(o.status) ? o.updated_at : null)
            )}
          </ol>
          <p className="adm-muted">{t("ยอดเงิน สลิป และข้อมูลลูกค้าไม่แสดงให้แอดมินเห็น")}</p>
        </>
      )}
    </Popup>
  );
}

type Shop = {
  is_open: boolean;
  methods: { pickup: boolean; delivery: boolean; dinein: boolean };
  hours: Hours;
  menus: number;
  photos: number;
  people: number;
};

/** คำขอของร้าน สถานะสิทธิ์ การตั้งค่าที่แอดมินดูได้อยู่แล้ว และสิ่งที่ทีมงานเคยแก้ */
export function SetupPopup({
  shopId,
  name,
  note,
  grant,
  edits,
  busy,
  onAsk,
  onClose,
}: {
  shopId: string;
  name: string;
  /** สิ่งที่ร้านขอ · ไม่มี = เปิดจากการ์ดขอสิทธิ์ */
  note?: string;
  grant: HelpGrant;
  edits: HelpEdit[];
  busy: boolean;
  onAsk: () => void;
  onClose: () => void;
}) {
  const [s, setS] = useState<Shop | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    api<{ shop: Shop }>(`/admin/shop/${shopId}`).then(
      (r) => setS(r.shop),
      (e) => setError(e.message)
    );
  }, [shopId]);
  const ways = s && (["pickup", "delivery", "dinein"] as const).filter((k) => s.methods[k]).map((k) => METHOD_TH[k]);
  return (
    <Popup
      title={t("การตั้งค่าร้าน {0}", { 0: name })}
      onClose={onClose}
      foot={
        <>
          <Link href={`/admin/shop/${shopId}`} className="btn">
            {t("เปิดหน้าร้านนี้")}
          </Link>
          {grant?.status === "granted" ? (
            <Link href={`/admin/help/${shopId}`} className="btn primary">
              {t("เข้าโหมดช่วยแก้ร้าน")}
            </Link>
          ) : grant ? (
            <span className="adm-tag warn">{t("รอร้านกดอนุญาต")}</span>
          ) : (
            <button type="button" className="btn primary" disabled={busy} onClick={onAsk}>
              {t("ขอช่วยตั้งค่า")}
            </button>
          )}
        </>
      }
    >
      {note && (
        <section>
          <h3>{t("ร้านขอให้ช่วย")}</h3>
          <p className="ask">{note}</p>
        </section>
      )}
      <ErrorBox message={error} />
      {!s && !error && <Loading />}
      {s && (
        <dl className="adm-facts">
          <dt>{t("ตอนนี้")}</dt>
          <dd>{s.is_open ? t("เปิดรับออเดอร์") : t("ปิดรับออเดอร์")}</dd>
          <dt>{t("วิธีรับอาหาร")}</dt>
          <dd>{ways!.length ? ways!.join(" · ") : t("ยังไม่ได้เปิด")}</dd>
          <dt>{t("เวลาเปิด")}</dt>
          <dd>
            {hoursLines(s.hours).map(([days, time]) => (
              <span key={days}>
                {days} {time}
              </span>
            ))}
          </dd>
          <dt>{t("เมนู")}</dt>
          <dd>{t("{0} เมนู · มีรูป {1}", { 0: s.menus, 1: s.photos })}</dd>
          <dt>{t("คนในร้าน")}</dt>
          <dd>{t("{0} คน", { 0: s.people })}</dd>
        </dl>
      )}
      <section>
        <h3>{t("ทีมงานเคยแก้")}</h3>
        {edits.length === 0 ? (
          <p className="adm-muted">{t("ยังไม่เคยแก้การตั้งค่าร้านนี้")}</p>
        ) : (
          <ul className="adm-edits">
            {edits.slice(0, 10).map((e) => (
              <li key={e.id}>
                {e.summary}
                <small>
                  {dayTime(e.created_at)} · {e.admin_name}
                </small>
              </li>
            ))}
          </ul>
        )}
      </section>
    </Popup>
  );
}

/** การ์ดขอสิทธิ์ฝั่งแอดมิน */
export function GrantStatus({ g, shopId, busy, onCancel, onOpen }: { g: GrantMeta; shopId: string; busy: boolean; onCancel: () => void; onOpen: () => void }) {
  const result = grantResult(g);
  const on = g.status === "granted" && (g.expires_at ?? 0) * 1000 > Date.now();
  return (
    <div className="ch-grant">
      <strong>{t("ขอช่วยตั้งค่าร้าน 1 ชั่วโมง")}</strong>
      <span className="result" role="status">
        {result ?? t("รอร้านกดอนุญาต")}
      </span>
      <GrantEdits g={g} />
      <div className="acts">
        {on && (
          <Link href={`/admin/help/${shopId}`} className="btn sm primary">
            {t("เข้าโหมดช่วยแก้ร้าน")}
          </Link>
        )}
        {on && (
          <button type="button" className="btn sm" disabled={busy} onClick={onCancel}>
            {t("ปิดสิทธิ์")}
          </button>
        )}
        <button type="button" className="btn sm" aria-haspopup="dialog" onClick={onOpen}>
          {t("ดูการตั้งค่าร้าน")}
        </button>
        {!result && (
          <button type="button" className="btn sm" disabled={busy} onClick={onCancel}>
            {t("ยกเลิกคำขอ")}
          </button>
        )}
      </div>
    </div>
  );
}
