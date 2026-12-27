/**
 * ช่วยตั้งค่าร้าน: ขอสิทธิ์ → รอร้านกดอนุญาต → หน้าเว็บร้านตัวจริงเปิดในหน้าต่างกลางจอ
 * เซิร์ฟเวอร์ตรวจสิทธิ์ทุกคำขอ แก้ได้เฉพาะเมนู ตัวเลือก รูป เวลาเปิด-ปิด ค่าส่ง และบันทึกให้ร้านเห็น (worker/services/help.ts)
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { api, HELP_SAVED, timeTH } from "@/lib/api.ts";
import { Link, navigate } from "@/app/router.tsx";
import { ErrorBox } from "@/components/ui.tsx";
import { Loading } from "../components/Skeleton.tsx";
import { usePolling } from "@/lib/polling.ts";
import { useMinutesLeft, type HelpEdit, type HelpGrant } from "@/components/SupportThread.tsx";
import { setupRows } from "@/features/shop/components/SetupCard.tsx";
import type { Setup } from "@/features/shop/components/GroupPicker.tsx";
import { toWindow, windowBase } from "@shared/help-window.ts";
import { useNarrow } from "@/lib/use-narrow.ts";
import { t } from "@/lib/i18n.ts";
import { ask } from "../components/Ask.tsx";
import { Icon, Pinto } from "../components/AdminLayout.tsx";

type Status = { shop: { id: string; name: string }; grant: HelpGrant; edits?: HelpEdit[]; now: number };
/** ความกว้างจริงของหน้าร้านในหน้าต่าง: คอมย่อทั้งหน้าให้พอดีช่อง (ตั้งแต่ 700 = หน้าจอกว้างของเว็บร้าน) มือถือแสดงเท่าจริง */
const PC = 860;
const PHONE = 390;

export default function HelpPage({ shopId }: { shopId: string }) {
  const [st, setSt] = useState<Status | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const granted = st?.grant?.status === "granted";

  const check = useCallback(async () => {
    try {
      setSt(await api<Status>(`/admin/help/${shopId}`));
      setError(null);
    } catch (e: any) {
      setError(e.message);
    }
  }, [shopId]);
  useEffect(() => {
    check();
  }, [check]);
  // รอร้านกดอนุญาต = ถามถี่ · กำลังช่วย = นาน ๆ ที (ร้านยกเลิกเอง)
  usePolling(check, granted ? 15000 : 4000, true, granted ? 30000 : 8000);

  async function act(path: string) {
    setBusy(true);
    try {
      await api(`/admin/support/${shopId}/${path}`, { method: "POST" });
      await check();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  if (!st) return error ? <ErrorBox message={error} /> : <Loading />;
  if (granted) return <Work st={st} shopId={shopId} onCheck={check} />;

  const waiting = st.grant?.status === "requested";
  return (
    <>
      <Link href={`/admin/shop/${shopId}`} className="adm-back">
        <Icon name="back" size={20} />
        {st.shop.name}
      </Link>
      <div className="adm-sheet adm-clear">
        <span className="mark">
          <Pinto h={72} />
        </span>
        <h1>{waiting ? t("รอร้านกดอนุญาต") : t("ช่วยตั้งค่าร้าน {0}", { 0: st.shop.name })}</h1>
        <span className="adm-muted" role="status">
          {waiting
            ? t("ส่งคำขอไปที่แชทของร้านแล้ว หน้านี้เปิดเองทันทีที่ร้านกดอนุญาต")
            : t("ร้านต้องกดอนุญาตก่อน แล้วคุณแก้เมนู รูป เวลาเปิด-ปิด และค่าส่งแทนได้ 1 ชั่วโมง ร้านเห็นทุกอย่างที่แก้และยกเลิกได้ทุกเมื่อ")}
        </span>
        <ErrorBox message={error} />
        <div className="adm-actions">
          {waiting ? (
            <button className="btn" disabled={busy} onClick={() => act("grant-end")}>
              {t("ยกเลิกคำขอ")}
            </button>
          ) : (
            <button className="btn primary" disabled={busy} onClick={() => act("grant-request")}>
              {t("ส่งคำขอถึงร้าน")}
            </button>
          )}
          <Link className="btn" href={`/admin/support?shop=${shopId}`}>
            {t("แชทกับร้าน")}
          </Link>
        </div>
      </div>
    </>
  );
}

/** ร้านอนุญาตแล้ว: หน้าต่างเว็บร้าน + สิ่งที่ยังขาด + รายการที่แก้ไปแล้ว */
function Work({ st, shopId, onCheck }: { st: Status; shopId: string; onCheck: () => Promise<void> }) {
  const narrow = useNarrow();
  const [size, setSize] = useState<"pc" | "phone">("pc");
  const [setup, setSetup] = useState<Setup | null>(null);
  const [src, setSrc] = useState(() => `${windowBase(shopId)}/menu`);
  const [box, setBox] = useState({ w: 0, h: 0 });
  const hold = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const left = useMinutesLeft(st.grant!.expires_at, st.now);
  const phone = narrow || size === "phone";

  const loadSetup = useCallback(() => api<Setup>("/shop/setup", { headers: { "X-Help-Shop": shopId } }).then(setSetup, () => {}), [shopId]);
  useEffect(() => {
    loadSetup();
  }, [loadSetup]);
  // หน้าต่างบันทึกอะไรสำเร็จ → รายการด้านขวาอัปเดตทันที
  useEffect(() => {
    const on = (e: MessageEvent) => {
      if (e.origin !== location.origin || e.source !== frame.current?.contentWindow || e.data !== HELP_SAVED) return;
      loadSetup();
      onCheck();
    };
    addEventListener("message", on);
    return () => removeEventListener("message", on);
  }, [loadSetup, onCheck]);
  useEffect(() => {
    if (left === 0) onCheck();
  }, [left, onCheck]);
  useEffect(() => {
    const el = hold.current;
    if (!el) return;
    const fit = () => setBox({ w: el.clientWidth, h: el.clientHeight });
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  async function end() {
    const ok = await ask({
      title: t("จบการช่วยร้านนี้?"),
      body: t("สิทธิ์จะปิดทันที ถ้ากำลังแก้อะไรค้างอยู่ในหน้าต่าง ให้กดบันทึกก่อน"),
      ok: t("จบการช่วย"),
    });
    if (!ok) return;
    try {
      await api(`/admin/support/${shopId}/grant-end`, { method: "POST" });
    } catch {}
    navigate(`/admin/shop/${shopId}`);
  }

  const width = phone ? Math.min(PHONE, box.w || PHONE) : Math.max(PC, box.w);
  const scale = phone || !box.w ? 1 : box.w / width;
  const rows = setup ? setupRows(setup) : [];
  const missing = rows.filter((r) => !r.done);
  /** ไปหน้านั้นในหน้าต่าง (กดซ้ำเรื่องเดิม = เปิดใหม่) */
  const show = (href: string) => {
    const to = toWindow(shopId, href)!;
    if (to === src) frame.current?.contentWindow?.location.replace(to);
    else setSrc(to);
  };

  return (
    <div className="adm-helpwork">
      <div className="adm-helpbar" role="status">
        <span className="who">
          <Icon name="help" size={22} />
          <span>
            <strong>{t("กำลังช่วยตั้งค่า {0}", { 0: st.shop.name })}</strong>
            <span title={t("ถึง {0}", { 0: timeTH(st.grant!.expires_at!) })}>{t("เหลือ {0} นาที · ร้านเห็นทุกอย่างที่แก้", { 0: left })}</span>
          </span>
        </span>
        <button className="btn" onClick={end}>
          {t("จบการช่วย")}
        </button>
      </div>
      <div className="adm-helpgrid">
        <section className="adm-window" aria-label={t("หน้าเว็บของร้าน")}>
          <header>
            <strong>{st.shop.name}</strong>
            {!narrow && (
              <span className="adm-size" role="group" aria-label={t("ขนาดหน้าต่าง")}>
                {(
                  [
                    ["pc", t("คอม")],
                    ["phone", t("มือถือ")],
                  ] as const
                ).map(([k, label]) => (
                  <button key={k} className={size === k ? "on" : ""} aria-pressed={size === k} onClick={() => setSize(k)}>
                    <Icon name={k} size={18} />
                    {label}
                  </button>
                ))}
              </span>
            )}
          </header>
          <div className={`adm-frame${phone ? " small" : ""}`} ref={hold}>
            <iframe
              ref={frame}
              src={src}
              title={t("หน้าเว็บของร้าน {0}", { 0: st.shop.name })}
              style={{ width, height: box.h ? box.h / scale : "100%", transform: scale === 1 ? undefined : `scale(${scale})` }}
            />
          </div>
        </section>
        <aside className="adm-helpside">
          <section>
            <h2>{!setup ? t("กำลังเช็กว่าร้านขาดอะไร") : missing.length ? t("ยังขาด {0} เรื่อง", { 0: missing.length }) : t("ตั้งร้านครบแล้ว")}</h2>
            <ul className="adm-checklist">
              {rows.map((r) => (
                <li key={r.label} className={r.done ? "done" : ""}>
                  {r.done || r.own ? (
                    <span className="row-in">
                      <i>{r.done && <Icon name="tick" size={14} />}</i>
                      <span>
                        {r.label}
                        {!r.done && <small>{t("ร้านต้องเลือกเอง ทักบอกร้านในแชทได้")}</small>}
                      </span>
                    </span>
                  ) : (
                    <button className="row-in" onClick={() => show(r.href)}>
                      <i />
                      <span>
                        {r.label}
                        <small>{r.why}</small>
                      </span>
                      <Icon name="right" size={16} />
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </section>
          <section>
            <h2>{t("แก้ไปแล้ว")}</h2>
            {st.edits?.length ? (
              <ul className="adm-edits">
                {st.edits.map((e) => (
                  <li key={e.id}>
                    <time>{timeTH(e.created_at)}</time>
                    <span>{e.summary}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <span className="adm-muted">{t("ยังไม่ได้แก้อะไร กดบันทึกในหน้าต่างแล้วจะขึ้นที่นี่")}</span>
            )}
          </section>
          <span className="adm-help">{t("ออเดอร์ แชท พร้อมเพย์ และยอดเงินของร้านถูกล็อก ทีมงานไม่เห็น")}</span>
        </aside>
      </div>
    </div>
  );
}
