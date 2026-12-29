/** ป้ายร้านพร้อม QR วาดในเครื่องด้วย canvas (ไม่ส่งรูปไปไหน) · iOS วาดแบบเดียวกันใน Views/PosterView.swift */
import { encode } from "uqr";

export type PosterKind = "a4" | "table" | "social";
/** พิกเซล: A4 และป้ายตั้งโต๊ะ (A6) ที่ 300 dpi · โพสต์จัตุรัส */
export const POSTER_SIZE: Record<PosterKind, [w: number, h: number]> = { a4: [2480, 3508], table: [1240, 1748], social: [1080, 1080] };

const FONT = '"Noto Sans Thai", system-ui, sans-serif';

/** แยกคำ (ไทยไม่มีเว้นวรรค จึงให้เบราว์เซอร์แยกให้ ถ้าทำได้) */
function wordsOf(text: string): string[] {
  const Seg = (Intl as { Segmenter?: typeof Intl.Segmenter }).Segmenter;
  return Seg ? [...new Seg("th", { granularity: "word" }).segment(text)].map((s) => s.segment) : text.split(/(?<= )/u);
}

/**
 * แบ่งไม่เกิน max บรรทัดให้พอดีความกว้าง · บรรทัดยาวใกล้กัน ไม่เหลือคำเดียวค้างบรรทัดท้าย
 * ตัดที่เว้นวรรคก่อน ตัดกลางวลีเมื่อจำเป็น · ไม่มีทางพอดี = null (ผู้เรียกลดขนาดตัวอักษร)
 */
export function wrapWords(text: string, width: (line: string) => number, room: number, max: number): string[] | null {
  const whole = text.trim();
  if (width(whole) <= room) return [whole];
  if (max < 2) return null;
  for (const parts of [whole.split(/(?<= )/u), wordsOf(whole)]) {
    let best: { lines: string[]; widest: number } | null = null;
    for (let i = 1; i < parts.length; i++) {
      const first = parts.slice(0, i).join("").trim();
      const rest = wrapWords(parts.slice(i).join(""), width, room, max - 1);
      if (!first || !rest || width(first) > room) continue;
      const widest = Math.max(width(first), ...rest.map(width));
      if (!best || widest < best.widest) best = { lines: [first, ...rest], widest };
    }
    if (best) return best.lines;
  }
  return null;
}

export type PosterText = { headline: string; sub?: string; shop: string; hint: string; app: string };

export function drawPoster(canvas: HTMLCanvasElement, kind: PosterKind, url: string, text: PosterText) {
  const [w, h] = POSTER_SIZE[kind];
  canvas.width = w;
  canvas.height = h;
  const c = canvas.getContext("2d");
  if (!c) return;
  const u = w / 100;
  const square = kind === "social";
  c.fillStyle = "#C2410C";
  c.fillRect(0, 0, w, h);
  c.textAlign = "center";
  c.textBaseline = "alphabetic";
  c.fillStyle = "#FFFFFF";

  /** จัดข้อความให้พอดีจำนวนบรรทัด (ยาวเกิน = ลดขนาดตัวอักษร) */
  const fit = (s: string, size: number, weight: number, max: number) => {
    for (let px = size * u; ; px *= 0.92) {
      c.font = `${weight} ${px}px ${FONT}`;
      const lines = wrapWords(s, (l) => c.measureText(l).width, 88 * u, max);
      if (lines || px < u) return { lines: lines ?? [s], font: c.font, px, height: px * 1.35 * (lines?.length ?? 1) };
    }
  };
  /** เขียนกลางหน้า เริ่มที่ top · คืนตำแหน่งท้ายข้อความ */
  const write = (f: ReturnType<typeof fit>, top: number) => {
    c.font = f.font;
    f.lines.forEach((l, i) => c.fillText(l, w / 2, top + f.px * (1 + i * 1.35)));
    return top + f.height;
  };

  // วัดท้ายป้ายก่อน แล้ว QR ใช้ที่ที่เหลือตรงกลาง (ชื่อร้านยาวไม่ทับบรรทัดล่าง)
  const name = fit(text.shop, square ? 6 : 8, 600, 2);
  const hint = fit(text.hint, square ? 3.6 : 4.4, 400, 1);
  const app = square ? null : fit(text.app, 3.4, 500, 1);
  const foot = name.height + hint.height + (square ? 4 : 7) * u + (app ? app.height + 3 * u : 0);

  let y = write(fit(text.headline, square ? 8 : 11, 600, 2), (square ? 4 : 8) * u);
  if (text.sub) y = write(fit(text.sub, square ? 4 : 5, 500, 1), y + 1 * u);

  // กล่องขาว: QR ต้องมีขอบขาวรอบ ๆ อย่างน้อย 4 ช่อง จึงสแกนติดง่าย
  const side = Math.min((square ? 50 : 68) * u, h - y - foot - 4 * u);
  const top = y + (h - foot - y - side) / 2;
  const left = (w - side) / 2;
  c.beginPath();
  c.roundRect(left, top, side, side, 4 * u);
  c.fill();
  const qr = encode(url, { ecc: "M", border: 4 });
  const cell = Math.floor(side / qr.data.length);
  const pad = (side - cell * qr.data.length) / 2;
  c.fillStyle = "#111111";
  qr.data.forEach((row, r) => row.forEach((on, k) => on && c.fillRect(Math.round(left + pad) + k * cell, Math.round(top + pad) + r * cell, cell, cell)));

  c.fillStyle = "#FFFFFF";
  y = write(hint, write(name, h - foot + 1 * u) + 1 * u);
  if (app) write(app, y + 3 * u);
}
