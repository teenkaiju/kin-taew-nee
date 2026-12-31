/** ใบเสร็จ 1 ใบบนจอ (แบบ docs/design/receipt) · รูปที่บันทึกวาดด้วย image.ts จากข้อมูลชุดเดียวกัน */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { toast } from "@/lib/motion.tsx";
import { saveImageFile } from "@/lib/save-image.ts";
import { t } from "@/lib/i18n.ts";
import { drawReceipt } from "./image.ts";
import { NAME, PINTO } from "./logo.ts";
import type { ReceiptView } from "./model.ts";

const Logo = () => (
  <span className="rc-logo">
    <svg width="20.8" height="24" viewBox={PINTO.box.join(" ")} aria-hidden="true">
      <path d={PINTO.line} fill="none" stroke="currentColor" strokeWidth={PINTO.stroke} strokeLinecap="round" />
      <path d={PINTO.fill} fill="currentColor" />
    </svg>
    <svg width="68.6" height="19" viewBox={NAME.box.join(" ")} role="img" aria-label="กินแถวนี้">
      <path d={NAME.fill} fill="currentColor" />
    </svg>
  </span>
);

const Row = ({ name, sub, value, className = "" }: { name: ReactNode; sub?: ReactNode; value: ReactNode; className?: string }) => (
  <li className={className}>
    <span>
      {name}
      {sub && <small>{sub}</small>}
    </span>
    <span className="n">{value}</span>
  </li>
);

export function ReceiptPaper({ v }: { v: ReceiptView }) {
  return (
    <article className="rc-paper" aria-label={t("ใบเสร็จ")}>
      <header>
        <Logo />
        <strong>{v.shop}</strong>
        <span className={`rc-sum${v.struck ? " off" : ""}`}>{v.struck ? <s>{v.amount}</s> : v.amount}</span>
        <span className={`rc-st ${v.tone}`}>{v.status}</span>
      </header>
      <hr className="tint" />
      <section>
        {v.items.length > 0 && (
          <ul className="rc-items">
            {v.items.map((i, n) => (
              <Row key={n} name={i.name} sub={i.sub} value={i.price} />
            ))}
          </ul>
        )}
        {v.extras.length > 0 && (
          <div className="rc-more">
            <h2>{t("เพิ่มในแชท")}</h2>
            <ul className="rc-items">
              {v.extras.map((i, n) => (
                <Row key={n} name={i.name} value={i.price} />
              ))}
            </ul>
          </div>
        )}
        {v.fees.length > 0 && (
          <ul className="rc-small line">
            {v.fees.map((i) => (
              <Row key={i.name} name={i.name} value={i.price} />
            ))}
          </ul>
        )}
      </section>
      <hr />
      <ul className="rc-small ink">
        {v.meta.map(([a, b]) => (
          <Row key={a} name={a} value={b} />
        ))}
      </ul>
    </article>
  );
}

const ICON = {
  save: "M12 4v11M7.5 11l4.5 4.5 4.5-4.5M5 20h14",
  share: "M12 15V4M8 7.5l4-3.5 4 3.5M6 12v8h12v-8",
};
const Icon = ({ name }: { name: keyof typeof ICON }) => (
  <svg
    width="20"
    height="20"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d={ICON[name]} />
  </svg>
);

/** บันทึกรูป และแชร์ · วาดรูปรอไว้ก่อนกด เพราะ Safari เปิดแผ่นแชร์ได้เฉพาะทันทีหลังกดปุ่ม */
export function ReceiptActions({ v, code }: { v: ReceiptView; code: string }) {
  const [busy, setBusy] = useState(false);
  const ready = useRef<File | null>(null);
  const key = JSON.stringify(v);
  useEffect(() => {
    let live = true;
    ready.current = null;
    drawReceipt(v, code).then(
      (f) => live && (ready.current = f),
      () => {}
    );
    return () => void (live = false);
  }, [key]);
  async function run(act: (file: File) => Promise<unknown>) {
    if (busy) return;
    setBusy(true);
    try {
      await act(ready.current ?? (await drawReceipt(v, code)));
    } catch (e) {
      // ผู้ใช้ปิดแผ่นแชร์เอง ไม่ใช่ข้อผิดพลาด
      if ((e as Error).name !== "AbortError") toast(t("บันทึกรูปไม่สำเร็จ ลองใหม่อีกครั้ง"));
    } finally {
      setBusy(false);
    }
  }
  const save = async (file: File) => (await saveImageFile(file)) === "downloaded" && toast(t("บันทึกรูปแล้ว"));
  const share = (file: File) =>
    navigator.canShare?.({ files: [file] }) ? navigator.share({ files: [file], title: t("ใบเสร็จ #{0}", { 0: code }) }) : save(file);
  return (
    <div className="rc-acts">
      <button type="button" aria-disabled={busy} onClick={() => run(save)}>
        <Icon name="save" />
        {t("บันทึกรูป")}
      </button>
      <button type="button" className="primary" aria-disabled={busy} onClick={() => run(share)}>
        <Icon name="share" />
        {t("แชร์")}
      </button>
    </div>
  );
}
