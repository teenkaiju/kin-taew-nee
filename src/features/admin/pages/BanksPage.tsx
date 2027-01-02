/** ชื่อและโลโก้ธนาคาร กับเครื่องหมายบนกรอบ QR · ทุกแอปเห็นทันทีโดยไม่ต้องอัปเดตแอป */
import { useEffect, useState } from "react";
import { PAY_MARKS, type PayMark } from "@shared/banks.ts";
import { api, upload } from "@/lib/api.ts";
import type { BankBook, BankInfo } from "@/lib/banks.ts";
import { BankLogo } from "@/components/BankLogo.tsx";
import { ErrorBox } from "@/components/ui.tsx";
import { toast } from "@/lib/motion.tsx";
import { t } from "@/lib/i18n.ts";
import { Loading } from "../components/Skeleton.tsx";
import { Note, PageHead } from "../components/AdminLayout.tsx";

export default function BanksPage() {
  const [book, setBook] = useState<BankBook | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [edit, setEdit] = useState<{ code: string; name: string } | null>(null);
  useEffect(() => {
    api<BankBook>("/admin/banks").then(setBook, (e) => setError(e.message));
  }, []);
  async function run(code: string, work: () => Promise<BankBook>) {
    setBusy(code);
    setError(null);
    try {
      setBook(await work());
      setEdit(null);
      toast(t("บันทึกแล้ว"));
    } catch (e: any) {
      setError(t(e.message));
    } finally {
      setBusy(null);
    }
  }
  const logo = (code: string, url: string | null, name: string) => (
    <span className="bank-acts">
      <label className="btn sm">
        {url ? t("เปลี่ยนรูป") : t("ใส่รูป")}
        <input
          type="file"
          accept="image/png,image/webp,image/jpeg"
          hidden
          disabled={!!busy}
          aria-label={t("โลโก้ {0}", { 0: name })}
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (f) void run(code, () => upload<BankBook>(`/admin/banks/${code}/logo`, f));
          }}
        />
      </label>
      {url && (
        <button
          type="button"
          className="btn sm"
          disabled={!!busy}
          aria-label={t("เอาโลโก้ {0} ออก", { 0: name })}
          onClick={() => run(code, () => api(`/admin/banks/${code}/logo`, { method: "DELETE" }))}
        >
          {t("เอาออก")}
        </button>
      )}
    </span>
  );
  const row = (b: BankInfo) => (
    <li key={b.code}>
      <BankLogo src={b.logo_url} />
      {edit?.code === b.code ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void run(b.code, () => api(`/admin/banks/${b.code}`, { method: "PUT", json: { name: edit.name } }));
          }}
        >
          <input
            className="input"
            autoFocus
            maxLength={60}
            value={edit.name}
            aria-label={t("ชื่อธนาคาร")}
            onChange={(e) => setEdit({ code: b.code, name: e.target.value })}
          />
          <button className="btn sm primary" disabled={!!busy}>
            {t("บันทึก")}
          </button>
          <button type="button" className="btn sm" onClick={() => setEdit(null)}>
            {t("ยกเลิก")}
          </button>
        </form>
      ) : (
        <>
          <span className="who">
            <strong>{b.name}</strong>
            <small>{b.code}</small>
          </span>
          <button type="button" className="btn sm" onClick={() => setEdit({ code: b.code, name: b.name })}>
            {t("แก้ชื่อ")}
          </button>
          {logo(b.code, b.logo_url, b.name)}
        </>
      )}
    </li>
  );
  const list = book?.banks.filter((b) => b.name.toLowerCase().includes(q.trim().toLowerCase()) || b.code.startsWith(q.trim())) ?? [];
  return (
    <>
      <PageHead title={t("ธนาคารและกรอบ QR")} />
      <ErrorBox message={error} />
      {!book ? (
        !error && <Loading />
      ) : (
        <>
          <section className="card stack">
            <h2>{t("เครื่องหมายบนกรอบ QR")}</h2>
            <Note>{t("ใช้ไฟล์ PNG จากธนาคารหรือเอกสารมาตรฐาน Thai QR ไม่เกิน 512 KB · ยังไม่ใส่ = แอปแสดงเป็นตัวหนังสือ")}</Note>
            <ul className="bank-list">
              {(Object.keys(PAY_MARKS) as PayMark[]).map((k) => (
                <li key={k}>
                  <span className={`mark ${k}`}>{book.marks[k] ? <img src={book.marks[k]!} alt="" /> : "–"}</span>
                  <span className="who">
                    <strong>{t(PAY_MARKS[k])}</strong>
                  </span>
                  {logo(k, book.marks[k], t(PAY_MARKS[k]))}
                </li>
              ))}
            </ul>
          </section>
          <section className="card stack">
            <h2>{t("ธนาคาร ({0})", { 0: book.banks.length })}</h2>
            <input
              className="input"
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={t("ค้นหาชื่อหรือรหัส")}
              aria-label={t("ค้นหาธนาคาร")}
            />
            <ul className="bank-list">{list.map(row)}</ul>
            {!list.length && <span className="small muted">{t("ไม่พบธนาคารนี้")}</span>}
          </section>
        </>
      )}
    </>
  );
}
