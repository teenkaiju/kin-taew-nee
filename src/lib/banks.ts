/** ชื่อ โลโก้ธนาคาร และเครื่องหมายบนกรอบ QR จากเซิร์ฟเวอร์ · จำไว้ในเครื่อง ใช้ได้ตอนเน็ตช้า */
import { useEffect, useState } from "react";
import { BANKS, type Bank, type PayMark } from "@shared/banks.ts";
import { api } from "@/lib/api.ts";
import { readJson, writeJson } from "@/lib/json-store.ts";

export type BankInfo = Bank & { logo_url: string | null };
export type BankBook = { banks: BankInfo[]; marks: Record<PayMark, string | null> };
const KEY = "ktn_banks";
const EMPTY: BankBook = { banks: BANKS.map((b) => ({ ...b, logo_url: null })), marks: { thaiqr: null, promptpay: null, qricon: null } };
let loading: Promise<BankBook> | null = null;

export const loadBanks = () =>
  (loading ??= api<BankBook>("/banks").then(
    (r) => (writeJson(KEY, r), r),
    () => ((loading = null), readJson(KEY, EMPTY))
  ));
export function useBanks(): BankBook {
  const [book, setBook] = useState(() => readJson(KEY, EMPTY));
  useEffect(() => {
    let alive = true;
    loadBanks().then((b) => alive && setBook(b));
    return () => {
      alive = false;
    };
  }, []);
  return book;
}
