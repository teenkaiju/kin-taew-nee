export type Env = {
  DB: D1Database;
  SLIPS?: R2Bucket; // ยังไม่เปิด R2 → เก็บสลิปใน D1
  ASSETS: Fetcher;
  APP_URL: string;
  ADMIN_EMAILS: string;
  DEV_LOGIN: string;
  QR_TTL_MIN: string;
  ROAD_FACTOR: string;
  DEV_LOGIN_CODE?: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
};

export type User = {
  id: string;
  email: string;
  name: string;
  avatar_url: string | null;
  role: "customer" | "admin";
  phone: string | null;
  verify_mode: number;
  suspended_at: number | null;
};

export type AppEnv = { Bindings: Env; Variables: { user: User | null } };

export type Shop = {
  approved_at: number | null;
  token_balance: number;
  fee_overdue: number;
  image_key?: string | null;
  cuisine?: string | null;
  id: string;
  owner_id: string;
  name: string;
  description: string;
  phone: string;
  lat: number | null;
  lng: number | null;
  promptpay_id: string;
  promptpay_name: string;
  status: "pending" | "approved" | "changes_requested" | "rejected";
  admin_note: string | null;
  is_open: number;
  accept_pickup: number;
  accept_delivery: number;
  accept_dinein: number;
  delivery_config: string;
  prep_minutes: number;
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
  pickup_code: string | null;
  qr_payload: string;
  qr_expires_at: number;
  slip_key: string | null;
  slip_trans_ref: string | null;
  slip_bank: string | null;
  slip_uploaded_at: number | null;
  slip_check: string | null;
  paid_at: number | null;
  reject_reason: string | null;
  created_at: number;
  updated_at: number;
};

export type OrderStatus =
  "pending_payment" | "awaiting_slip" | "slip_review" | "preparing" | "ready" | "delivering" | "delivered" | "served" | "completed" | "cancelled" | "rejected";
