-- เลขที่บิลและเลขที่ใบเสร็จของค่าบริการ (เรียงในเดือน ไม่ซ้ำ) · เว็บจ่ายเงินของร้าน
ALTER TABLE platform_fees ADD COLUMN bill_no TEXT;
ALTER TABLE platform_fees ADD COLUMN receipt_no TEXT;
-- บิลที่ออกไปแล้ว: ให้เลขตามลำดับที่ออก
UPDATE platform_fees SET bill_no = 'KTN-' || (CAST(substr(month, 1, 4) AS INTEGER) + 543) || '-' || substr(month, 6, 2) || '-' ||
  printf('%04d', (SELECT COUNT(*) FROM platform_fees x WHERE x.month = platform_fees.month AND x.free = 0 AND x.rowid <= platform_fees.rowid))
WHERE free = 0;
CREATE UNIQUE INDEX idx_platform_fees_bill_no ON platform_fees(bill_no) WHERE bill_no IS NOT NULL;
CREATE UNIQUE INDEX idx_platform_fees_receipt_no ON platform_fees(receipt_no) WHERE receipt_no IS NOT NULL;
