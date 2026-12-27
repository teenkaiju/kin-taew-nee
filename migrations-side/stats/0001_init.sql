-- สร้างจาก scripts/side-schema.mjs · ตารางเดียวกับฐานหลัก
CREATE TABLE presence (
  user_id TEXT PRIMARY KEY,
  seen_at INTEGER NOT NULL
);

CREATE INDEX idx_presence_seen ON presence(seen_at);

CREATE TABLE presence_hours (
  day TEXT NOT NULL,
  hour INTEGER NOT NULL,
  user_id TEXT NOT NULL,
  via TEXT NOT NULL,
  PRIMARY KEY (day, hour, user_id)
);

CREATE TABLE usage_days (
  day TEXT NOT NULL,
  user_id TEXT NOT NULL,
  PRIMARY KEY (day, user_id)
);

CREATE TABLE stats_daily (
  day TEXT NOT NULL,
  key TEXT NOT NULL,   -- online | online:web | online_hour:12 | ad:<ad>:seen | ad:<ad>:tapped | ad:<ad>:ordered
  n INTEGER NOT NULL,
  PRIMARY KEY (day, key)
);

CREATE TABLE ad_people (
  ad TEXT NOT NULL,
  day TEXT NOT NULL,
  viewer TEXT NOT NULL,
  hour INTEGER NOT NULL,
  via TEXT NOT NULL,
  tapped INTEGER NOT NULL DEFAULT 0,
  ordered INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (ad, day, viewer)
);

CREATE INDEX idx_ad_people_day ON ad_people(day);

CREATE TABLE admin_audit (
  id TEXT PRIMARY KEY,
  admin_id TEXT NOT NULL,
  method TEXT NOT NULL,
  path TEXT NOT NULL,
  status INTEGER NOT NULL,
  created_at INTEGER NOT NULL
, kind TEXT, target_type TEXT, target_id TEXT, detail TEXT);

CREATE INDEX idx_admin_audit_admin ON admin_audit(admin_id, created_at);

CREATE INDEX idx_admin_audit_time ON admin_audit(created_at);

CREATE TABLE funnel_daily (
  day TEXT NOT NULL,             -- YYYY-MM-DD เวลาไทย
  step TEXT NOT NULL CHECK (step IN ('view_shop', 'add_cart')),
  n INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, step)
);
