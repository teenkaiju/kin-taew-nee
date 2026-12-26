/** อ่านตัวหนังสือบนรูปสลิปในเครื่องลูกค้า (Tesseract · ไม่ใช้ AI บนเซิร์ฟเวอร์ ไม่มีค่าใช้จ่ายต่อรูป)
 *
 * ไฟล์ตัวอ่านราว 5 MB อยู่บนเว็บเราเอง โหลดครั้งเดียวแล้วเก็บในเครื่อง · เริ่มโหลดตอนเปิดหน้าจ่ายเงิน (warmSlipReader)
 * อ่านไม่ได้หรือนานเกิน = null ส่งสลิปได้ตามปกติ
 */
import type { Worker } from "tesseract.js";

/** ตรงกับ OCR ใน vite.config.ts */
const BASE = "/ocr/7";
const TIMEOUT_MS = 12_000;
const MAX_SIDE = 1800;

let reader: Promise<Worker> | null = null;
function open(): Promise<Worker> {
  reader ??= import("tesseract.js")
    .then((m) =>
      (m.default ?? m).createWorker(["tha", "eng"], 1, { workerPath: `${BASE}/worker.min.js`, corePath: BASE, langPath: BASE, workerBlobURL: false })
    )
    .catch((e) => {
      reader = null;
      throw e;
    });
  return reader;
}

/** โหลดตัวอ่านไว้ล่วงหน้า · โหมดประหยัดเน็ตไม่โหลดจนกว่าจะแนบสลิป */
export function warmSlipReader() {
  if ((navigator as { connection?: { saveData?: boolean } }).connection?.saveData) return;
  open().catch(() => {});
}

async function read(file: File): Promise<string | null> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const { data } = await (await open()).recognize(canvas);
  return data.text.trim().slice(0, 4000) || null;
}

export const readSlipWords = (file: File): Promise<string | null> =>
  Promise.race([read(file).catch(() => null), new Promise<null>((r) => setTimeout(() => r(null), TIMEOUT_MS))]);

/** ปิดตัวอ่านเมื่อออกจากหน้าจ่ายเงิน คืนหน่วยความจำ */
export function closeSlipReader() {
  reader?.then((w) => w.terminate()).catch(() => {});
  reader = null;
}
