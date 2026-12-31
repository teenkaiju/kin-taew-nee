/** แถบ "แจ้งลูกค้าในอีก N วินาที" กับปุ่มย้อนกลับ (#214 แคนวาส "ย้อนกลับ") · ลอยเหนือแถบล่างทุกหน้า หรืออยู่เหนือช่องพิมพ์ในห้องแชท */
import { useEffect, useState } from "react";
import { AskSheet } from "@/components/AskSheet.tsx";
import { kcIcon } from "@/components/kc-icons.tsx";
import { closeLate, SORRY, STEP_DONE, undo, useUndo, type Held } from "@/features/shop/undo.ts";
import { api } from "@/lib/api.ts";
import { getLang, t } from "@/lib/i18n.ts";
import { toast } from "@/lib/motion.tsx";

/** ห้องแชทที่เปิดอยู่แสดงแถบเอง: แถบลอยไม่ขึ้นซ้อน */
let rooms = 0;
const roomsChanged = new Set<() => void>();

/** "ย้อนกลับ" ในคำแปลคือปุ่มกลับหน้าเดิม (Back) ตรงนี้หมายถึงเลิกทำ */
const UNDO = () => (getLang() === "en" ? "Undo" : "ย้อนกลับ");

function useLeft(ends: number) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [ends]);
  return Math.max(0, Math.ceil((ends - now) / 1000));
}

function Bar({ held }: { held: Held[] }) {
  const last = held[held.length - 1]!;
  const left = useLeft(last.ends);
  const [each, setEach] = useState(false);
  const many = held.length > 1;
  const back = (list: Held[], label: string) => (
    <button type="button" className="back" aria-label={label} onClick={() => void undo(list)}>
      {kcIcon("undo", 18)}
      {many && list.length > 1 ? t("ย้อนทั้งหมด") : UNDO()}
    </button>
  );
  return (
    <div className="kc-undo" role="status">
      <div className="top">
        <span className="tx">
          <b>{many ? t("{n} ออเดอร์", { n: held.length }) : `#${last.code} ${t(STEP_DONE[last.to] ?? "")}`}</b>
          {/* โปรแกรมอ่านจอไม่ต้องอ่านทุกวินาที */}
          <span aria-hidden="true">{t("แจ้งลูกค้าในอีก {0} วินาที", { 0: left })}</span>
          <span className="sr-only">{t("ลูกค้าจะได้รับแจ้งใน 10 วินาที")}</span>
        </span>
        {back(held, many ? t("ย้อนทั้งหมด") : t("ย้อนกลับ #{0}", { 0: last.code }))}
      </div>
      <i key={last.id} style={{ animationDuration: `${Math.max(0, last.ends - Date.now())}ms` }} aria-hidden="true" />
      {many && (
        <button type="button" className="more" aria-expanded={each} onClick={() => setEach(!each)}>
          {each ? t("ซ่อนรายการ") : t("เลือกทีละออเดอร์")}
        </button>
      )}
      {many && each && (
        <ul>
          {held.map((h) => (
            <li key={h.id}>
              <span>
                #{h.code} {t(STEP_DONE[h.to] ?? "")}
              </span>
              {back([h], t("ย้อนกลับ #{0}", { 0: h.code }))}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** ย้อนไม่ทัน: ลูกค้ารู้แล้ว ส่งข้อความบอกแทน */
function TooLate({ held }: { held: Held }) {
  const body = t(SORRY[held.to] ?? SORRY.ready!);
  async function send() {
    try {
      await api(`/orders/${held.order}/messages`, { method: "POST", json: { body } });
      toast(t("ส่งข้อความแล้ว"));
    } catch (e: any) {
      toast(t(e.message));
    }
  }
  return (
    <AskSheet
      title={t("แจ้งลูกค้าไปแล้ว")}
      note={t("ส่งข้อความบอกลูกค้าของ #{0} ได้", { 0: held.code })}
      yes={t("ส่ง “{0}”", { 0: body })}
      no={t("ปิด")}
      calm
      onYes={() => void send()}
      onClose={closeLate}
    />
  );
}

/** ลอยทุกหน้าของร้าน */
export function UndoFloat() {
  const { held, late } = useUndo();
  const [, again] = useState(0);
  useEffect(() => {
    const f = () => again((n) => n + 1);
    roomsChanged.add(f);
    return () => void roomsChanged.delete(f);
  }, []);
  return (
    <>
      {!!held.length && !rooms && (
        <div className="kc-undo-float">
          <Bar held={held} />
        </div>
      )}
      {late && <TooLate key={late.id} held={late} />}
    </>
  );
}

/** ในห้องแชทของออเดอร์ */
export function UndoInRoom({ order }: { order: string }) {
  const { held, undone } = useUndo();
  useEffect(() => {
    rooms++;
    roomsChanged.forEach((f) => f());
    return () => {
      rooms--;
      roomsChanged.forEach((f) => f());
    };
  }, []);
  if (held.length) return <Bar held={held} />;
  if (undone !== order) return null;
  return (
    <p className="kc-undone">
      {kcIcon("undo", 16)} {t("ย้อนกลับแล้ว ยังไม่ได้แจ้งลูกค้า · เห็นแค่ร้าน")}
    </p>
  );
}
