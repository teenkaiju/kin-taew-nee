/** ตัวอ่าน QR ในรูปแบบปลอม (ของจริงเป็น Durable Object): say = ข้อความ QR ที่ "อยู่ในรูป" · null = อ่านไม่ออก */
export function fakeSlipReader(say: () => string | null) {
  return { idFromName: (n: string) => n, get: () => ({ read: async () => say(), later: async () => {} }) };
}
