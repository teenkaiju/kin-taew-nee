-- เก็บรูปสลิปใน D1 ระหว่างที่ยังไม่ได้เปิด R2 (รูปถูกย่อในเครื่องลูกค้าก่อนอัปโหลด)
CREATE TABLE slip_blobs (
  key TEXT PRIMARY KEY,
  content_type TEXT NOT NULL,
  data BLOB NOT NULL,
  created_at INTEGER NOT NULL
);
