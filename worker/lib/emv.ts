// EMVCo TLV + CRC16-CCITT ที่ใช้ทั้ง QR พร้อมเพย์และ QR บนสลิปธนาคาร

export function crc16(input: string): string {
  let crc = 0xffff;
  for (let i = 0; i < input.length; i++) {
    crc ^= input.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) {
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

export function tlv(tag: string, value: string): string {
  return tag + String(value.length).padStart(2, "0") + value;
}

/** แยก TLV ระดับเดียว คืน null ถ้ารูปแบบผิด */
export function parseTlv(input: string): Map<string, string> | null {
  const out = new Map<string, string>();
  let i = 0;
  while (i < input.length) {
    if (i + 4 > input.length) return null;
    const tag = input.slice(i, i + 2);
    const len = Number(input.slice(i + 2, i + 4));
    if (!Number.isInteger(len) || i + 4 + len > input.length) return null;
    out.set(tag, input.slice(i + 4, i + 4 + len));
    i += 4 + len;
  }
  return out;
}
