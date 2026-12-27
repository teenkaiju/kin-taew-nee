/**
 * เครื่องมือในแถวเดียวกับช่องพิมพ์ของแอดมิน (เจ้าของสั่ง 28 ธ.ค. 2569): ส่งรูปและข้อความสำเร็จรูปกดได้เลย ที่เหลืออยู่ในปุ่ม ＋ · ปิดเคส ขอสิทธิ์ช่วยตั้งค่า และโน้ต อยู่หัวห้องแล้ว ไม่ใส่ซ้ำ
 * ข้อความที่เลือกใส่ลงช่องพิมพ์ให้ก่อน แอดมินอ่านแล้วกดส่งเอง · โน้ตทีมงานไม่ออกไปถึงร้านหรือลูกค้า
 */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { api, STATUS_TH } from "@/lib/api.ts";
import { compressChatPhoto } from "@/lib/image.ts";
import { navigate } from "@/app/router.tsx";
import { locale, t } from "@/lib/i18n.ts";
import { toast } from "@/lib/motion.tsx";
import { SHOP_HELP } from "@shared/help-topics.ts";
import { Icon } from "./AdminLayout.tsx";
import { whenTH } from "../lib/format.ts";

type Props = {
  side: "shop" | "customer";
  id: string;
  done: () => void;
  fail: (m: string | null) => void;
  write: (text: string) => void;
};
type View = "ready" | "howto" | "bill" | "order" | "code";

const READY = {
  shop: [
    "สวัสดี ทีมงานกินแถวนี้ยินดีช่วย มีเรื่องอะไรพิมพ์บอกได้เลย",
    "ขอเวลาเช็กสักครู่ แล้วจะตอบกลับในแชทนี้",
    "ขอภาพหน้าจอตรงที่มีปัญหาหน่อย",
    "แก้ให้แล้ว ลองเปิดแอปใหม่อีกครั้ง ถ้ายังไม่ได้พิมพ์บอกได้เลย",
  ],
  customer: [
    "สวัสดี ทีมงานกินแถวนี้ยินดีช่วย ขอรหัสออเดอร์ด้วย",
    "ขอเวลาเช็กกับร้านสักครู่ แล้วจะตอบกลับในแชทนี้",
    "ทีมงานทักร้านให้แล้ว ร้านต้องโอนคืนภายใน 24 ชั่วโมงหลังรับเรื่อง",
    "เรียบร้อยแล้ว ถ้ามีเรื่องอื่นพิมพ์บอกได้เลย",
  ],
};
/** วิธีใช้แอปชุดเดียวกับเมนูช่วยเหลือในแอปร้าน (แก้ข้อความที่ shared/help-topics.ts ที่เดียว) */
const HOWTO: [string, string][] = SHOP_HELP.flatMap((x) =>
  x.answers.map((a): [string, string] => [a.q, `${a.q}: ${a.steps.map((s, i) => `${i + 1}. ${s}`).join("  ")}`])
);

export function ChatTools({ side, id, done, fail, write }: Props) {
  const [view, setView] = useState<View | null>(null);
  const [busy, setBusy] = useState(false);
  const [menu, setMenu] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const plus = useRef<HTMLButtonElement>(null);
  const base = side === "shop" ? `/admin/support/${id}` : `/admin/team-chats/${id}`;

  async function upload(input: HTMLInputElement) {
    const f = input.files?.[0];
    input.value = "";
    if (!f) return;
    setBusy(true);
    fail(null);
    try {
      const form = new FormData();
      form.append("file", await compressChatPhoto(f));
      const res = await fetch(`/api${base}/photo`, { method: "POST", body: form, credentials: "same-origin" });
      if (!res.ok) throw new Error(((await res.json().catch(() => ({}))) as { error?: string }).error ?? t("ส่งรูปไม่สำเร็จ"));
      done();
    } catch (e: any) {
      fail(t(e.message));
    } finally {
      setBusy(false);
    }
  }
  // ปิดเมนู ＋ เมื่อกดที่อื่นหรือกด Esc
  useEffect(() => {
    if (!menu) return;
    const out = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setMenu(false);
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setMenu(false);
      plus.current?.focus();
    };
    addEventListener("pointerdown", out);
    addEventListener("keydown", esc);
    return () => (removeEventListener("pointerdown", out), removeEventListener("keydown", esc));
  }, [menu]);

  const pick = (text: string) => {
    setView(null);
    write(text);
  };
  const show = (v: View) => {
    setMenu(false);
    setView(view === v ? null : v);
  };
  const row = (label: string, icon: string, onClick: () => void, className?: string) => (
    <button key={label} type="button" className={className} onClick={onClick}>
      <Icon name={icon} size={20} />
      {label}
    </button>
  );
  const TITLE: Record<View, string> = {
    ready: t("ข้อความสำเร็จรูป"),
    howto: t("วิธีใช้แอป"),
    bill: t("บิลและใบเสร็จ"),
    order: t("สถานะออเดอร์"),
    code: t("โค้ดส่วนลด"),
  };
  return (
    <>
      {view && (
        <div className="adm-tray an-reveal" key={view}>
          <div className="head">
            <strong>{TITLE[view]}</strong>
            <button type="button" className="adm-link-btn" onClick={() => setView(null)}>
              {t("ปิด")}
            </button>
          </div>
          {view === "ready" ? (
            <Picks items={READY[side].map((s) => ({ key: s, text: s, main: s }))} pick={pick} />
          ) : view === "howto" ? (
            <Picks items={HOWTO.map(([k, s]) => ({ key: k, text: s, main: t(k) }))} pick={pick} />
          ) : view === "bill" ? (
            <Bills id={id} pick={pick} />
          ) : view === "order" ? (
            <Orders id={id} pick={pick} />
          ) : (
            <Codes pick={pick} />
          )}
        </div>
      )}
      <div className="adm-plus" ref={box}>
        <button
          ref={plus}
          type="button"
          className={`kc-round${menu ? " on" : ""}`}
          aria-expanded={menu}
          aria-label={menu ? t("ปิดเมนู") : t("เครื่องมือเพิ่มเติม")}
          title={t("เครื่องมือเพิ่มเติม")}
          onClick={() => setMenu(!menu)}
        >
          <Icon name="plus" size={22} />
        </button>
        {menu && (
          <div className="menu" role="group" aria-label={t("เครื่องมือเพิ่มเติม")}>
            {row(TITLE.ready, "chat", () => show("ready"), "phone-only")}
            {side === "shop"
              ? [
                  row(TITLE.howto, "order", () => show("howto")),
                  row(TITLE.bill, "slip", () => show("bill")),
                  row(t("แถม Token"), "money", () => navigate(`/admin/topups?shop=${id}`)),
                ]
              : [
                  row(TITLE.order, "order", () => show("order")),
                  row(TITLE.code, "money", () => show("code")),
                  row(t("ขอดูสลิป"), "slip", () => {
                    setMenu(false);
                    pick("ขออนุญาตดูสลิปของออเดอร์นี้เพื่อตรวจให้ ถ้าตกลง เปิดออเดอร์แล้วกด แจ้งปัญหา และเลือกให้ทีมงานดูสลิป ทีมงานเห็นสลิปได้เฉพาะตอนที่คุณอนุญาต");
                  }),
                  row(t("เรื่องร้องเรียน"), "warn", () => navigate("/admin/disputes")),
                ]}
          </div>
        )}
      </div>
      <button
        type="button"
        className="kc-round"
        disabled={busy}
        aria-label={busy ? t("กำลังส่ง") : t("ส่งรูป")}
        title={t("ส่งรูป")}
        onClick={() => file.current?.click()}
      >
        <Icon name="camera" size={22} />
      </button>
      <input ref={file} type="file" accept="image/*" hidden onChange={(e) => upload(e.currentTarget)} />
      <button
        type="button"
        className={`kc-round still wide-only${view === "ready" ? " on" : ""}`}
        aria-expanded={view === "ready"}
        aria-label={TITLE.ready}
        title={TITLE.ready}
        onClick={() => show("ready")}
      >
        <Icon name="chat" size={22} />
      </button>
    </>
  );
}

type Item = { key: string; text: string; main: string; sub?: ReactNode };
function Picks({ items, pick, empty }: { items: Item[] | null; pick: (t: string) => void; empty?: string }) {
  if (!items) return <span className="adm-muted">{t("กำลังโหลด")}</span>;
  if (!items.length) return <span className="adm-muted">{empty}</span>;
  return (
    <ul className="adm-saylist">
      {items.map((x) => (
        <li key={x.key}>
          <button type="button" onClick={() => pick(x.text)}>
            <span>{x.main}</span>
            {x.sub && <small>{x.sub}</small>}
          </button>
        </li>
      ))}
    </ul>
  );
}

function useList<T>(path: string, read: (r: any) => T[]) {
  const [list, setList] = useState<T[] | null>(null);
  useEffect(() => {
    api<any>(path)
      .then((r) => setList(read(r)))
      .catch(() => setList([]));
  }, [path]);
  return list;
}

const monthName = (m: string) => new Date(`${m}-15T00:00:00`).toLocaleDateString("th-TH", { month: "long", year: "numeric" });
const BILL_TH: Record<string, string> = { paid: "จ่ายแล้ว", unpaid: "รอจ่าย", overdue: "เลยกำหนด", waived: "ยกเว้นให้แล้ว" };

/** บอกแค่สถานะบิล ไม่ใส่ลิงก์จ่ายเงิน เพราะข้อความนี้ขึ้นในแอปร้านด้วย */
function Bills({ id, pick }: { id: string; pick: (t: string) => void }) {
  const list = useList<{ id: string; month: string; fee: number; status: string; free: number; due_at: number }>(`/admin/shop/${id}`, (r) => r.fees);
  return (
    <Picks
      items={
        list &&
        list.map((b) => {
          const st = b.free ? "ใช้ฟรี" : (BILL_TH[b.status] ?? b.status);
          const due =
            b.status === "unpaid" || b.status === "overdue"
              ? ` ครบกำหนด ${new Date(b.due_at * 1000).toLocaleDateString("th-TH", { day: "numeric", month: "short" })}`
              : "";
          const text = `บิลค่าบริการเดือน${monthName(b.month)} ${b.free ? "ไม่มีค่าใช้จ่าย" : `${b.fee.toLocaleString("th-TH")} บาท`} สถานะ${st}${due}`;
          return { key: b.id, text, main: monthName(b.month), sub: `${st}${due}` };
        })
      }
      pick={pick}
      empty={t("ร้านนี้ยังไม่มีบิล")}
    />
  );
}

const PATHS: Record<string, string> = { pickup: "รับที่ร้าน", delivery: "ร้านส่ง", dinein: "กินที่ร้าน" };
function Orders({ id, pick }: { id: string; pick: (t: string) => void }) {
  const list = useList<{ id: string; code: string; status: string; method: string; queue_no: number | null; created_at: number; shop_name: string }>(
    `/admin/team-chats/${id}/orders`,
    (r) => r.orders
  );
  return (
    <Picks
      items={
        list &&
        list.map((o) => ({
          key: o.id,
          text: `ออเดอร์ #${o.code} ร้าน${o.shop_name} (${PATHS[o.method] ?? o.method}) ตอนนี้: ${STATUS_TH[o.status] ?? o.status}`,
          main: `#${o.code} · ${o.shop_name}`,
          sub: `${t(STATUS_TH[o.status] ?? o.status)} · ${whenTH(o.created_at)}`,
        }))
      }
      pick={pick}
      empty={t("ลูกค้าคนนี้ยังไม่เคยสั่ง")}
    />
  );
}

function Codes({ pick }: { pick: (t: string) => void }) {
  const list = useList<{
    id: string;
    code: string;
    amount: number;
    min_order: number;
    active: number;
    used: number;
    max_uses: number;
    expires_at: number | null;
    shops: { name: string }[];
  }>("/admin/customer-codes", (r) => r.codes.filter((k: any) => k.active && k.used < k.max_uses && (k.expires_at == null || k.expires_at * 1000 > Date.now())));
  const n = (v: number) => (v / 100).toLocaleString(locale());
  return (
    <Picks
      items={
        list &&
        list.map((k) => {
          const where = k.shops.length ? `ใช้ได้ที่ ${k.shops.map((s) => s.name).join(", ")}` : "ใช้ได้ทุกร้าน";
          return {
            key: k.id,
            text: `ใช้โค้ด ${k.code} ลด ${n(k.amount)} บาท${k.min_order ? ` เมื่อค่าอาหารครบ ${n(k.min_order)} บาท` : ""} ${where} ใส่ตอนชำระเงินได้เลย`,
            main: `${k.code} · ${t("ลด {0} บาท", { 0: n(k.amount) })}`,
            sub: where,
          };
        })
      }
      pick={pick}
      empty={t("ยังไม่มีโค้ดที่เปิดอยู่")}
    />
  );
}
