/** รับรูปสลิปจากแอป (ออเดอร์ ส่วนเพิ่ม เติม Token ค่าบริการ ใช้ชุดเดียวกัน) */
import type { Env } from "../types.ts";
import { SLIP_TEXT_MAX, SLIP_TEXT_MIN } from "../../shared/slip-read.ts";
import { parseSlipQr, sha256Hex, type SlipQr } from "../lib/slip-qr.ts";
import { isImageBytes, maxSlipBytes } from "./storage.ts";

/** QR ที่เซิร์ฟเวอร์อ่านจากรูปเองเทียบกับที่แอปส่งมา · unread = เซิร์ฟเวอร์อ่านไม่ออก (ไม่ใช่ความผิดลูกค้า แต่ไม่ผ่านอัตโนมัติ) */
export type ImageQr = "match" | "mismatch" | "unread";
export type SlipIn = { buf: ArrayBuffer; type: string; ext: string; hash: string; qr: SlipQr; image: ImageQr; text: string | null };

const READ_MS = 5000;
/** แบ่งงานหลายห้อง: ห้องเดียวทำได้ทีละใบ */
const ROOMS = 8;

async function qrInImage(env: Env, buf: ArrayBuffer, hash: string): Promise<SlipQr | null> {
  if (!env.SLIP_QR) return null;
  try {
    const room = env.SLIP_QR.get(env.SLIP_QR.idFromName(`r${parseInt(hash.slice(0, 2), 16) % ROOMS}`));
    const seen = await Promise.race([room.read(buf), new Promise<null>((r) => setTimeout(() => r(null), READ_MS))]);
    return seen ? parseSlipQr(seen) : null;
  } catch (e) {
    console.error("slip reader", e);
    return null;
  }
}

export async function takeSlip(
  env: Env,
  form: FormData
): Promise<SlipIn | { error: string; code?: string; status: 400 | 422; file?: Pick<SlipIn, "buf" | "type" | "ext" | "hash"> }> {
  const file = form.get("file");
  if (!(file instanceof File)) return { error: "กรุณาเลือกรูปสลิป", status: 400 };
  if (file.size > maxSlipBytes(env)) return { error: "รูปใหญ่เกินไป", status: 400 };
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return { error: "รองรับเฉพาะรูป JPG, PNG, WEBP", status: 400 };
  const buf = await file.arrayBuffer();
  if (!isImageBytes(buf, file.type)) return { error: "ไฟล์นี้ไม่ใช่รูป JPG, PNG, WEBP", status: 400 };
  const hash = await sha256Hex(buf);
  const sent = parseSlipQr(String(form.get("qr") ?? ""));
  const seen = await qrInImage(env, buf, hash);
  // เชื่อ QR ในรูปก่อนเสมอ · QR ไม่มียอดเงิน ร้านเช็กยอดในแอปธนาคารเอง
  const qr = seen ?? sent;
  const ext = file.type.split("/")[1];
  // file = รูปใช้ได้แต่อ่าน QR ไม่ออก (สลิปคืนเงินยังรับ)
  if (!qr)
    return {
      file: { buf, type: file.type, ext, hash },
      error: "อ่าน QR บนสลิปไม่ได้ ใช้รูปสลิปเต็มที่บันทึกจากแอปธนาคาร (ไม่ครอป ไม่ถ่ายจากจอ) แล้วลองใหม่",
      code: "slip_qr_unreadable",
      status: 422,
    };
  const image = !seen ? "unread" : sent && (sent.transRef !== seen.transRef || sent.bankCode !== seen.bankCode) ? "mismatch" : "match";
  const words = form.get("text");
  const text = typeof words === "string" && words.trim().length >= SLIP_TEXT_MIN ? words.slice(0, SLIP_TEXT_MAX) : null;
  return { buf, type: file.type, ext, hash, qr, image, text };
}
