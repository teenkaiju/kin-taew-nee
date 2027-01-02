/** ขนาดรูป (พิกเซล) จากหัวไฟล์ PNG หรือ JPEG · อ่านไม่ได้ = null */
export function imageSize(buf: ArrayBuffer): { w: number; h: number } | null {
  const v = new DataView(buf);
  if (buf.byteLength > 24 && v.getUint32(0) === 0x89504e47) return { w: v.getUint32(16), h: v.getUint32(20) };
  if (buf.byteLength < 4 || v.getUint16(0) !== 0xffd8) return null;
  let at = 2;
  while (at + 9 < buf.byteLength) {
    if (v.getUint8(at) !== 0xff) return null;
    const m = v.getUint8(at + 1);
    // ช่วงที่บอกขนาด: SOF0–15 ยกเว้น DHT (C4) JPG (C8) และ DAC (CC)
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { w: v.getUint16(at + 7), h: v.getUint16(at + 5) };
    at += m === 0xff ? 1 : 2 + v.getUint16(at + 2);
  }
  return null;
}
