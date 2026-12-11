import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api.ts";
import { ErrorBox, Loading } from "@/components/ui.tsx";
import { usePolling } from "@/lib/polling.ts";
import { HelpEditLog, SupportThread, useMinutesLeft, type HelpEdit, type HelpGrant, type SupportMsg } from "@/components/SupportThread.tsx";
import { timeTH } from "@/lib/api.ts";
import { t } from "@/lib/i18n.ts";

type Data = { messages: SupportMsg[]; grant: HelpGrant; edits: HelpEdit[]; now: number };

const CAN = ["เมนู ตัวเลือก วัตถุดิบ", "รูป", "เวลาเปิด-ปิด", "ค่าส่ง แผนที่"];
const CANNOT = ["พร้อมเพย์ สลิป ยอดเงิน", "Token", "ออเดอร์ของลูกค้า"];

export function useSupport(onChange?: () => void) {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    try {
      setData(await api<Data>("/shop/support"));
      setError(null);
      onChange?.();
    } catch (e: any) {
      setError(e.message);
    }
  }, [onChange]);
  useEffect(() => {
    load();
  }, [load]);
  usePolling(load, 8000);
  return { data, error, setError, load };
}

/** แถบ "แอดมินกำลังช่วยตั้งค่าร้าน" + การ์ดคำขอสิทธิ์ (อนุญาต/ไม่อนุญาต) */
export function GrantBox({ data, reload, onError }: { data: Data; reload: () => void; onError: (m: string) => void }) {
  const g = data.grant;
  const left = useMinutesLeft(g?.status === "granted" ? g.expires_at : null, data.now);
  const [busy, setBusy] = useState(false);
  async function act(path: string) {
    setBusy(true);
    try {
      await api(path, { method: "POST" });
      reload();
    } catch (e: any) {
      onError(e.message);
    } finally {
      setBusy(false);
    }
  }
  if (g?.status === "granted")
    return (
      <div className="card row between wrap" style={{ gap: 10, borderColor: "var(--brand)" }} role="status">
        <span className="stack" style={{ gap: 2 }}>
          <strong>{t("แอดมินกำลังช่วยตั้งค่าร้าน")}</strong>
          <span className="small muted">
            {t("เหลือเวลา {0} นาที · หมดแล้วสิทธิ์ปิดเอง", { 0: left })} ({t("ถึง {0}", { 0: timeTH(g.expires_at!) })})
          </span>
        </span>
        <button className="btn danger" disabled={busy} onClick={() => act("/shop/support/grants/revoke")}>
          {t("ยกเลิกสิทธิ์ตอนนี้")}
        </button>
      </div>
    );
  if (g?.status === "requested")
    return (
      <section className="card stack" style={{ borderColor: "var(--brand)" }} aria-label={t("คำขอเข้าช่วยตั้งค่าร้าน")}>
        <strong>{t("คำขอเข้าช่วยตั้งค่าร้าน")}</strong>
        <span className="small">{t("ทีมกินแถวนี้ขอสิทธิ์แก้การตั้งค่าร้านของคุณ 1 ชั่วโมง")}</span>
        <Scope />
        <span className="small muted">{t("ทุกการแก้ไขจะแสดงให้คุณเห็นที่นี่ · กดยกเลิกสิทธิ์ได้ทุกเมื่อ")}</span>
        <div className="row wrap" style={{ gap: 8 }}>
          <button className="btn primary" disabled={busy} onClick={() => act(`/shop/support/grants/${g.id}/accept`)}>
            {t("อนุญาต 1 ชั่วโมง")}
          </button>
          <button className="btn" disabled={busy} onClick={() => act(`/shop/support/grants/${g.id}/decline`)}>
            {t("ไม่อนุญาต")}
          </button>
        </div>
      </section>
    );
  return null;
}

function Scope() {
  return (
    <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 8 }}>
      <div className="stack" style={{ gap: 2 }}>
        <span className="small muted">{t("แก้ได้")}</span>
        {CAN.map((x) => (
          <span key={x} className="small">
            ✓ {t(x)}
          </span>
        ))}
      </div>
      <div className="stack" style={{ gap: 2 }}>
        <span className="small muted">{t("ไม่เห็นและแก้ไม่ได้")}</span>
        {CANNOT.map((x) => (
          <span key={x} className="small">
            ✗ {t(x)}
          </span>
        ))}
      </div>
    </div>
  );
}

/** หน้า "ติดต่อซัพพอร์ต" ของร้าน: คุยกับทีมงาน · อนุญาตให้ช่วยตั้งค่า 1 ชม. · ดูทุกการแก้ */
export default function SupportPage() {
  const { data, error, setError, load } = useSupport();
  return (
    <div className="stack" style={{ gap: 14 }}>
      <h1 style={{ fontSize: 26 }}>{t("ติดต่อซัพพอร์ต")}</h1>
      <ErrorBox message={error} />
      {!data ? (
        <Loading />
      ) : (
        <>
          <GrantBox data={data} reload={load} onError={setError} />
          <div className="card">
            <SupportThread
              title={t("ทีมกินแถวนี้ · ซัพพอร์ต")}
              sub={t("ตอบในเวลาทำการ 9:00–21:00")}
              messages={data.messages}
              sendPath="/shop/support/messages"
              onSent={load}
              placeholder={t("ข้อความถึงทีมงาน")}
            />
          </div>
          <section className="card stack">
            <h2>{t("อนุญาตให้แอดมินช่วยตั้งค่า")}</h2>
            <span className="small muted">{t("ครั้งละ 1 ชั่วโมง ยกเลิกได้ทุกเมื่อ ทุกการแก้ถูกบันทึกด้านล่าง")}</span>
            <Scope />
            <span className="small muted">{t("ทีมงานจะส่งคำขอในแชทนี้ คุณกดอนุญาตเองเท่านั้น")}</span>
          </section>
          <HelpEditLog edits={data.edits} />
        </>
      )}
    </div>
  );
}
