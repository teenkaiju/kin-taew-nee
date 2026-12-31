/** ยอดเงินในแชทแบบสั้น เช่น 1,250฿ (รับเป็นสตางค์) */
export const satangText = (satang: number) => `${(satang / 100).toLocaleString("th-TH")}฿`;
