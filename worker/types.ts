export type Env = {
  DB: D1Database;
  /** ฐานเสริม (services/db-split.ts) · ไม่ผูก = ตารางอยู่ฐานหลัก */
  DB_NOTICES?: D1Database;
  DB_STATS?: D1Database;
  DB_CHAT?: D1Database;
  DB_ARCHIVE?: D1Database;
  DB_PLACES?: D1Database;
  /** ฐานหลักตัวจริง ใส่ให้โดย withSplit (สำรองและย้ายข้อมูลใช้) */
  DB_MAIN?: D1Database;
  /** ฐานเสริมที่เปิดใช้ เช่น "notices,stats" · ว่าง = ใช้ฐานหลักฐานเดียว */
  DB_SPLIT?: string;
  BACKUPS?: R2Bucket; // R2 kin-taew-nee-backups สำรองข้อมูลทุกคืน (ไม่มี = ไม่สำรอง)
  SLIPS?: R2Bucket; // R2 kin-taew-nee-slips (ไม่มี = เก็บใน D1 ตาราง slip_blobs เช่นตอนทดสอบ)
  /** Workers AI: อ่านยอดเงินบนสลิป (ไม่มี = ไม่รู้ยอด สลิปไม่ผ่านอัตโนมัติ ร้านตรวจเอง) */
  AI?: Ai;
  ASSETS: Fetcher;
  APP_URL: string;
  ADMIN_EMAILS: string;
  DEV_LOGIN: string;
  QR_TTL_MIN: string;
  ROAD_FACTOR: string;
  DEV_LOGIN_CODE?: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  /** Client ID ของแอป Android/iOS (คั่นด้วยจุลภาค ไม่ใช่ความลับ) สำหรับตรวจ ID token จากแอป · Client ID เว็บใช้ได้อยู่แล้ว */
  GOOGLE_APP_CLIENT_IDS?: string;
  LINE_CHANNEL_ID?: string;
  LINE_CHANNEL_SECRET?: string;
  /** ส่งอีเมล (รหัสยืนยันสมัคร/ลืมรหัสผ่าน): "brevo" หรือ "resend" · ไม่ตั้ง = ปิดสมัครด้วยอีเมล (docs/RUNBOOK.md) */
  EMAIL_PROVIDER?: string;
  /** secret: API key ของผู้ให้บริการอีเมล */
  EMAIL_API_KEY?: string;
  /** ผู้ส่ง เช่น "กินแถวนี้ <noreply@example.com>" (Brevo: อีเมลที่ยืนยันใน Brevo แล้ว) */
  EMAIL_FROM?: string;
  /** Sign in with Apple จากแอป iOS: Bundle ID ที่รับเป็น aud ของ identity token (คั่นด้วยจุลภาค ไม่ใช่ความลับ) */
  APPLE_APP_CLIENT_IDS?: string;
  /** ยกเลิกสิทธิ์ Apple ตอนลบบัญชี (services/apple-revoke.ts): Team ID, Key ID และไฟล์ .p8 ของกุญแจ Sign in with Apple (secret ทั้งสามค่า) · ไม่ตั้ง = ข้าม */
  APPLE_TEAM_ID?: string;
  APPLE_KEY_ID?: string;
  APPLE_KEY_P8?: string;
  /** "true" = เปิดปุ่ม "เข้าใช้แบบทดลอง" (บัญชีลูกค้าทดลอง/ร้านทดลอง) · ปิดด้วย "false" ใน wrangler.jsonc */
  DEMO_LOGIN?: string;
  /** Web Push: กุญแจสาธารณะ (base64url) อยู่ใน vars, กุญแจลับ (JWK) เป็น secret */
  VAPID_PUBLIC_KEY?: string;
  VAPID_PRIVATE_JWK?: string;
  /** ห้องแชทเรียลไทม์ (Durable Object ChatRoom ใน worker/do/chat-room.ts) · ไม่มี = แอปดึงแบบเดิม */
  CHAT?: DurableObjectNamespace<import("./do/chat-room.ts").ChatRoom>;
  /** อ่าน QR จากรูปสลิปที่เซิร์ฟเวอร์ (Durable Object SlipReader) · ไม่มี = สลิปไม่ผ่านอัตโนมัติ */
  SLIP_QR?: DurableObjectNamespace<import("./do/slip-reader.ts").SlipReader>;
  /** secret: กุญแจ SlipXPay ถามธนาคารว่าสลิปโอนจริงไหม (services/slip-bank.ts) · ไม่ตั้ง = ใช้ระบบตรวจของเราอย่างเดียว */
  SLIPXPAY_API_KEY?: string;
  /** แจ้งเตือนแอป Android (FCM HTTP v1): JSON ของ service account จาก Firebase (secret) · ไม่ตั้ง = ไม่ส่ง */
  FCM_SERVICE_ACCOUNT?: string;
  /** แจ้งเตือนสดบน iPhone (worker/lib/apns.ts): กุญแจ .p8 จาก Apple Developer (secret) · ไม่ตั้งครบ 3 ตัว = ไม่ส่ง */
  APNS_KEY?: string;
  APNS_KEY_ID?: string;
  APNS_TEAM_ID?: string;
  /** กุญแจเข้ารหัสข้อมูลเงิน (secret, base64 32 ไบต์) — ดู worker/lib/vault.ts */
  DATA_KEY?: string;
  /** กุญแจใหม่ระหว่างเปลี่ยนกุญแจ (lib/vault.ts, services/rekey.ts) */
  DATA_KEY_2?: string;
  /** อ่านโควตารายวันของ Cloudflare (secret ทั้งคู่ · token สิทธิ์ Account Analytics: Read อย่างเดียว) · ไม่ตั้ง = เห็นแค่พื้นที่ฐานข้อมูล */
  CF_ANALYTICS_TOKEN?: string;
  CF_ACCOUNT_ID?: string;
};

export type User = {
  id: string;
  email: string;
  name: string;
  avatar_url: string | null;
  role: "customer" | "admin";
  phone: string | null;
  verify_mode: number;
  clean_orders_since_flag: number;
  suspended_at: number | null;
  nickname?: string | null;
  home_note?: string | null;
  terms_version?: string | null;
  shop_terms_version?: string | null;
  promo_opt_in?: number;
  /** บัญชีทดลอง (ใช้ร่วมกันทุกคนที่กด "เข้าใช้แบบทดลอง") */
  is_demo?: number;
  suspend_note?: string | null;
  /** ลบบัญชีแล้ว (ข้อมูลส่วนตัวถูกล้าง · migration 0028) */
  deleted_at?: number | null;
  /** ใช้งานล่าสุด (อัปเดตจาก /api/me ไม่เกินชั่วโมงละครั้ง · migration 0032) */
  last_seen_at?: number | null;
  /** Sign in with Apple: sub ของ Apple ที่ผูกกับบัญชีนี้ */
  apple_sub?: string | null;
  /** รหัสชวนเพื่อน · ข้อมูลการกิน (JSON) · หมวดแจ้งเตือนที่ปิด (JSON) · migration 0039 */
  invite_code?: string | null;
  diet_json?: string | null;
  notify_prefs?: string | null;
};

/** ช่องทางที่ใช้เข้าสู่ระบบของ session นี้ (session เก่าก่อน migration 0017 เป็น null) */
export type LoginVia = "google" | "line" | "apple" | "email" | "dev" | "demo" | "suspended" | null;

/** โหมดช่วยแก้ร้าน: แอดมินที่ร้านอนุญาตแล้ว (ดู services/help.ts) */
export type HelpCtx = { shopId: string; grantId: string; adminId: string; expiresAt: number };
/** รายละเอียดเพิ่มให้บันทึกการกระทำของแอดมิน (route ตั้งค่า middleware เขียน) */
export type AuditNote = { kind?: string; target_type?: string; target_id?: string; detail?: string };
/** บทบาทในร้าน: เจ้าของ / หน้าร้าน-ครัว / พนักงานส่ง */
export type StaffRole = "owner" | "front" | "delivery";
/** ร้านที่ผู้ใช้ทำงานอยู่ (ตั้งโดย staffGuard ใน services/staff.ts) */
export type StaffCtx = { shopId: string; role: StaffRole };
export type AppEnv = {
  Bindings: Env;
  Variables: {
    user: User | null;
    via?: LoginVia;
    /** เข้าด้วย access token ของแอป: grant (เครื่อง) ไหน */
    grantId?: string;
    /** ส่ง Bearer มาแต่หมดอายุหรือใช้ไม่ได้ */
    tokenError?: boolean;
    adminReauth?: boolean;
    help?: HelpCtx;
    audit?: AuditNote;
    staff?: StaffCtx;
    /** รหัสข้อความที่คิดจากรหัสของแอป ส่งซ้ำแล้วไม่ขึ้นสองครั้ง (lib/send-once.ts) */
    sendId?: string;
    /** ข้อความตัวอักษรที่เพิ่งบันทึก ส่งไปกับสัญญาณให้อีกฝั่งเห็นทันที */
    sent?: import("./lib/chat-signal.ts").ChatMsg;
    /** /api/shop/*: ร้านที่โหลดมาพร้อม session (services/shop-context.ts) */
    preShop?: import("./services/shop-context.ts").PreShop;
    /** ใช้ได้เฉพาะใน route ที่ใส่ withShop / withApproved / withOrder ไว้ก่อน (services/shop-access.ts · มีเทสต์คุม) */
    shop: Shop;
    /** ใช้ได้เฉพาะใน route ที่ใส่ withOrder ไว้ก่อน */
    order: Order;
  };
};

export type Shop = {
  approved_at: number | null;
  token_balance: number;
  /** 1 = ร้านทดลอง (ไม่ขึ้นในรายการ รับออเดอร์จากบัญชีทดลองเท่านั้น) */
  /** ตรวจสลิปลูกค้ากับธนาคาร: เปิดอยู่ไหม และตรวจไปกี่ใบในเดือน slip_bank_month */
  slip_bank?: number;
  slip_bank_month?: string | null;
  slip_bank_used?: number;
  /** เคยมีสลิปที่ธนาคารยืนยันว่าเข้าบัญชีที่ตั้งไว้แล้ว */
  slip_bank_good?: number;
  demo_only?: number;
  /** ชวนร้านเพื่อน: รหัสชวนของร้านนี้ · ร้านที่ชวนมา · เวลาที่จ่าย Token ให้ผู้ชวนแล้ว */
  ref_code?: string | null;
  referred_by?: string | null;
  referral_paid_at?: number | null;
  fee_overdue: number;
  /** แจ้ง "ไม่ได้รับเงิน" ผิดกี่ครั้ง */
  false_reports?: number;
  /** เดือนสุดท้ายที่ใช้ฟรี (YYYY-MM) */
  free_until?: string | null;
  signup_code?: string | null;
  hours?: string | null;
  closed_until?: number;
  /** วันหยุดที่ตั้งไว้ JSON [{from,to,note}] (shared/closures.ts) */
  closures?: string | null;
  /** แอดมินซ่อน/ระงับ (shared/shop-hold.ts) */
  admin_hold?: "hidden" | "suspended" | null;
  admin_hold_until?: number | null;
  admin_hold_reason?: string | null;
  admin_hold_at?: number | null;
  rating_sum?: number;
  rating_count?: number;
  image_key?: string | null;
  cuisine?: string | null;
  /** หมวดหน้าแรกที่ร้านเลือกเอง (JSON) · null = จัดจากชื่อเมนู */
  food_groups?: string | null;
  /** นาทีต่อออเดอร์ ใช้ประมาณเวลารอคิว */
  queue_minutes?: number;
  /** ใช้นาทีต่อออเดอร์อัตโนมัติ (คำนวณจากเวลาพร้อมจริง) */
  queue_auto?: number;
  queue_minutes_auto?: number | null;
  queue_auto_at?: number | null;
  /** ออเดอร์นัดรับได้ต่อช่วง 15 นาที (0 = ไม่เปิดให้นัด) */
  slot_capacity?: number;
  /** จ่ายตรงกับร้านผ่านเป๋าตัง */
  payshop_enabled?: number;
  payshop_pickup?: number;
  payshop_dinein?: number;
  payshop_qr_key?: string | null;
  /** ข้อความด่วนที่ร้านตั้งเอง JSON array · ตอบอัตโนมัติเมื่อร้านปิด (migration 0036) */
  chat_quick_replies?: string | null;
  chat_auto_reply?: string | null;
  id: string;
  owner_id: string;
  name: string;
  description: string;
  phone: string;
  lat: number | null;
  lng: number | null;
  promptpay_id: string;
  promptpay_name: string;
  /** qr / number / bank คั่นด้วยจุลภาค (services/pay-ways.ts) */
  pay_ways?: string;
  bank_code?: string | null;
  /** เข้ารหัสก่อนจัดเก็บ */
  bank_account?: string | null;
  bank_holder?: string | null;
  status: "pending" | "approved" | "changes_requested" | "rejected";
  admin_note: string | null;
  is_open: number;
  accept_pickup: number;
  accept_delivery: number;
  accept_dinein: number;
  delivery_config: string;
  prep_minutes: number;
  /** โหมดยุ่ง (migration 0024) */
  busy_extra_min?: number;
  busy_until?: number;
  delivery_pause_until?: number;
  created_at: number;
};

export type Order = {
  id: string;
  code: string;
  shop_id: string;
  customer_id: string;
  method: "pickup" | "delivery" | "dinein";
  status: OrderStatus;
  subtotal: number;
  delivery_fee: number;
  total: number;
  phone: string | null;
  delivery_lat: number | null;
  delivery_lng: number | null;
  delivery_note: string | null;
  distance_m: number | null;
  table_label: string | null;
  table_session?: string | null;
  pickup_code: string | null;
  qr_payload: string;
  qr_expires_at: number;
  slip_key: string | null;
  slip_trans_ref: string | null;
  /** สลิปส่วนที่โอนขาด */
  rest_slip_key?: string | null;
  rest_trans_ref?: string | null;
  rest_bank?: string | null;
  /** ย้ายรายละเอียดเข้าคลังแล้ว (services/archive.ts) */
  archived_at?: number | null;
  slip_bank: string | null;
  slip_uploaded_at: number | null;
  slip_check: string | null;
  paid_at: number | null;
  reject_reason: string | null;
  chat_seen_customer?: number;
  chat_seen_shop?: number;
  /** คนส่งอ่านถึงไหน (แยกจากหน้าร้าน) · null = ยังไม่เคยเปิด */
  chat_seen_courier?: number | null;
  /** กำลังพิมพ์ · ปิดเสียงแชท · ตอบอัตโนมัติล่าสุด (migration 0036) */
  typing_customer_at?: number;
  typing_shop_at?: number;
  chat_mute_customer?: number;
  chat_mute_shop?: number;
  chat_auto_at?: number;
  /** ลบแชทฝั่งตัวเอง: เห็นเฉพาะข้อความหลังเวลานี้ (migration 0052) */
  chat_cleared_customer?: number;
  chat_cleared_shop?: number;
  /** เลขคิวรายวัน (ได้ตอนแนบสลิป) */
  queue_no?: number | null;
  /** นัดรับ: เวลาเริ่มช่วง 15 นาที (unix) · null = รับเร็วที่สุด */
  pickup_at?: number | null;
  /** 1 = ลูกค้าเข้าร้านจากการ์ดโฆษณา (คิดค่าโฆษณาเมื่อสำเร็จ) */
  from_ad?: number;
  /** เวลาที่ออเดอร์พร้อม (พร้อมรับ/ออกไปส่ง/เสิร์ฟ) */
  ready_at?: number | null;
  /** คนส่งถึงจุดส่งแล้ว เรียกลูกค้ามารับ */
  arrived_at?: number | null;
  /** รูปตอนส่งถึง: รหัสข้อความรูปในแชท (services/delivery-photo.ts) */
  delivered_photo?: string | null;
  queue_alerted?: number;
  slip_reminded_at?: number | null;
  /** ส่วนลดจากโค้ด (สตางค์) */
  discount?: number;
  discount_code_id?: string | null;
  discount_code?: string | null;
  promo_discount?: number;
  promo_text?: string | null;
  cancel_reason?: string | null;
  pay_method?: "promptpay" | "payshop";
  /** จ่ายตรงกับร้าน: เวลาที่ลูกค้ากด "จ่ายแล้ว" */
  paid_claimed_at?: number | null;
  /** พนักงานส่งที่ร้านมอบออเดอร์นี้ให้ */
  courier_id?: string | null;
  /** ส่วนลดที่แพลตฟอร์มออก (โอนคืนร้าน) · โค้ดแพลตฟอร์มที่ใช้ · ผู้ชวน · ข้อมูลการกินที่ลูกค้าส่ง · รอบโอนคืน (migration 0039) */
  platform_discount?: number;
  platform_code_id?: string | null;
  invited_by?: string | null;
  diet_note?: string | null;
  payback_id?: string | null;
  created_at: number;
  updated_at: number;
};

export type OrderStatus =
  "pending_payment" | "awaiting_slip" | "slip_review" | "preparing" | "ready" | "delivering" | "delivered" | "served" | "completed" | "cancelled" | "rejected";
