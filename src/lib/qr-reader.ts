/** อ่าน QR จากภาพกล้องหรือรูป ในเครื่องเท่านั้น · ใช้ตัวอ่านของเบราว์เซอร์ก่อน ไม่มีค่อยโหลด jsQR */
type Detect = (src: HTMLVideoElement | ImageBitmap) => Promise<string | null>;

const size = (s: HTMLVideoElement | ImageBitmap): [number, number] => (s instanceof HTMLVideoElement ? [s.videoWidth, s.videoHeight] : [s.width, s.height]);

export async function qrReader(): Promise<Detect> {
  const Native = (globalThis as any).BarcodeDetector;
  if (Native) {
    try {
      if ((await Native.getSupportedFormats?.())?.includes("qr_code")) {
        const d = new Native({ formats: ["qr_code"] });
        return async (src) => ((await d.detect(src))[0]?.rawValue as string) || null;
      }
    } catch {
      // ใช้ไม่ได้จริง: ไปทาง jsQR
    }
  }
  const mod: any = await import("jsqr");
  const jsQR = mod.default ?? mod;
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  return async (src) => {
    const [w, h] = size(src);
    if (!ctx || !w || !h) return null;
    // ภาพกล้องย่อเหลือ 640 พอสำหรับ QR ที่ถือใกล้ และไม่กินเครื่อง · รูปจากคลัง QR อาจเล็ก จึงใช้ใหญ่กว่า
    const scale = Math.min(1, (src instanceof HTMLVideoElement ? 640 : 1400) / Math.max(w, h));
    canvas.width = Math.round(w * scale);
    canvas.height = Math.round(h * scale);
    ctx.drawImage(src, 0, 0, canvas.width, canvas.height);
    const hit = jsQR(ctx.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height, { inversionAttempts: "dontInvert" });
    return (hit?.data as string) || null;
  };
}
