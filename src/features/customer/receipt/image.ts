/** วาดใบเสร็จเป็นรูป PNG ในเครื่อง ไม่ส่งข้อมูลออก · หน้าตาเดียวกับ ReceiptPaper แบบสว่างเสมอ */
import { t } from "@/lib/i18n.ts";
import { NAME, PINTO } from "./logo.ts";
import type { ReceiptView } from "./model.ts";

/** สีเดียวกับ styles/receipt.css (canvas อ่านตัวแปร CSS เองไม่ได้) */
const C = {
  page: "#f5f5f4",
  paper: "#ffffff",
  tint: "#fff4ed",
  brand: "#c2410c",
  dash: "#f2c4ab",
  ink: "#1c1917",
  muted: "#57534e",
  line: "#e7e5e4",
  ok: "#15803d",
  wait: "#c2410c",
};
const W = 400;
const EDGE = 21;
const PAD = 24;
const NOTCH = 10;
const LEFT = EDGE + PAD;
const RIGHT = W - EDGE - PAD;

/** ตัดบรรทัดตามคำ (ภาษาไทยไม่มีเว้นวรรค) · คำเดียวยาวเกินบรรทัด = ตัดกลางคำ */
export function wrapText(text: string, max: number, width: (s: string) => number): string[] {
  const words =
    typeof Intl !== "undefined" && "Segmenter" in Intl
      ? [...new Intl.Segmenter("th", { granularity: "word" }).segment(text)].map((s) => s.segment)
      : text.split(/(?<=\s)/);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    if (width(line + word) <= max) {
      line += word;
      continue;
    }
    if (line.trim()) lines.push(line.trimEnd());
    line = word.trimStart();
    while (width(line) > max) {
      let n = line.length;
      while (n > 1 && width(line.slice(0, n)) > max) n--;
      lines.push(line.slice(0, n));
      line = line.slice(n);
    }
  }
  if (line.trim()) lines.push(line.trimEnd());
  return lines.length ? lines : [""];
}

/** วาดจากบนลงล่าง · paint = false วัดอย่างเดียว · คืนความสูงทั้งรูป ขอบล่างของหัว และขอบล่างของกระดาษ */
function layout(g: CanvasRenderingContext2D, v: ReceiptView, paint: boolean) {
  let y = EDGE;
  const font = (px: number, bold = false) => (g.font = `${bold ? 600 : 400} ${px}px "Noto Sans Thai", system-ui, sans-serif`);
  const width = (s: string) => g.measureText(s).width;
  /** ข้อความ 1 บรรทัดในกรอบสูง h · ตำแหน่งตัวอักษรเท่ากับบนเว็บ */
  const put = (s: string, x: number, top: number, h: number, px: number, align: CanvasTextAlign, color: string) => {
    if (!paint) return;
    g.fillStyle = color;
    g.textAlign = align;
    g.textBaseline = "alphabetic";
    g.fillText(s, x, top + h / 2 + px * 0.34);
  };
  const center = (s: string, px: number, lh: number, bold: boolean, color: string) => {
    font(px, bold);
    for (const l of wrapText(s, RIGHT - LEFT, width)) {
      put(l, W / 2, y, px * lh, px, "center", color);
      y += px * lh;
    }
  };
  const row = (a: string, b: string, px: number, left: string, right: string, sub?: string) => {
    font(px);
    const h = px * 1.5;
    // ค่าขวายาว (เหตุผลที่ร้านยกเลิก) ตัดบรรทัดได้ ไม่เกินสองในสามของความกว้าง
    const values = wrapText(b, (RIGHT - LEFT) * 0.66, width);
    const gap = RIGHT - LEFT - Math.max(...values.map(width)) - 16;
    const names = wrapText(a, gap, width);
    values.forEach((l, i) => put(l, RIGHT, y + i * h, h, px, "right", right));
    names.forEach((l, i) => put(l, LEFT, y + i * h, h, px, "left", left));
    let end = y + names.length * h;
    if (sub) {
      font(13);
      for (const l of wrapText(sub, gap, width)) {
        put(l, LEFT, end, 19.5, 13, "left", C.muted);
        end += 19.5;
      }
    }
    y = Math.max(end, y + values.length * h);
  };
  /** รอยฉีก: เส้นประกับรอยเว้าสองข้าง */
  const tear = () => {
    if (paint) {
      g.fillStyle = C.page;
      for (const x of [EDGE, W - EDGE]) {
        g.beginPath();
        g.arc(x, y + NOTCH, NOTCH, 0, Math.PI * 2);
        g.fill();
      }
      g.strokeStyle = C.dash;
      g.lineWidth = 2;
      g.setLineDash([6, 4]);
      g.beginPath();
      g.moveTo(EDGE + 20, y + NOTCH);
      g.lineTo(W - EDGE - 20, y + NOTCH);
      g.stroke();
      g.setLineDash([]);
    }
    y += NOTCH * 2;
  };
  const logo = () => {
    if (!paint) return;
    const wide = 20.8 + 7 + 68.6;
    const x = (W - wide) / 2;
    const at = (box: readonly number[], px: number, py: number, h: number, draw: () => void) => {
      g.save();
      g.translate(px, py);
      g.scale(h / box[3], h / box[3]);
      g.translate(-box[0], -box[1]);
      draw();
      g.restore();
    };
    at(PINTO.box, x, y, 24, () => {
      g.strokeStyle = g.fillStyle = C.brand;
      g.lineWidth = PINTO.stroke;
      g.lineCap = "round";
      g.stroke(new Path2D(PINTO.line));
      g.fill(new Path2D(PINTO.fill));
      g.lineCap = "butt";
    });
    at(NAME.box, x + 27.8, y + 2.5, 19, () => {
      g.fillStyle = C.brand;
      g.fill(new Path2D(NAME.fill));
    });
  };

  // หัว
  y += 20;
  logo();
  y += 24 + 16;
  center(v.shop, 16, 1.5, true, C.ink);
  const top = y;
  center(v.amount, 44, 1.25, true, v.struck ? C.muted : C.ink);
  if (v.struck && paint) {
    font(44, true);
    const w = width(v.amount);
    g.fillStyle = C.muted;
    g.fillRect((W - w) / 2, top + 30, w, 3);
  }
  center(v.status, 14, 1.5, true, v.tone === "ok" ? C.ok : v.tone === "wait" ? C.wait : C.muted);
  y += 18;
  const head = y + NOTCH;
  tear();

  // รายการ
  y += 14;
  let first = true;
  const gap = (n: number) => {
    if (!first) y += n;
    first = false;
  };
  v.items.forEach((i, n) => {
    gap(n ? 10 : 0);
    row(i.name, i.price, 15, C.ink, C.ink, i.sub);
  });
  if (v.extras.length) {
    gap(16);
    font(13);
    put(t("เพิ่มในแชท"), LEFT, y, 19.5, 13, "left", C.muted);
    y += 19.5;
    v.extras.forEach((i, n) => {
      y += n ? 10 : 2;
      row(i.name, i.price, 15, C.ink, C.ink);
    });
  }
  if (v.fees.length) {
    y += 16;
    if (paint) {
      g.fillStyle = C.line;
      g.fillRect(LEFT, y, RIGHT - LEFT, 1);
    }
    y += 17;
    v.fees.forEach((i, n) => {
      y += n ? 6 : 0;
      row(i.name, i.price, 14, C.muted, C.muted);
    });
  }
  y += 22;
  tear();

  // ท้าย
  y += 12;
  v.meta.forEach(([a, b], n) => {
    y += n ? 6 : 0;
    row(a, b, 14, C.muted, C.ink);
  });
  y += 24;
  const paper = y;
  y += 12;
  center(t("ไม่ใช่ใบกำกับภาษี"), 13, 1.5, false, C.muted);
  y += 18;
  return { height: Math.ceil(y), head, paper };
}

export async function drawReceipt(v: ReceiptView, code: string): Promise<File> {
  // ฟอนต์ของเว็บต้องโหลดเสร็จก่อน ไม่งั้นรูปได้ฟอนต์ของเครื่อง
  await Promise.all(["400", "600"].map((w) => document.fonts?.load(`${w} 16px "Noto Sans Thai"`, "กA฿"))).catch(() => {});
  const c = document.createElement("canvas");
  const g = c.getContext("2d")!;
  const { height: H, head, paper } = layout(g, v, false);
  // รายการยาวมาก: ลดความละเอียด ไม่ให้เกินขนาดที่ iPhone วาดได้
  const scale = Math.min(3, 12000 / H);
  c.width = Math.round(W * scale);
  c.height = Math.round(H * scale);
  g.scale(scale, scale);
  g.fillStyle = C.page;
  g.fillRect(0, 0, W, H);
  // กระดาษขาว และหัวสีอ่อนถึงกลางรอยฉีกแรก
  g.save();
  g.beginPath();
  // ไม่ใช้ roundRect เพราะ Safari รุ่นเก่ากว่า 16 ไม่มี
  const [x1, x2, r] = [EDGE, W - EDGE, 24];
  g.moveTo(x1 + r, EDGE);
  g.arcTo(x2, EDGE, x2, paper, r);
  g.arcTo(x2, paper, x1, paper, r);
  g.arcTo(x1, paper, x1, EDGE, r);
  g.arcTo(x1, EDGE, x2, EDGE, r);
  g.clip();
  g.fillStyle = C.paper;
  g.fillRect(0, 0, W, H);
  g.fillStyle = C.tint;
  g.fillRect(0, 0, W, head);
  g.restore();
  layout(g, v, true);
  const blob = await new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("png"))), "image/png"));
  return new File([blob], `receipt-${code}.png`, { type: "image/png" });
}
