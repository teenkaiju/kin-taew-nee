/**
 * แผง ＋ ในแชทของแอดมิน (แคนวาส AD-Chat-shop / AD-Chat-cust)
 * ข้อความที่เลือกใส่ลงช่องพิมพ์ให้ก่อน แอดมินอ่านแล้วกดส่งเอง · โน้ตทีมงานไม่ออกไปถึงร้านหรือลูกค้า
 */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { api, STATUS_TH } from "@/lib/api.ts";
import { compressChatPhoto } from "@/lib/image.ts";
import { navigate } from "@/app/router.tsx";
import { locale, t } from "@/lib/i18n.ts";
import { toast } from "@/lib/motion.tsx";
import { Icon } from "./AdminLayout.tsx";
import { whenTH } from "../lib/format.ts";

type Props = {
  side: "shop" | "customer";
  id: string;
  done: () => void;
  fail: (m: string | null) => void;
  write: (text: string) => void;
  caseOpen: boolean;
  /** สิทธิ์ช่วยตั้งค่าที่เปิดอยู่ (ร้าน) */
  grant?: string | null;
  act: (path: string) => void;
};
type View = "ready" | "howto" | "bill" | "order" | "code" | "note";
type Note = { id: string; body: string; created_at: number; who: string };

const READY = {
  shop: [
    "สวัสดีครับ ทีมงานกินแถวนี้ยินดีช่วยครับ มีเรื่องอะไรพิมพ์บอกได้เลย",
    "ขอเวลาเช็กสักครู่ แล้วจะตอบกลับในแชทนี้ครับ",
    "ขอภาพหน้าจอตรงที่มีปัญหาหน่อยครับ",
    "แก้ให้แล้วครับ ลองเปิดแอปใหม่อีกครั้ง ถ้ายังไม่ได้พิมพ์บอกได้เลย",
  ],
  customer: [
    "สวัสดีครับ ทีมงานกินแถวนี้ยินดีช่วยครับ ขอรหัสออเดอร์ด้วยครับ",
    "ขอเวลาเช็กกับร้านสักครู่ แล้วจะตอบกลับในแชทนี้ครับ",
    "ทีมงานทักร้านให้แล้วครับ ร้านต้องโอนคืนภายใน 24 ชั่วโมงหลังรับเรื่อง",
    "เรียบร้อยแล้วครับ ถ้ามีเรื่องอื่นพิมพ์บอกได้เลย",
  ],
};
const HOWTO: [string, string][] = [
  ["ลงเมนู", "วิธีลงเมนู: เปิดแอปร้าน แตะ เมนู แล้วแตะ เพิ่มเมนู ใส่ชื่อ ราคา และรูป แล้วกดบันทึก ลูกค้าเห็นทันที"],
  ["ตั้งเวลาเปิดปิด", "วิธีตั้งเวลาเปิดปิด: แตะ เพิ่มเติม แล้วแตะ ตั้งค่าร้าน เลือก เวลาเปิดปิด ตั้งแต่ละวันแล้วกดบันทึก ร้านจะเปิดปิดเอง"],
  ["ของหมด", "วิธีปิดเมนูที่หมด: ที่หน้าออเดอร์แตะ ของหมด แล้วเลือกเมนู พรุ่งนี้ระบบเปิดให้เองถ้าเลือก หมดวันนี้"],
  ["คืนเงินลูกค้า", "วิธีคืนเงิน: เปิดออเดอร์นั้น ดูบัญชีของลูกค้า โอนคืนแล้วแนบสลิปภายใน 24 ชั่วโมง ลูกค้ากดยืนยันแล้วเรื่องจะปิด"],
  ["เพิ่มพนักงาน", "วิธีเพิ่มพนักงาน: แตะ เพิ่มเติม แล้วแตะ พนักงาน กดสร้างรหัสเชิญ ส่งรหัสให้พนักงานใส่ในแอปร้าน รหัสใช้ได้ครั้งเดียวภายใน 48 ชั่วโมง"],
];

export function ChatTools({ side, id, done, fail, write, caseOpen, grant, act }: Props) {
  const [view, setView] = useState<View | null>(null);
  const [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null);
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
  const tile = (label: string, icon: string, tone: string, onClick: () => void, off = false) => (
    <button key={label} type="button" className="adm-tile" disabled={busy || off} onClick={onClick}>
      <span className={`adm-taskic ${tone}`}>
        <Icon name={icon} size={22} />
      </span>
      {label}
    </button>
  );
  if (view)
    return (
      <div className="adm-tray an-reveal">
        <button type="button" className="adm-back" onClick={() => setView(null)}>
          <Icon name="back" size={18} /> {t("เมนู")}
        </button>
        {view === "ready" ? (
          <Picks items={READY[side].map((s) => ({ key: s, text: s, main: s }))} pick={write} />
        ) : view === "howto" ? (
          <Picks items={HOWTO.map(([k, s]) => ({ key: k, text: s, main: t(k), sub: s }))} pick={write} />
        ) : view === "bill" ? (
          <Bills id={id} pick={write} />
        ) : view === "order" ? (
          <Orders id={id} pick={write} />
        ) : view === "code" ? (
          <Codes pick={write} />
        ) : (
          <Notes side={side} id={id} />
        )}
      </div>
    );
  return (
    <div className="adm-tray an-reveal">
      <input ref={file} type="file" accept="image/*" hidden onChange={(e) => upload(e.currentTarget)} />
      <div className="adm-tiles" role="group" aria-label={t("เมนูในแชท")}>
        {tile(busy ? t("กำลังส่ง") : t("ส่งรูป"), "camera", "orange", () => file.current?.click())}
        {tile(t("ข้อความสำเร็จรูป"), "chat", "blue", () => setView("ready"))}
        {side === "shop"
          ? [
              tile(t("วิธีใช้แอป"), "order", "blue", () => setView("howto")),
              tile(t("ขอช่วยตั้งค่า"), "help", "orange", () => act(`${base}/grant-request`), !!grant),
              tile(t("บิลและใบเสร็จ"), "slip", "yellow", () => setView("bill")),
              tile(t("แถม Token"), "money", "green", () => navigate(`/admin/topups?shop=${id}`)),
            ]
          : [
              tile(t("สถานะออเดอร์"), "order", "yellow", () => setView("order")),
              tile(t("โค้ดส่วนลด"), "money", "green", () => setView("code")),
              tile(t("ขอดูสลิป"), "slip", "yellow", () =>
                write("ขออนุญาตดูสลิปของออเดอร์นี้เพื่อตรวจให้ครับ ถ้าตกลง เปิดออเดอร์แล้วกด แจ้งปัญหา และเลือกให้ทีมงานดูสลิป ทีมงานเห็นสลิปได้เฉพาะตอนที่คุณอนุญาต")
              ),
              tile(t("เรื่องร้องเรียน"), "warn", "red", () => navigate("/admin/disputes")),
            ]}
        {tile(t("โน้ตทีมงาน"), "lock", "grey", () => setView("note"))}
        {tile(t("ปิดเคส"), "tick", "grey", () => act(`${base}/close`), !caseOpen)}
      </div>
    </div>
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
            text: `ใช้โค้ด ${k.code} ลด ${n(k.amount)} บาท${k.min_order ? ` เมื่อค่าอาหารครบ ${n(k.min_order)} บาท` : ""} ${where} ใส่ตอนชำระเงินได้เลยครับ`,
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

function Notes({ side, id }: { side: string; id: string }) {
  const [list, setList] = useState<Note[] | null>(null);
  const [text, setText] = useState("");
  const path = `/admin/chat-notes/${side}/${id}`;
  useEffect(() => {
    api<{ notes: Note[] }>(path)
      .then((r) => setList(r.notes))
      .catch(() => setList([]));
  }, [path]);
  async function save() {
    try {
      setList((await api<{ notes: Note[] }>(path, { method: "POST", json: { body: text } })).notes);
      setText("");
    } catch (e: any) {
      toast(t(e.message));
    }
  }
  return (
    <div className="stack" style={{ gap: 10 }}>
      <span className="adm-help">{side === "shop" ? t("แอดมินเห็นกันเอง ร้านไม่เห็น เก็บ 90 วัน") : t("แอดมินเห็นกันเอง ลูกค้าไม่เห็น เก็บ 90 วัน")}</span>
      <div className="adm-noteform">
        <input
          className="input"
          value={text}
          maxLength={500}
          aria-label={t("โน้ตทีมงาน")}
          placeholder={t("เช่น โทรแล้ว รอโอนเย็นนี้")}
          onChange={(e) => setText(e.target.value)}
        />
        <button type="button" className="btn" disabled={!text.trim()} onClick={save}>
          {t("จดไว้")}
        </button>
      </div>
      <ul className="adm-notes">
        {list?.map((n) => (
          <li key={n.id}>
            {n.body}
            <small>
              {n.who} · {whenTH(n.created_at)}
            </small>
          </li>
        ))}
      </ul>
    </div>
  );
}
