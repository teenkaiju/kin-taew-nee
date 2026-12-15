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
