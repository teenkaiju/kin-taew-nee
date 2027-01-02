/** ลูกค้าจ่ายแบบไหนได้ (เจ้าของสั่ง 2 ม.ค. 2570): สแกน QR · เลขพร้อมเพย์ · เลขบัญชีธนาคาร · เปิดอย่างน้อย 1 แบบ บันทึกทันทีที่กด */
import { useState } from "react";
import { PAY_WAYS, readPayWays, showAccount, bankAccountOf, type PayWay } from "@shared/banks.ts";
import { shopAsk } from "@/features/shop/components/ShopAsk.tsx";
import type { MyShop } from "@/features/shop/ShopApp.tsx";
import { BankLogo } from "@/components/BankLogo.tsx";
import { ErrorBox } from "@/components/ui.tsx";
import { useBanks } from "@/lib/banks.ts";
import { api } from "@/lib/api.ts";
import { t } from "@/lib/i18n.ts";
import { toast } from "@/lib/motion.tsx";

const TEXT: Record<PayWay, [string, string]> = {
  qr: ["สแกน QR", "ยอดขึ้นให้เอง ลูกค้าไม่ต้องพิมพ์"],
  number: ["เลขพร้อมเพย์", "ลูกค้าเห็นเลขเต็ม คัดลอกไปโอน"],
  bank: ["เลขบัญชีธนาคาร", "ลูกค้าเห็นเลขบัญชีเต็ม คัดลอกไปโอน"],
};

export function PayWaysSettings({ shop, onSaved }: { shop: MyShop; onSaved: (s: MyShop) => void }) {
  const { banks } = useBanks();
  const [edit, setEdit] = useState(false);
  const [code, setCode] = useState(shop.bank_code ?? "");
  const [account, setAccount] = useState(shop.bank_account ?? "");
  const [holder, setHolder] = useState(shop.bank_holder ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const on = readPayWays(shop.pay_ways ?? "qr");
  const bank = banks.find((b) => b.code === shop.bank_code);
  const picked = banks.find((b) => b.code === code);

  async function patch(json: Record<string, unknown>) {
    setBusy(true);
    setError(null);
    try {
      onSaved((await api<{ shop: MyShop }>("/shop", { method: "PATCH", json })).shop);
      return true;
    } catch (e: any) {
      setError(t(e.message));
      return false;
    } finally {
      setBusy(false);
    }
  }
  function toggle(w: PayWay) {
    setError(null);
    if (w === "bank" && !on.includes(w) && !shop.bank_account) return setEdit(true);
    const next = on.includes(w) ? on.filter((x) => x !== w) : [...on, w];
    if (!next.length) return setError(t("ต้องเปิดอย่างน้อย 1 แบบ"));
    void patch({ pay_ways: next });
  }
  async function saveBank() {
    const no = bankAccountOf(account);
    if (!picked) return setError(t("เลือกธนาคารก่อน"));
    if (!no) return setError(t("เลขบัญชีต้องเป็นตัวเลข 10 ถึง 15 หลัก"));
    if (!holder.trim()) return setError(t("ใส่ชื่อบัญชีให้ตรงกับสมุดบัญชี"));
    const ok = await shopAsk({
      title: shop.bank_account ? t("เปลี่ยนเลขรับเงิน?") : t("เพิ่มบัญชีนี้?"),
      body: (
        <span className="stack" style={{ gap: 4 }}>
          {shop.bank_account && <span>{t("เดิม {0}", { 0: `${bank?.name ?? ""} ${showAccount(shop.bank_account)} ${shop.bank_holder ?? ""}` })}</span>}
          <strong>{t("ใหม่ {0}", { 0: `${picked.name} ${showAccount(no)} ${holder.trim()}` })}</strong>
          <span>{t("ตรวจเลขกับสมุดบัญชีอีกครั้ง ลูกค้าเห็นเลขใหม่ทันที ระบบเก็บประวัติและแจ้งเตือนทุกเครื่องของคุณ")}</span>
        </span>
      ),
      ok: shop.bank_account ? t("เปลี่ยนเป็นเลขใหม่") : t("เพิ่มบัญชี"),
      cancel: t("กลับไปแก้"),
    });
    if (!ok) return;
    // เพิ่มบัญชีครั้งแรก = ตั้งใจเปิดแบบเลขบัญชี
    if (await patch({ bank_code: code, bank_account: no, bank_holder: holder.trim(), ...(shop.bank_account ? {} : { pay_ways: [...on, "bank"] }) })) {
      setEdit(false);
      toast(t("บันทึกบัญชีแล้ว"));
    }
  }

  return (
    <section className="card stack">
      <h2>{t("ลูกค้าจ่ายแบบไหนได้")}</h2>
      {PAY_WAYS.map((w) => (
        <label key={w} className="check">
          <input type="checkbox" checked={on.includes(w)} disabled={busy} onChange={() => toggle(w)} />
          <span className="stack" style={{ gap: 0 }}>
            <span>{t(TEXT[w][0])}</span>
            <span className="small muted">{t(TEXT[w][1])}</span>
          </span>
        </label>
      ))}
      <span className="small muted">{on.length > 1 ? t("เปิดหลายแบบ ลูกค้าเลือกเองตอนจ่าย") : t("เปิดแบบเดียว ลูกค้าเห็นแบบนี้เลย")}</span>
      {edit ? (
        <div className="stack" style={{ gap: 12 }}>
          <label className="field">
            {t("ธนาคาร")}
            <span className="row" style={{ gap: 10, alignItems: "center" }}>
              <BankLogo src={picked?.logo_url} />
              <select className="input" value={code} onChange={(e) => setCode(e.target.value)}>
                <option value="">{t("เลือกธนาคาร")}</option>
                {banks
                  .filter((b) => b.listed)
                  .map((b) => (
                    <option key={b.code} value={b.code}>
                      {b.name}
                    </option>
                  ))}
                <optgroup label={t("ธนาคารอื่น")}>
                  {banks
                    .filter((b) => !b.listed)
                    .map((b) => (
                      <option key={b.code} value={b.code}>
                        {b.name}
                      </option>
                    ))}
                </optgroup>
              </select>
            </span>
          </label>
          <label className="field">
            {t("เลขบัญชี")}
            <input className="input" inputMode="numeric" autoComplete="off" maxLength={20} value={account} onChange={(e) => setAccount(e.target.value)} />
          </label>
          <label className="field">
            {t("ชื่อบัญชี")}
            <input className="input" autoComplete="off" maxLength={80} value={holder} onChange={(e) => setHolder(e.target.value)} />
            <span className="small muted">{t("ต้องตรงกับสมุดบัญชี ลูกค้าเทียบชื่อนี้ก่อนโอน และระบบใช้เทียบกับสลิป")}</span>
          </label>
          <div className="row" style={{ gap: 8 }}>
            <button type="button" className="btn primary" disabled={busy} onClick={saveBank}>
              {t("ตรวจก่อนบันทึก")}
            </button>
            <button type="button" className="btn" onClick={() => (setEdit(false), setError(null))}>
              {t("ยกเลิก")}
            </button>
          </div>
        </div>
      ) : (
        <div className="row between" style={{ gap: 10, alignItems: "center" }}>
          {shop.bank_account ? (
            <span className="row" style={{ gap: 10, alignItems: "center", minWidth: 0 }}>
              <BankLogo src={bank?.logo_url} />
              <span className="stack" style={{ gap: 0, minWidth: 0 }}>
                <strong>
                  {bank?.name} {t("ลงท้าย {0}", { 0: shop.bank_account.slice(-4) })}
                </strong>
                <span className="small muted">{shop.bank_holder}</span>
              </span>
            </span>
          ) : (
            <span className="small muted">{t("ยังไม่ได้ใส่บัญชีธนาคาร")}</span>
          )}
          <button type="button" className="btn" onClick={() => setEdit(true)}>
            {shop.bank_account ? t("เปลี่ยน") : t("เพิ่มบัญชี")}
          </button>
        </div>
      )}
      <ErrorBox message={error} />
    </section>
  );
}
