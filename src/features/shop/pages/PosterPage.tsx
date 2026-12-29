/** โปสเตอร์และ QR ของร้าน: เลือกขนาด เลือกข้อความ แล้วบันทึกรูปหรือพิมพ์ · วาดในเครื่อง (src/lib/poster.ts) */
import { useEffect, useRef, useState } from "react";
import { Link } from "@/app/router.tsx";
import { api } from "@/lib/api.ts";
import { toast } from "@/lib/motion.tsx";
import { t } from "@/lib/i18n.ts";
import { drawPoster, POSTER_SIZE, type PosterKind } from "@/lib/poster.ts";
import { customerOriginFrom, shopQrUrl } from "@shared/table.ts";
import type { MyShop } from "@/features/shop/ShopApp.tsx";
import { Glyph } from "@/features/shop/icons.tsx";

const KINDS: [PosterKind, string][] = [
  ["a4", "A4 ติดหน้าร้าน"],
  ["table", "ป้ายตั้งโต๊ะ"],
  ["social", "โพสต์โซเชียล"],
];
type Words = { key: string; headline: string; sub?: string; note?: string };

export default function PosterPage({ shop }: { shop: MyShop }) {
  const [kind, setKind] = useState<PosterKind>("a4");
  const [codes, setCodes] = useState<{ code: string; description: string; audience: string }[]>([]);
  const [pick, setPick] = useState("skip");
  const [busy, setBusy] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const url = shopQrUrl(customerOriginFrom(location.origin), shop.id);
  useEffect(() => {
    api<{ codes: typeof codes }>(`/shops/${shop.id}/codes`).then(
      (r) => setCodes(r.codes.slice(0, 3)),
      () => {}
    );
  }, [shop.id]);

  // ข้อความบนป้ายเป็นภาษาไทยเสมอ (ลูกค้าอ่าน) เหมือนป้าย QR โต๊ะ
  const words: Words[] = [
    { key: "skip", headline: "สั่งก่อน ไม่ต้องต่อคิว" },
    { key: "menu", headline: "สแกนดูเมนู สั่งได้เลย" },
    ...codes.map((c) => ({
      key: c.code,
      headline: c.audience === "new" ? `สั่งครั้งแรก ${c.description}` : c.description,
      sub: `ใส่โค้ด ${c.code} ตอนสั่ง`,
      note: t("ใช้โค้ด {0} ที่เปิดอยู่ ปิดโค้ดแล้วต้องเปลี่ยนป้าย", { 0: c.code }),
    })),
  ];
  const now = words.find((w) => w.key === pick) ?? words[0];

  useEffect(() => {
    let live = true;
    // ฟอนต์ต้องโหลดก่อน ไม่งั้นรูปที่บันทึกเป็นฟอนต์ของเครื่อง
    const fonts = document.fonts ? Promise.all(["400", "500", "600"].map((w) => document.fonts.load(`${w} 40px "Noto Sans Thai"`, "ก1a"))) : Promise.resolve();
    fonts
      .catch(() => {})
      .then(() => {
        if (live && canvas.current)
          drawPoster(canvas.current, kind, url, { headline: now.headline, sub: now.sub, shop: shop.name, hint: "สแกนเพื่อดูเมนูและสั่ง", app: "กินแถวนี้" });
      });
    return () => {
      live = false;
    };
  }, [kind, url, now.headline, now.sub, shop.name]);

  async function save() {
    setBusy(true);
    try {
      const blob = await new Promise<Blob | null>((done) => canvas.current!.toBlob(done, "image/png"));
      if (!blob) throw new Error(t("สร้างรูปไม่ได้ ลองใหม่"));
      const file = new File([blob], `kin-taew-nee-${kind}.png`, { type: "image/png" });
      // มือถือ: แผ่นแชร์ของเครื่องบันทึกลงคลังรูปได้ · คอม: ดาวน์โหลด
      if (matchMedia("(pointer: coarse)").matches && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file] });
        return;
      }
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = file.name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
    } catch (e: any) {
      // กดปิดแผ่นแชร์ = ไม่ต้องบอกอะไร
      if (e?.name !== "AbortError") toast(e.message);
    } finally {
      setBusy(false);
    }
  }

  /** พิมพ์จากรูปที่วางนอกแอป: กระดาษกว้างกว่ามือถือ หน้าแอปจึงสลับเป็นจอกว้างกลางคัน ป้ายที่วาดไว้หาย */
  async function print() {
    if (!canvas.current) return;
    document.querySelectorAll("body > .pp-print").forEach((x) => x.remove());
    const img = new Image();
    img.className = "pp-print";
    img.alt = "";
    img.src = canvas.current.toDataURL("image/png");
    document.body.appendChild(img);
    await img.decode().catch(() => {});
    window.addEventListener("afterprint", () => img.remove(), { once: true });
    window.print();
  }

  const [w, h] = POSTER_SIZE[kind];
  return (
    <div className="sa-page pp-page">
      <div className="stack">
        <h1>{t("โปสเตอร์และ QR ร้าน")}</h1>
        <p className="muted">{t("ลูกค้าสแกนแล้วเปิดหน้าร้านคุณ ดูเมนูได้ก่อนสมัคร")}</p>
      </div>
      <div className="sa-segs" role="tablist" aria-label={t("ขนาดป้าย")}>
        {KINDS.map(([k, label]) => (
          <button key={k} type="button" role="tab" aria-selected={kind === k} onClick={() => setKind(k)}>
            {t(label)}
          </button>
        ))}
      </div>
      <canvas ref={canvas} className={`pp-paper ${kind}`} style={{ aspectRatio: `${w} / ${h}` }} role="img" aria-label={`${now.headline} · ${shop.name}`} />
      <fieldset className="sa-card pp-words">
        <legend>{t("ข้อความบนป้าย")}</legend>
        {words.map((x) => (
          <label key={x.key} className={x.key === now.key ? "on" : ""}>
            <input type="radio" name="poster-words" checked={x.key === now.key} onChange={() => setPick(x.key)} />
            <span className="txt">
              <strong>{x.headline}</strong>
              {x.note && <span>{x.note}</span>}
            </span>
          </label>
        ))}
        {!codes.length && (
          <span className="small muted">
            {t("อยากใส่ส่วนลดบนป้าย")} <Link href="/shop/discounts">{t("สร้างโค้ดส่วนลดก่อน")}</Link>
          </span>
        )}
      </fieldset>
      <div className="sa-ready-go two">
        <button type="button" className="sa-go" disabled={busy} onClick={save}>
          <Glyph name="save" />
          {t("บันทึกรูป")}
        </button>
        <button type="button" className="sv2-btn" onClick={print}>
          <Glyph name="slip" />
          {t("พิมพ์หรือ PDF")}
        </button>
      </div>
      <p className="small muted">
        {t("QR ติดแต่ละโต๊ะอยู่ที่")} <Link href="/shop/tables">{t("พิมพ์ QR โต๊ะ")}</Link>
      </p>
    </div>
  );
}
