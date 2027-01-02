/**
 * บันทึกรูป QR ให้ลงอัลบั้มรูปได้ (แอปธนาคารสแกน QR จากอัลบั้ม)
 * เดิมปุ่มโหลดไฟล์ .svg / .webp ตรง ๆ → iPhone เก็บลงแอป "ไฟล์" ไม่ใช่อัลบั้ม และ .svg ใส่อัลบั้มไม่ได้เลย
 * ตอนนี้: แปลงเป็น PNG พื้นขาวในเครื่อง แล้ว
 *  - iPhone/iPad: เปิดแผ่นแชร์ → "บันทึกรูปภาพ" ลงอัลบั้ม
 *  - Android/คอม: ดาวน์โหลด PNG (Android เห็นในแกลเลอรี โฟลเดอร์ดาวน์โหลด)
 * เตรียมไฟล์ไว้ก่อนกด (useSavableImage) เพราะ Safari เปิดแผ่นแชร์ได้เฉพาะทันทีหลังกดปุ่ม
 */
import { useEffect, useState } from "react";

const SVG_SIZE = 1000;
const PAD = 48;

export const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("load"));
    img.src = src;
  });
}

/** โหลดรูปจากเว็บเรา แล้ววาดเป็น PNG พื้นขาว มีขอบขาวรอบ (สแกนง่าย) */
export async function toPngFile(url: string, name: string): Promise<File> {
  const res = await fetch(url, { credentials: "same-origin" });
  if (!res.ok) throw new Error(String(res.status));
  let blob = await res.blob();
  const svg = blob.type.includes("svg");
  if (svg) {
    // SVG ที่ไม่มีขนาดวาดลงผืนผ้าใบไม่ได้ในบางเบราว์เซอร์ → ใส่ขนาดให้
    let text = await blob.text();
    if (!/<svg[^>]*\swidth=/.test(text)) text = text.replace(/<svg\b/, `<svg width="${SVG_SIZE}" height="${SVG_SIZE}"`);
    blob = new Blob([text], { type: "image/svg+xml" });
  }
  const src = URL.createObjectURL(blob);
  try {
    const img = await loadImage(src);
    const w = svg ? SVG_SIZE : img.naturalWidth || SVG_SIZE;
    const h = svg ? SVG_SIZE : img.naturalHeight || SVG_SIZE;
    const canvas = document.createElement("canvas");
    canvas.width = w + PAD * 2;
    canvas.height = h + PAD * 2;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingEnabled = !svg;
    ctx.drawImage(img, PAD, PAD, w, h);
    const png = await new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("png"))), "image/png"));
    return new File([png], name.endsWith(".png") ? name : `${name}.png`, { type: "image/png" });
  } finally {
    URL.revokeObjectURL(src);
  }
}

function download(file: File) {
  const href = URL.createObjectURL(file);
  const a = document.createElement("a");
  a.href = href;
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 10_000);
}

/** "shared" = เปิดแผ่นแชร์แล้ว · "downloaded" = ดาวน์โหลดแล้ว · "cancelled" = ผู้ใช้ปิดแผ่นแชร์ */
export async function saveImageFile(file: File): Promise<"shared" | "downloaded" | "cancelled"> {
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (isIos() && nav.share && nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file] });
      return "shared";
    } catch (e: any) {
      if (e?.name === "AbortError") return "cancelled";
      // แชร์ไม่ได้ (เช่นเกินเวลาหลังกดปุ่ม) → ดาวน์โหลดแทน
    }
  }
  download(file);
  return "downloaded";
}

/** เตรียมไฟล์ PNG ไว้ตั้งแต่เปิดหน้า · url เปลี่ยน/เป็น null = เริ่มใหม่ */
export function useSavableImage(url: string | null, name: string): { file: File | null; prepare: () => Promise<File> } {
  const [file, setFile] = useState<File | null>(null);
  useEffect(() => {
    setFile(null);
    if (!url) return;
    let live = true;
    toPngFile(url, name).then(
      (f) => live && setFile(f),
      () => {}
    );
    return () => {
      live = false;
    };
  }, [url, name]);
  return { file, prepare: () => (file ? Promise.resolve(file) : toPngFile(url!, name)) };
}

/** รูป QR ที่บันทึก: กรอบตามมาตรฐานพร้อมเพย์ ชื่อบัญชี ยอด ชื่อร้านและเลขออเดอร์ */
export async function framePng(p: {
  qr: string;
  account: string;
  amount: string;
  foot: string;
  marks: { thaiqr: string | null; promptpay: string | null; qricon: string | null };
  file: string;
}): Promise<File> {
  const mark = (u: string | null) => (u ? loadImage(u).catch(() => null) : null);
  const res = await fetch(p.qr, { credentials: "same-origin" });
  if (!res.ok) throw new Error(String(res.status));
  let text = await res.text();
  if (!/<svg[^>]*\swidth=/.test(text)) text = text.replace(/<svg\b/, `<svg width="${SVG_SIZE}" height="${SVG_SIZE}"`);
  const src = URL.createObjectURL(new Blob([text], { type: "image/svg+xml" }));
  try {
    const [qr, head, pp, icon] = await Promise.all([
      loadImage(src),
      mark(p.marks.thaiqr),
      mark(p.marks.promptpay),
      mark(p.marks.qricon),
      document.fonts?.ready,
    ]);
    const W = 1080;
    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = 1560;
    const ctx = canvas.getContext("2d")!;
    const font = (w: number, px: number) => (ctx.font = `${w} ${px}px "Noto Sans Thai", sans-serif`);
    const mid = (img: HTMLImageElement, y: number, h: number, max = 700) => {
      const k = Math.min(h / img.naturalHeight, max / img.naturalWidth);
      ctx.drawImage(img, (W - img.naturalWidth * k) / 2, y + (h - img.naturalHeight * k) / 2, img.naturalWidth * k, img.naturalHeight * k);
    };
    const line = (s: string, y: number, w: number, px: number, color = "#111") => {
      ctx.fillStyle = color;
      while (px > 24 && (font(w, px), ctx.measureText(s).width > W - 120)) px -= 2;
      ctx.fillText(s, W / 2, y);
    };
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, W, canvas.height);
    ctx.fillStyle = "#00427A";
    ctx.fillRect(0, 0, W, 170);
    ctx.textAlign = "center";
    if (head) mid(head, 35, 100);
    else line("THAI QR PAYMENT", 105, 700, 54, "#fff");
    if (pp) mid(pp, 200, 110);
    else line("พร้อมเพย์ PromptPay", 275, 700, 48, "#00427A");
    ctx.imageSmoothingEnabled = false;
    const size = 780;
    const [x, y] = [(W - size) / 2, 335];
    ctx.drawImage(qr, x, y, size, size);
    ctx.imageSmoothingEnabled = true;
    if (icon) {
      const s = size * 0.16;
      ctx.fillStyle = "#fff";
      ctx.fillRect(W / 2 - s / 2 - 8, y + size / 2 - s / 2 - 8, s + 16, s + 16);
      ctx.drawImage(icon, W / 2 - s / 2, y + size / 2 - s / 2, s, s);
    }
    if (p.account) {
      line("ชื่อบัญชี", 1185, 400, 34, "#6e6e73");
      line(p.account, 1245, 700, 50);
    }
    line(p.amount, 1360, 700, 88);
    line(p.foot, 1460, 400, 38, "#6e6e73");
    const png = await new Promise<Blob>((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error("png"))), "image/png"));
    return new File([png], `${p.file}.png`, { type: "image/png" });
  } finally {
    URL.revokeObjectURL(src);
  }
}
