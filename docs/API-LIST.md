# รายการคำสั่ง API ทั้งหมด

> ไฟล์นี้สร้างจากโค้ดด้วย `npm run api:list` ห้ามแก้เอง · `npm run check` ไม่ผ่านเมื่อไม่ตรงกับโค้ด

ทุกที่อยู่ขึ้นต้นด้วย `/api` · วิธีใช้ ช่องที่ส่งและได้รับ อยู่ใน [APP-API.md](APP-API.md) (มี ✓ ในช่องคู่มือ)

**ใครใช้ได้** คือด่านแรกก่อนถึงคำสั่ง · หลังจากนั้นแต่ละคำสั่งยังตรวจอีกว่าเป็นเจ้าของข้อมูลนั้นจริง (ออเดอร์ของตัวเอง ร้านของตัวเอง) ไม่ใช่ = 404

## ล็อกอินและบัญชี

| วิธี | ที่อยู่ | ใครใช้ได้ | ไฟล์ | คู่มือ |
|---|---|---|---|---|
| DELETE | `/account` | ผู้ที่เข้าสู่ระบบ | `routes/account.ts` | ✓ |
| GET | `/account/addresses` | ผู้ที่เข้าสู่ระบบ | `routes/account-extras.ts` | ✓ |
| POST | `/account/addresses` | ผู้ที่เข้าสู่ระบบ | `routes/account-extras.ts` | ✓ |
| PATCH | `/account/addresses/:id` | ผู้ที่เข้าสู่ระบบ | `routes/account-extras.ts` | ✓ |
| DELETE | `/account/addresses/:id` | ผู้ที่เข้าสู่ระบบ | `routes/account-extras.ts` | ✓ |
| GET | `/account/codes` | ผู้ที่เข้าสู่ระบบ | `routes/account-extras.ts` | ✓ |
| POST | `/account/codes` | ผู้ที่เข้าสู่ระบบ | `routes/account-extras.ts` | ✓ |
| DELETE | `/account/codes/:id` | ผู้ที่เข้าสู่ระบบ | `routes/account-extras.ts` | ✓ |
| GET | `/account/delete-check` | ผู้ที่เข้าสู่ระบบ | `routes/account.ts` | ✓ |
| GET | `/account/diet` | ผู้ที่เข้าสู่ระบบ | `routes/account-extras.ts` | ✓ |
| PUT | `/account/diet` | ผู้ที่เข้าสู่ระบบ | `routes/account-extras.ts` | ✓ |
| PUT | `/account/favorite-menus/:id` | ผู้ที่เข้าสู่ระบบ | `routes/account-extras.ts` | ✓ |
| DELETE | `/account/favorite-menus/:id` | ผู้ที่เข้าสู่ระบบ | `routes/account-extras.ts` | ✓ |
| GET | `/account/favorites` | ผู้ที่เข้าสู่ระบบ | `routes/account-extras.ts` | ✓ |
| GET | `/account/invite` | ผู้ที่เข้าสู่ระบบ | `routes/account-extras.ts` | ✓ |
| GET | `/account/notify-prefs` | ผู้ที่เข้าสู่ระบบ | `routes/account-extras.ts` | ✓ |
| PUT | `/account/notify-prefs` | ผู้ที่เข้าสู่ระบบ | `routes/account-extras.ts` | ✓ |
| GET | `/account/phone` | ผู้ที่เข้าสู่ระบบ | `routes/account.ts` | ✓ |
| PUT | `/account/phone` | ผู้ที่เข้าสู่ระบบ | `routes/account.ts` | ✓ |
| DELETE | `/account/phone` | ผู้ที่เข้าสู่ระบบ | `routes/account.ts` | ✓ |
| GET | `/account/problems` | ผู้ที่เข้าสู่ระบบ | `routes/account-extras.ts` | ✓ |
| POST | `/account/profile` | ผู้ที่เข้าสู่ระบบ | `routes/account.ts` | ✓ |
| GET | `/account/refund-account` | ผู้ที่เข้าสู่ระบบ | `routes/account.ts` | ✓ |
| DELETE | `/account/refund-account` | ผู้ที่เข้าสู่ระบบ | `routes/account.ts` | ✓ |
| GET | `/account/reviews` | ผู้ที่เข้าสู่ระบบ | `routes/account-extras.ts` | ✓ |
| GET | `/account/summary` | ผู้ที่เข้าสู่ระบบ | `routes/account-extras.ts` | ✓ |
| POST | `/account/terms` | ผู้ที่เข้าสู่ระบบ | `routes/account.ts` | ✓ |
| POST | `/auth/app/apple` | ทุกคน | `routes/app-auth.ts` | ✓ |
| GET | `/auth/app/devices` | ผู้ที่เข้าสู่ระบบ | `routes/app-auth.ts` |  |
| DELETE | `/auth/app/devices/:id` | ผู้ที่เข้าสู่ระบบ | `routes/app-auth.ts` |  |
| POST | `/auth/app/google` | ทุกคน | `routes/app-auth.ts` | ✓ |
| POST | `/auth/app/line` | ทุกคน | `routes/app-auth.ts` | ✓ |
| POST | `/auth/app/logout` | ทุกคน | `routes/app-auth.ts` | ✓ |
| POST | `/auth/app/refresh` | ทุกคน | `routes/app-auth.ts` | ✓ |
| GET | `/auth/config` | ทุกคน | `routes/auth.ts` | ✓ |
| POST | `/auth/demo` | ทุกคน | `routes/auth.ts` | ✓ |
| POST | `/auth/dev` | ทุกคน | `routes/auth.ts` |  |
| POST | `/auth/email/login` | ทุกคน | `routes/auth.ts` | ✓ |
| POST | `/auth/email/reset` | ทุกคน | `routes/auth.ts` | ✓ |
| POST | `/auth/email/reset/confirm` | ทุกคน | `routes/auth.ts` | ✓ |
| POST | `/auth/email/signup` | ทุกคน | `routes/auth.ts` | ✓ |
| POST | `/auth/email/verify` | ทุกคน | `routes/auth.ts` | ✓ |
| GET | `/auth/google` | ทุกคน | `routes/auth.ts` |  |
| GET | `/auth/google/callback` | ทุกคน | `routes/auth.ts` |  |
| GET | `/auth/line` | ทุกคน | `routes/auth.ts` |  |
| GET | `/auth/line/callback` | ทุกคน | `routes/auth.ts` |  |
| POST | `/auth/logout` | ทุกคน | `routes/auth.ts` |  |
| GET | `/auth/suspended` | ทุกคน | `routes/auth.ts` |  |
| GET | `/me` | ทุกคน | `index.ts` | ✓ |

## แอดมิน (เว็บแอดมินเท่านั้น แอปมือถือไม่ใช้)

| วิธี | ที่อยู่ | ใครใช้ได้ | ไฟล์ | คู่มือ |
|---|---|---|---|---|
| GET | `/admin/activity` | แอดมิน | `routes/admin-insights.ts` |  |
| GET | `/admin/admins` | แอดมิน | `routes/admin-roles.ts` |  |
| POST | `/admin/admins` | แอดมิน | `routes/admin-roles.ts` |  |
| GET | `/admin/admins/check` | แอดมิน | `routes/admin-roles.ts` |  |
| POST | `/admin/admins/revoke` | แอดมิน | `routes/admin-roles.ts` |  |
| GET | `/admin/ads` | แอดมิน | `routes/admin-insights.ts` |  |
| GET | `/admin/ads/:kind/:id` | แอดมิน | `routes/admin-insights.ts` |  |
| GET | `/admin/alerts` | แอดมิน (แอดมินทดลองดูได้) | `routes/admin-ops.ts` |  |
| PUT | `/admin/alerts` | แอดมิน | `routes/admin-ops.ts` |  |
| GET | `/admin/app-version/:app` | แอดมิน | `routes/admin-system.ts` |  |
| PUT | `/admin/app-version/:app` | แอดมิน | `routes/admin-system.ts` |  |
| GET | `/admin/audit` | แอดมิน (แอดมินทดลองดูได้) | `routes/admin-audit.ts` |  |
| GET | `/admin/backups` | แอดมิน | `routes/admin-system.ts` |  |
| POST | `/admin/backups/photos/restore` | แอดมิน | `routes/admin-system.ts` |  |
| GET | `/admin/banks` | แอดมิน | `routes/admin-banks.ts` |  |
| PUT | `/admin/banks/:code` | แอดมิน | `routes/admin-banks.ts` |  |
| POST | `/admin/banks/:code/logo` | แอดมิน | `routes/admin-banks.ts` |  |
| DELETE | `/admin/banks/:code/logo` | แอดมิน | `routes/admin-banks.ts` |  |
| POST | `/admin/banners/:id/approve` | แอดมิน | `routes/admin-billing.ts` |  |
| POST | `/admin/banners/:id/cancel` | แอดมิน | `routes/admin-billing.ts` |  |
| POST | `/admin/banners/:id/reject` | แอดมิน | `routes/admin-billing.ts` |  |
| GET | `/admin/billing` | แอดมิน (แอดมินทดลองดูได้) | `routes/admin-billing.ts` |  |
| POST | `/admin/billing/generate` | แอดมิน | `routes/admin-billing.ts` |  |
| POST | `/admin/billing/run` | แอดมิน | `routes/admin-billing.ts` |  |
| POST | `/admin/billing/switch` | แอดมิน | `routes/admin-billing.ts` |  |
| POST | `/admin/bills/remind` | แอดมิน | `routes/admin-details.ts` |  |
| GET | `/admin/broadcasts` | แอดมิน | `routes/admin-broadcast.ts` |  |
| POST | `/admin/broadcasts` | แอดมิน | `routes/admin-broadcast.ts` |  |
| POST | `/admin/broadcasts/:id/cancel` | แอดมิน | `routes/admin-broadcast.ts` |  |
| GET | `/admin/broadcasts/preview` | แอดมิน | `routes/admin-broadcast.ts` |  |
| GET | `/admin/chat-notes/:side/:id` | แอดมิน | `routes/team-chat.ts` |  |
| POST | `/admin/chat-notes/:side/:id` | แอดมิน | `routes/team-chat.ts` |  |
| DELETE | `/admin/chat-notes/:side/:id/:note` | แอดมิน | `routes/team-chat.ts` |  |
| POST | `/admin/chat-notes/:side/:id/:note/pin` | แอดมิน | `routes/team-chat.ts` |  |
| GET | `/admin/chat-reports` | แอดมิน | `routes/safety.ts` |  |
| POST | `/admin/chat-reports/:id/close` | แอดมิน | `routes/safety.ts` |  |
| GET | `/admin/customer-codes` | แอดมิน (แอดมินทดลองดูได้) | `routes/admin-growth.ts` |  |
| POST | `/admin/customer-codes` | แอดมิน | `routes/admin-growth.ts` |  |
| GET | `/admin/customer-codes/:id` | แอดมิน | `routes/admin-details.ts` |  |
| PUT | `/admin/customer-codes/:id` | แอดมิน | `routes/admin-details.ts` |  |
| POST | `/admin/customer-codes/:id/active` | แอดมิน | `routes/admin-growth.ts` |  |
| GET | `/admin/customers/stats` | แอดมิน (แอดมินทดลองดูได้) | `routes/admin-ops.ts` |  |
| GET | `/admin/discount-codes` | แอดมิน (แอดมินทดลองดูได้) | `routes/admin-codes.ts` |  |
| POST | `/admin/discount-codes/:id/suspend` | แอดมิน | `routes/admin-codes.ts` |  |
| POST | `/admin/discount-codes/:id/unsuspend` | แอดมิน | `routes/admin-codes.ts` |  |
| GET | `/admin/disputes` | แอดมิน (แอดมินทดลองดูได้) | `routes/admin.ts` |  |
| POST | `/admin/disputes/:id/resolve` | แอดมิน | `routes/admin.ts` |  |
| GET | `/admin/disputes/:id/slip` | แอดมิน | `routes/admin.ts` |  |
| GET | `/admin/fees/:id` | แอดมิน | `routes/admin-details.ts` |  |
| POST | `/admin/fees/:id/extend` | แอดมิน | `routes/admin-details.ts` |  |
| POST | `/admin/fees/:id/paid` | แอดมิน | `routes/admin-billing.ts` |  |
| POST | `/admin/fees/:id/reject` | แอดมิน | `routes/admin-billing.ts` |  |
| GET | `/admin/fees/:id/slip` | แอดมิน | `routes/admin-billing.ts` |  |
| POST | `/admin/fees/:id/tell` | แอดมิน | `routes/admin-details.ts` |  |
| POST | `/admin/fees/:id/waive` | แอดมิน | `routes/admin-billing.ts` |  |
| GET | `/admin/funnel` | แอดมิน | `routes/admin-system.ts` |  |
| GET | `/admin/help/:shopId` | แอดมิน (แอดมินทดลองดูได้) | `routes/support.ts` |  |
| GET | `/admin/home-extras/groups` | แอดมิน | `routes/admin-home-extras.ts` |  |
| PUT | `/admin/home-extras/groups/:id` | แอดมิน | `routes/admin-home-extras.ts` |  |
| POST | `/admin/home-extras/groups/:id/move` | แอดมิน | `routes/admin-home-extras.ts` |  |
| POST | `/admin/home-extras/image` | แอดมิน | `routes/admin-home-extras.ts` |  |
| GET | `/admin/home-extras/pin` | แอดมิน | `routes/admin-home-extras.ts` |  |
| PUT | `/admin/home-extras/pin` | แอดมิน | `routes/admin-home-extras.ts` |  |
| GET | `/admin/home-extras/popups` | แอดมิน | `routes/admin-home-extras.ts` |  |
| PUT | `/admin/home-extras/popups/:id` | แอดมิน | `routes/admin-home-extras.ts` |  |
| PUT | `/admin/home-extras/popups/switch` | แอดมิน | `routes/admin-home-extras.ts` |  |
| GET | `/admin/home-extras/rule/:rule` | แอดมิน | `routes/admin-home-extras.ts` |  |
| GET | `/admin/image-sweep` | แอดมิน | `routes/admin-system.ts` |  |
| GET | `/admin/invite` | แอดมิน | `routes/admin-growth.ts` |  |
| PUT | `/admin/invite` | แอดมิน | `routes/admin-growth.ts` |  |
| GET | `/admin/maintenance` | แอดมิน | `routes/admin-system.ts` |  |
| PUT | `/admin/maintenance` | แอดมิน | `routes/admin-system.ts` |  |
| POST | `/admin/maintenance/encrypt` | แอดมิน | `routes/admin.ts` |  |
| GET | `/admin/money` | แอดมิน | `routes/admin-insights.ts` |  |
| GET | `/admin/orders/by-code/:code` | แอดมิน (แอดมินทดลองดูได้) | `routes/admin-ops.ts` |  |
| GET | `/admin/paybacks` | แอดมิน | `routes/admin-growth.ts` |  |
| POST | `/admin/paybacks` | แอดมิน | `routes/admin-growth.ts` |  |
| GET | `/admin/places` | แอดมิน | `routes/admin-ops.ts` |  |
| POST | `/admin/places` | แอดมิน | `routes/admin-ops.ts` |  |
| PUT | `/admin/places/:id` | แอดมิน | `routes/admin-ops.ts` |  |
| DELETE | `/admin/places/:id` | แอดมิน | `routes/admin-ops.ts` |  |
| POST | `/admin/places/auto/:id/remove` | แอดมิน | `routes/admin-ops.ts` |  |
| GET | `/admin/posts` | แอดมิน | `routes/admin-posts.ts` |  |
| POST | `/admin/posts` | แอดมิน | `routes/admin-posts.ts` |  |
| GET | `/admin/posts/:id` | แอดมิน | `routes/admin-posts.ts` |  |
| PUT | `/admin/posts/:id` | แอดมิน | `routes/admin-posts.ts` |  |
| DELETE | `/admin/posts/:id` | แอดมิน | `routes/admin-posts.ts` |  |
| POST | `/admin/posts/:id/publish` | แอดมิน | `routes/admin-posts.ts` |  |
| POST | `/admin/posts/:id/unpublish` | แอดมิน | `routes/admin-posts.ts` |  |
| POST | `/admin/posts/image` | แอดมิน | `routes/admin-posts.ts` |  |
| GET | `/admin/problems` | แอดมิน | `routes/admin-growth.ts` |  |
| GET | `/admin/problems/:id` | แอดมิน | `routes/admin-growth.ts` |  |
| POST | `/admin/problems/:id/action` | แอดมิน | `routes/admin-growth.ts` |  |
| GET | `/admin/pulse` | แอดมิน | `routes/admin-insights.ts` |  |
| GET | `/admin/quota` | แอดมิน | `routes/admin-system.ts` |  |
| GET | `/admin/refunds/overdue` | แอดมิน (แอดมินทดลองดูได้) | `routes/admin.ts` |  |
| PUT | `/admin/review-rules` | แอดมิน | `routes/admin-reviews.ts` |  |
| GET | `/admin/reviews` | แอดมิน | `routes/admin-reviews.ts` |  |
| GET | `/admin/reviews/:id` | แอดมิน | `routes/admin-reviews.ts` |  |
| POST | `/admin/reviews/:id/decide` | แอดมิน | `routes/admin-reviews.ts` |  |
| POST | `/admin/reviews/:id/delete` | แอดมิน | `routes/admin-reviews.ts` |  |
| POST | `/admin/reviews/:id/hide` | แอดมิน | `routes/safety.ts` |  |
| POST | `/admin/reviews/:id/keep` | แอดมิน | `routes/admin-reviews.ts` |  |
| POST | `/admin/reviews/:id/reply` | แอดมิน | `routes/admin-reviews.ts` |  |
| GET | `/admin/search` | แอดมิน (แอดมินทดลองดูได้) | `routes/admin-home.ts` |  |
| PUT | `/admin/settings` | แอดมิน | `routes/admin-billing.ts` |  |
| GET | `/admin/shop-codes` | แอดมิน | `routes/admin-billing.ts` |  |
| POST | `/admin/shop-codes` | แอดมิน | `routes/admin-billing.ts` |  |
| POST | `/admin/shop-codes/:code/active` | แอดมิน | `routes/admin-billing.ts` |  |
| GET | `/admin/shop/:id` | แอดมิน (แอดมินทดลองดูได้) | `routes/admin-home.ts` |  |
| GET | `/admin/shop/:id/menu` | แอดมิน | `routes/admin-details.ts` |  |
| GET | `/admin/shop/:id/people` | แอดมิน | `routes/admin-details.ts` |  |
| GET | `/admin/shops` | แอดมิน (แอดมินทดลองดูได้) | `routes/admin.ts` |  |
| POST | `/admin/shops/:id/decision` | แอดมิน | `routes/admin.ts` |  |
| POST | `/admin/shops/:id/free-months` | แอดมิน | `routes/admin-billing.ts` |  |
| POST | `/admin/shops/:id/hold` | แอดมิน | `routes/admin-ops.ts` |  |
| POST | `/admin/shops/:id/tokens` | แอดมิน | `routes/admin-billing.ts` |  |
| GET | `/admin/shops/all` | แอดมิน (แอดมินทดลองดูได้) | `routes/admin-ops.ts` |  |
| PUT | `/admin/site-info` | แอดมิน | `routes/admin-posts.ts` |  |
| GET | `/admin/slips` | แอดมิน | `routes/admin-billing.ts` |  |
| GET | `/admin/stats` | แอดมิน (แอดมินทดลองดูได้) | `routes/admin.ts` |  |
| GET | `/admin/suggest` | แอดมิน | `routes/admin-home.ts` |  |
| GET | `/admin/support` | แอดมิน (แอดมินทดลองดูได้) | `routes/support.ts` |  |
| GET | `/admin/support-live/ws` | แอดมิน | `routes/support.ts` |  |
| GET | `/admin/support/:shopId` | แอดมิน (แอดมินทดลองดูได้) | `routes/support.ts` |  |
| DELETE | `/admin/support/:shopId/chat` | แอดมิน | `routes/support.ts` |  |
| POST | `/admin/support/:shopId/close` | แอดมิน | `routes/support.ts` |  |
| POST | `/admin/support/:shopId/grant-end` | แอดมิน | `routes/support.ts` |  |
| POST | `/admin/support/:shopId/grant-request` | แอดมิน | `routes/support.ts` |  |
| POST | `/admin/support/:shopId/messages` | แอดมิน | `routes/support.ts` |  |
| DELETE | `/admin/support/:shopId/messages/:mid` | แอดมิน | `routes/support.ts` |  |
| POST | `/admin/support/:shopId/messages/:mid/called` | แอดมิน | `routes/support.ts` |  |
| GET | `/admin/support/:shopId/orders/:mid` | แอดมิน | `routes/support.ts` |  |
| POST | `/admin/support/:shopId/photo` | แอดมิน | `routes/support.ts` |  |
| GET | `/admin/support/:shopId/photos/:mid` | แอดมิน | `routes/support.ts` |  |
| GET | `/admin/support/:shopId/ws` | แอดมิน | `routes/support.ts` |  |
| GET | `/admin/support/shops` | แอดมิน (แอดมินทดลองดูได้) | `routes/support.ts` |  |
| GET | `/admin/tasks` | แอดมิน (แอดมินทดลองดูได้) | `routes/admin-home.ts` |  |
| GET | `/admin/tasks/done` | แอดมิน (แอดมินทดลองดูได้) | `routes/admin-home.ts` |  |
| GET | `/admin/team-chats` | แอดมิน (แอดมินทดลองดูได้) | `routes/team-chat.ts` |  |
| GET | `/admin/team-chats/:userId` | แอดมิน | `routes/team-chat.ts` |  |
| DELETE | `/admin/team-chats/:userId/chat` | แอดมิน | `routes/team-chat.ts` |  |
| POST | `/admin/team-chats/:userId/close` | แอดมิน | `routes/team-chat.ts` |  |
| POST | `/admin/team-chats/:userId/messages` | แอดมิน | `routes/team-chat.ts` |  |
| DELETE | `/admin/team-chats/:userId/messages/:mid` | แอดมิน | `routes/team-chat.ts` |  |
| GET | `/admin/team-chats/:userId/orders` | แอดมิน | `routes/team-chat.ts` |  |
| POST | `/admin/team-chats/:userId/photo` | แอดมิน | `routes/team-chat.ts` |  |
| GET | `/admin/team-chats/:userId/photos/:id` | แอดมิน | `routes/team-chat.ts` |  |
| GET | `/admin/team-chats/:userId/ws` | แอดมิน | `routes/team-chat.ts` |  |
| GET | `/admin/todo` | แอดมิน (แอดมินทดลองดูได้) | `routes/admin-ops.ts` |  |
| GET | `/admin/token-promos` | แอดมิน | `routes/admin-growth.ts` |  |
| POST | `/admin/token-promos` | แอดมิน | `routes/admin-growth.ts` |  |
| POST | `/admin/token-promos/:id/active` | แอดมิน | `routes/admin-growth.ts` |  |
| POST | `/admin/topups/:id/approve` | แอดมิน | `routes/admin-billing.ts` |  |
| POST | `/admin/topups/:id/reject` | แอดมิน | `routes/admin-billing.ts` |  |
| POST | `/admin/topups/:id/reverse` | แอดมิน | `routes/admin-billing.ts` |  |
| GET | `/admin/topups/:id/slip` | แอดมิน | `routes/admin-billing.ts` |  |
| GET | `/admin/users` | แอดมิน (แอดมินทดลองดูได้) | `routes/admin-users.ts` |  |
| GET | `/admin/users/:id` | แอดมิน (แอดมินทดลองดูได้) | `routes/admin-users.ts` |  |
| POST | `/admin/users/:id/action` | แอดมิน | `routes/admin-users.ts` |  |

## ร้านค้าและพนักงาน

| วิธี | ที่อยู่ | ใครใช้ได้ | ไฟล์ | คู่มือ |
|---|---|---|---|---|
| GET | `/bills/:token` | ทุกคน | `routes/bills.ts` |  |
| GET | `/bills/:token/qr.svg` | ทุกคน | `routes/bills.ts` |  |
| POST | `/bills/:token/slip` | ทุกคน | `routes/bills.ts` |  |
| GET | `/shop` | เจ้าของร้าน · หน้าร้าน · คนส่ง · ทีมงานช่วยร้าน | `routes/shop.ts` | ✓ |
| POST | `/shop` | เจ้าของร้าน | `routes/shop.ts` | ✓ |
| PATCH | `/shop` | เจ้าของร้าน · ทีมงานช่วยร้าน | `routes/shop.ts` | ✓ |
| POST | `/shop/ads/banner` | เจ้าของร้าน | `routes/shop-billing.ts` | ✓ |
| PUT | `/shop/ads/banner/budget` | เจ้าของร้าน | `routes/shop-billing.ts` | ✓ |
| POST | `/shop/ads/banner/stop` | เจ้าของร้าน | `routes/shop-billing.ts` | ✓ |
| GET | `/shop/ads/banners/active` | เจ้าของร้าน | `routes/shop-billing.ts` |  |
| PUT | `/shop/ads/search` | เจ้าของร้าน | `routes/shop-billing.ts` | ✓ |
| GET | `/shop/asks/:id` | เจ้าของร้าน · หน้าร้าน | `routes/ask.ts` | ✓ |
| DELETE | `/shop/asks/:id` | เจ้าของร้าน | `routes/ask.ts` | ✓ |
| POST | `/shop/asks/:id/block` | เจ้าของร้าน | `routes/ask.ts` | ✓ |
| POST | `/shop/asks/:id/messages` | เจ้าของร้าน · หน้าร้าน | `routes/ask.ts` | ✓ |
| DELETE | `/shop/asks/:id/messages/:mid` | เจ้าของร้าน | `routes/ask.ts` | ✓ |
| POST | `/shop/asks/:id/report` | เจ้าของร้าน · หน้าร้าน | `routes/ask.ts` | ✓ |
| GET | `/shop/asks/:id/ws` | เจ้าของร้าน · หน้าร้าน | `routes/ask.ts` | ✓ |
| GET | `/shop/badges` | เจ้าของร้าน · หน้าร้าน | `routes/shop.ts` | ✓ |
| GET | `/shop/bills` | เจ้าของร้าน | `routes/shop-billing.ts` |  |
| GET | `/shop/blocked` | เจ้าของร้าน | `routes/safety.ts` | ✓ |
| DELETE | `/shop/blocked/:id` | เจ้าของร้าน | `routes/safety.ts` | ✓ |
| POST | `/shop/busy` | เจ้าของร้าน · หน้าร้าน | `routes/shop.ts` | ✓ |
| GET | `/shop/chat-settings` | เจ้าของร้าน | `routes/shop.ts` | ✓ |
| PUT | `/shop/chat-settings` | เจ้าของร้าน | `routes/shop.ts` | ✓ |
| POST | `/shop/code-check` | เจ้าของร้าน | `routes/shop.ts` | ✓ |
| GET | `/shop/deliveries` | เจ้าของร้าน · คนส่ง | `routes/staff.ts` | ✓ |
| POST | `/shop/deliveries/:id/:step` | เจ้าของร้าน | `routes/staff.ts` | ✓ |
| POST | `/shop/deliveries/:id/here` | เจ้าของร้าน · คนส่ง | `routes/staff.ts` | ✓ |
| POST | `/shop/deliveries/:id/photo` | เจ้าของร้าน · คนส่ง | `routes/staff.ts` | ✓ |
| POST | `/shop/deliveries/:id/undo` | เจ้าของร้าน · คนส่ง | `routes/staff.ts` | ✓ |
| GET | `/shop/discount-codes` | เจ้าของร้าน | `routes/shop.ts` | ✓ |
| POST | `/shop/discount-codes` | เจ้าของร้าน | `routes/shop.ts` | ✓ |
| PATCH | `/shop/discount-codes/:id` | เจ้าของร้าน | `routes/shop.ts` | ✓ |
| GET | `/shop/discount-codes/:id/stats` | เจ้าของร้าน | `routes/shop.ts` | ✓ |
| POST | `/shop/duty` | เจ้าของร้าน · หน้าร้าน · คนส่ง | `routes/staff.ts` | ✓ |
| GET | `/shop/front` | เจ้าของร้าน | `routes/shop.ts` | ✓ |
| POST | `/shop/image` | เจ้าของร้าน · ทีมงานช่วยร้าน | `routes/shop.ts` | ✓ |
| GET | `/shop/inbox` | เจ้าของร้าน · หน้าร้าน · คนส่ง | `routes/shop-inbox.ts` | ✓ |
| PUT | `/shop/inbox/prefs` | เจ้าของร้าน · หน้าร้าน · คนส่ง | `routes/shop-inbox.ts` | ✓ |
| GET | `/shop/ingredient-names` | เจ้าของร้าน · ทีมงานช่วยร้าน | `routes/shop.ts` | ✓ |
| POST | `/shop/ingredients` | เจ้าของร้าน · ทีมงานช่วยร้าน | `routes/shop.ts` | ✓ |
| PATCH | `/shop/ingredients/:id` | เจ้าของร้าน · หน้าร้าน · ทีมงานช่วยร้าน | `routes/shop.ts` | ✓ |
| GET | `/shop/live/ws` | เจ้าของร้าน · หน้าร้าน · คนส่ง | `routes/shop.ts` | ✓ |
| GET | `/shop/menu` | เจ้าของร้าน · หน้าร้าน · ทีมงานช่วยร้าน | `routes/shop.ts` | ✓ |
| PATCH | `/shop/menu/bulk` | เจ้าของร้าน · ทีมงานช่วยร้าน | `routes/shop.ts` | ✓ |
| POST | `/shop/menu/categories` | เจ้าของร้าน · ทีมงานช่วยร้าน | `routes/shop.ts` | ✓ |
| PATCH | `/shop/menu/categories/:id` | เจ้าของร้าน · ทีมงานช่วยร้าน | `routes/shop.ts` | ✓ |
| POST | `/shop/menu/items` | เจ้าของร้าน · ทีมงานช่วยร้าน | `routes/shop.ts` | ✓ |
| PATCH | `/shop/menu/items/:id` | เจ้าของร้าน · หน้าร้าน · ทีมงานช่วยร้าน | `routes/shop.ts` | ✓ |
| POST | `/shop/menu/items/:id/image` | เจ้าของร้าน · ทีมงานช่วยร้าน | `routes/shop.ts` | ✓ |
| PUT | `/shop/menu/order` | เจ้าของร้าน · ทีมงานช่วยร้าน | `routes/shop.ts` | ✓ |
| POST | `/shop/menu/reopen` | เจ้าของร้าน · ทีมงานช่วยร้าน | `routes/shop.ts` | ✓ |
| GET | `/shop/orders` | เจ้าของร้าน · หน้าร้าน | `routes/shop.ts` | ✓ |
| POST | `/shop/orders/:id/advance` | เจ้าของร้าน · หน้าร้าน | `routes/shop-steps.ts` | ✓ |
| POST | `/shop/orders/:id/assign` | เจ้าของร้าน · หน้าร้าน | `routes/staff.ts` | ✓ |
| POST | `/shop/orders/:id/block-customer` | เจ้าของร้าน | `routes/safety.ts` | ✓ |
| POST | `/shop/orders/:id/confirm-payment` | เจ้าของร้าน · หน้าร้าน | `routes/shop-steps.ts` | ✓ |
| POST | `/shop/orders/:id/not-paid` | เจ้าของร้าน | `routes/shop.ts` | ✓ |
| POST | `/shop/orders/:id/recheck-slip` | เจ้าของร้าน · หน้าร้าน | `routes/shop.ts` | ✓ |
| POST | `/shop/orders/:id/reject` | เจ้าของร้าน · หน้าร้าน | `routes/shop.ts` | ✓ |
| POST | `/shop/orders/:id/report-customer` | เจ้าของร้าน · หน้าร้าน | `routes/safety.ts` | ✓ |
| POST | `/shop/orders/:id/undo` | เจ้าของร้าน · หน้าร้าน | `routes/shop-steps.ts` | ✓ |
| GET | `/shop/orders/done` | เจ้าของร้าน · หน้าร้าน | `routes/shop.ts` | ✓ |
| GET | `/shop/payback` | เจ้าของร้าน | `routes/shop.ts` | ✓ |
| GET | `/shop/payout-history` | เจ้าของร้าน | `routes/shop.ts` | ✓ |
| GET | `/shop/payshop-qr` | เจ้าของร้าน | `routes/shop.ts` | ✓ |
| POST | `/shop/payshop-qr` | เจ้าของร้าน | `routes/shop.ts` | ✓ |
| GET | `/shop/problems` | เจ้าของร้าน | `routes/shop.ts` | ✓ |
| GET | `/shop/promotions` | เจ้าของร้าน | `routes/promos.ts` | ✓ |
| POST | `/shop/promotions` | เจ้าของร้าน | `routes/promos.ts` | ✓ |
| PATCH | `/shop/promotions/:id` | เจ้าของร้าน | `routes/promos.ts` | ✓ |
| POST | `/shop/promotions/:id/delete` | เจ้าของร้าน | `routes/promos.ts` | ✓ |
| GET | `/shop/referral` | เจ้าของร้าน | `routes/shop-billing.ts` | ✓ |
| GET | `/shop/refunds` | เจ้าของร้าน | `routes/shop.ts` | ✓ |
| POST | `/shop/refunds/:id/slip` | เจ้าของร้าน | `routes/shop.ts` | ✓ |
| GET | `/shop/report` | เจ้าของร้าน | `routes/shop.ts` | ✓ |
| GET | `/shop/reviews` | เจ้าของร้าน | `routes/shop.ts` | ✓ |
| POST | `/shop/reviews/:orderId/reply` | เจ้าของร้าน | `routes/shop.ts` | ✓ |
| GET | `/shop/setup` | เจ้าของร้าน · ทีมงานช่วยร้าน | `routes/shop.ts` | ✓ |
| GET | `/shop/signup-code` | เจ้าของร้าน | `routes/shop.ts` | ✓ |
| PUT | `/shop/signup-code` | เจ้าของร้าน | `routes/shop.ts` | ✓ |
| GET | `/shop/signup-offer` | เจ้าของร้าน | `routes/shop.ts` | ✓ |
| GET | `/shop/slip-bank` | เจ้าของร้าน | `routes/shop.ts` | ✓ |
| POST | `/shop/slip-bank` | เจ้าของร้าน | `routes/shop.ts` | ✓ |
| GET | `/shop/staff` | เจ้าของร้าน | `routes/staff.ts` | ✓ |
| PATCH | `/shop/staff/:id` | เจ้าของร้าน | `routes/staff.ts` | ✓ |
| POST | `/shop/staff/:id/remove` | เจ้าของร้าน | `routes/staff.ts` | ✓ |
| GET | `/shop/staff/couriers` | เจ้าของร้าน · หน้าร้าน | `routes/staff.ts` | ✓ |
| POST | `/shop/staff/invites` | เจ้าของร้าน | `routes/staff.ts` | ✓ |
| POST | `/shop/staff/invites/:code/revoke` | เจ้าของร้าน | `routes/staff.ts` | ✓ |
| GET | `/shop/support` | เจ้าของร้าน | `routes/support.ts` | ✓ |
| POST | `/shop/support/cases/:no/rate` | เจ้าของร้าน | `routes/support.ts` | ✓ |
| DELETE | `/shop/support/chat` | เจ้าของร้าน | `routes/support.ts` | ✓ |
| POST | `/shop/support/grants/:id/accept` | เจ้าของร้าน | `routes/support.ts` | ✓ |
| POST | `/shop/support/grants/:id/decline` | เจ้าของร้าน | `routes/support.ts` | ✓ |
| POST | `/shop/support/grants/revoke` | เจ้าของร้าน | `routes/support.ts` | ✓ |
| POST | `/shop/support/messages` | เจ้าของร้าน | `routes/support.ts` | ✓ |
| POST | `/shop/support/photo` | เจ้าของร้าน | `routes/support.ts` | ✓ |
| GET | `/shop/support/photos/:mid` | เจ้าของร้าน | `routes/support.ts` | ✓ |
| GET | `/shop/support/ws` | เจ้าของร้าน | `routes/support.ts` | ✓ |
| GET | `/shop/token-promos` | เจ้าของร้าน | `routes/shop-billing.ts` |  |
| GET | `/shop/tokens` | เจ้าของร้าน | `routes/shop-billing.ts` | ✓ |
| POST | `/shop/tokens/topups` | เจ้าของร้าน | `routes/shop-billing.ts` |  |
| POST | `/shop/tokens/topups/:id/cancel` | เจ้าของร้าน | `routes/shop-billing.ts` |  |
| GET | `/shop/tokens/topups/:id/qr.svg` | เจ้าของร้าน | `routes/shop-billing.ts` |  |
| GET | `/shop/tokens/topups/:id/slip` | เจ้าของร้าน | `routes/shop-billing.ts` |  |
| POST | `/shop/tokens/topups/:id/slip` | เจ้าของร้าน | `routes/shop-billing.ts` |  |
| POST | `/shop/walkins` | เจ้าของร้าน · หน้าร้าน | `routes/shop.ts` | ✓ |
| POST | `/shop/walkins/:id/advance` | เจ้าของร้าน · หน้าร้าน | `routes/shop.ts` | ✓ |
| POST | `/shop/walkins/:id/cancel` | เจ้าของร้าน · หน้าร้าน | `routes/shop.ts` | ✓ |
| POST | `/staff/join` | ผู้ที่เข้าสู่ระบบ | `routes/staff.ts` | ✓ |
| POST | `/staff/leave` | ผู้ที่เข้าสู่ระบบ | `routes/staff.ts` | ✓ |
| GET | `/staff/me` | ผู้ที่เข้าสู่ระบบ | `routes/staff.ts` |  |
| POST | `/staff/preview` | ผู้ที่เข้าสู่ระบบ | `routes/staff.ts` | ✓ |

## ลูกค้าและทั่วไป

| วิธี | ที่อยู่ | ใครใช้ได้ | ไฟล์ | คู่มือ |
|---|---|---|---|---|
| POST | `/ads/banner-events` | ทุกคน | `routes/ads.ts` | ✓ |
| POST | `/ads/card-views` | ทุกคน | `routes/ads.ts` | ✓ |
| POST | `/ads/click` | ทุกคน | `routes/ads.ts` | ✓ |
| GET | `/app/version` | ทุกคน | `index.ts` | ✓ |
| GET | `/app/version/shop` | ทุกคน | `index.ts` | ✓ |
| GET | `/banks` | ทุกคน | `routes/customer.ts` | ✓ |
| GET | `/banners` | ทุกคน | `routes/ads.ts` | ✓ |
| GET | `/blocks` | ผู้ที่เข้าสู่ระบบ | `routes/safety.ts` | ✓ |
| GET | `/chats` | ผู้ที่เข้าสู่ระบบ | `routes/customer.ts` | ✓ |
| GET | `/chats/unread` | ผู้ที่เข้าสู่ระบบ | `routes/customer.ts` | ✓ |
| GET | `/demo/shops` | ผู้ที่เข้าสู่ระบบ | `routes/customer.ts` | ✓ |
| GET | `/demo/spin/menu` | ผู้ที่เข้าสู่ระบบ | `routes/engage.ts` |  |
| GET | `/favorites` | ผู้ที่เข้าสู่ระบบ | `routes/customer.ts` | ✓ |
| PUT | `/favorites/:shopId` | ผู้ที่เข้าสู่ระบบ | `routes/customer.ts` | ✓ |
| DELETE | `/favorites/:shopId` | ผู้ที่เข้าสู่ระบบ | `routes/customer.ts` | ✓ |
| POST | `/funnel` | ทุกคน | `index.ts` | ✓ |
| GET | `/home/extras` | ทุกคน | `routes/home-extras.ts` | ✓ |
| GET | `/home/groups/:id` | ทุกคน | `routes/home-extras.ts` | ✓ |
| GET | `/home/popups` | ทุกคน | `routes/home-extras.ts` | ✓ |
| POST | `/home/seen` | ทุกคน | `routes/home-extras.ts` | ✓ |
| GET | `/img/*` | ทุกคน | `routes/customer.ts` | ✓ |
| DELETE | `/live/:token` | ผู้ที่เข้าสู่ระบบ | `routes/engage.ts` | ✓ |
| GET | `/notifications` | ผู้ที่เข้าสู่ระบบ | `routes/engage.ts` | ✓ |
| POST | `/notifications/read` | ผู้ที่เข้าสู่ระบบ | `routes/engage.ts` | ✓ |
| GET | `/orders` | ผู้ที่เข้าสู่ระบบ | `routes/customer.ts` | ✓ |
| POST | `/orders` | ผู้ที่เข้าสู่ระบบ | `routes/customer.ts` | ✓ |
| GET | `/orders/:id` | ผู้ที่เข้าสู่ระบบ | `routes/customer.ts` | ✓ |
| POST | `/orders/:id/cancel` | ผู้ที่เข้าสู่ระบบ | `routes/customer.ts` | ✓ |
| POST | `/orders/:id/charges` | ผู้ที่เข้าสู่ระบบ | `routes/chat-charge.ts` | ✓ |
| DELETE | `/orders/:id/chat` | ผู้ที่เข้าสู่ระบบ | `routes/engage.ts` | ✓ |
| POST | `/orders/:id/chat/mute` | ผู้ที่เข้าสู่ระบบ | `routes/engage.ts` | ✓ |
| GET | `/orders/:id/chat/shareable` | ผู้ที่เข้าสู่ระบบ | `routes/chat-cards.ts` | ✓ |
| GET | `/orders/:id/dispute` | ผู้ที่เข้าสู่ระบบ | `routes/engage.ts` | ✓ |
| POST | `/orders/:id/dispute/share-slip` | ผู้ที่เข้าสู่ระบบ | `routes/engage.ts` | ✓ |
| GET | `/orders/:id/extras` | ผู้ที่เข้าสู่ระบบ | `routes/chat-cards.ts` |  |
| POST | `/orders/:id/extras` | ผู้ที่เข้าสู่ระบบ | `routes/chat-cards.ts` | ✓ |
| POST | `/orders/:id/extras/:eid/answer` | ผู้ที่เข้าสู่ระบบ | `routes/chat-cards.ts` | ✓ |
| POST | `/orders/:id/extras/:eid/cancel` | ผู้ที่เข้าสู่ระบบ | `routes/chat-cards.ts` | ✓ |
| POST | `/orders/:id/extras/:eid/confirm` | ผู้ที่เข้าสู่ระบบ | `routes/chat-cards.ts` | ✓ |
| GET | `/orders/:id/extras/:eid/qr` | ผู้ที่เข้าสู่ระบบ | `routes/chat-cards.ts` | ✓ |
| GET | `/orders/:id/extras/:eid/qr.svg` | ผู้ที่เข้าสู่ระบบ | `routes/chat-cards.ts` |  |
| GET | `/orders/:id/extras/:eid/slip` | ผู้ที่เข้าสู่ระบบ | `routes/chat-cards.ts` | ✓ |
| POST | `/orders/:id/extras/:eid/slip` | ผู้ที่เข้าสู่ระบบ | `routes/chat-cards.ts` | ✓ |
| POST | `/orders/:id/live` | ผู้ที่เข้าสู่ระบบ | `routes/engage.ts` | ✓ |
| GET | `/orders/:id/messages` | ผู้ที่เข้าสู่ระบบ | `routes/engage.ts` | ✓ |
| POST | `/orders/:id/messages` | ผู้ที่เข้าสู่ระบบ | `routes/engage.ts` | ✓ |
| DELETE | `/orders/:id/messages/:mid` | ผู้ที่เข้าสู่ระบบ | `routes/chat-unsend.ts` | ✓ |
| GET | `/orders/:id/messages/:mid/photo` | ผู้ที่เข้าสู่ระบบ | `routes/engage.ts` | ✓ |
| POST | `/orders/:id/messages/photo` | ผู้ที่เข้าสู่ระบบ | `routes/engage.ts` | ✓ |
| POST | `/orders/:id/new-qr` | ผู้ที่เข้าสู่ระบบ | `routes/customer.ts` | ✓ |
| GET | `/orders/:id/notes` | ผู้ที่เข้าสู่ระบบ | `routes/order-notes.ts` | ✓ |
| POST | `/orders/:id/notes` | ผู้ที่เข้าสู่ระบบ | `routes/order-notes.ts` | ✓ |
| PATCH | `/orders/:id/notes/:nid` | ผู้ที่เข้าสู่ระบบ | `routes/order-notes.ts` | ✓ |
| DELETE | `/orders/:id/notes/:nid` | ผู้ที่เข้าสู่ระบบ | `routes/order-notes.ts` | ✓ |
| POST | `/orders/:id/paid-at-shop` | ผู้ที่เข้าสู่ระบบ | `routes/customer.ts` | ✓ |
| GET | `/orders/:id/pay-to` | ผู้ที่เข้าสู่ระบบ | `routes/customer.ts` | ✓ |
| GET | `/orders/:id/payshop-qr` | ผู้ที่เข้าสู่ระบบ | `routes/customer.ts` | ✓ |
| GET | `/orders/:id/problem` | ผู้ที่เข้าสู่ระบบ | `routes/account-extras.ts` | ✓ |
| POST | `/orders/:id/problem` | ผู้ที่เข้าสู่ระบบ | `routes/account-extras.ts` | ✓ |
| GET | `/orders/:id/qr` | ผู้ที่เข้าสู่ระบบ | `routes/customer.ts` | ✓ |
| GET | `/orders/:id/qr.svg` | ผู้ที่เข้าสู่ระบบ | `routes/customer.ts` | ✓ |
| POST | `/orders/:id/received` | ผู้ที่เข้าสู่ระบบ | `routes/customer.ts` | ✓ |
| POST | `/orders/:id/refund-info` | ผู้ที่เข้าสู่ระบบ | `routes/customer.ts` | ✓ |
| POST | `/orders/:id/refund-not-received` | ผู้ที่เข้าสู่ระบบ | `routes/customer.ts` | ✓ |
| POST | `/orders/:id/refund-received` | ผู้ที่เข้าสู่ระบบ | `routes/customer.ts` | ✓ |
| GET | `/orders/:id/refund-slip` | ผู้ที่เข้าสู่ระบบ | `routes/customer.ts` | ✓ |
| POST | `/orders/:id/report` | ผู้ที่เข้าสู่ระบบ | `routes/safety.ts` | ✓ |
| GET | `/orders/:id/rest-qr` | ผู้ที่เข้าสู่ระบบ | `routes/customer.ts` | ✓ |
| GET | `/orders/:id/rest-qr.svg` | ผู้ที่เข้าสู่ระบบ | `routes/customer.ts` |  |
| GET | `/orders/:id/rest-slip` | ผู้ที่เข้าสู่ระบบ | `routes/customer.ts` | ✓ |
| POST | `/orders/:id/rest-slip` | ผู้ที่เข้าสู่ระบบ | `routes/customer.ts` | ✓ |
| GET | `/orders/:id/review` | ผู้ที่เข้าสู่ระบบ | `routes/engage.ts` | ✓ |
| POST | `/orders/:id/review` | ผู้ที่เข้าสู่ระบบ | `routes/engage.ts` | ✓ |
| PATCH | `/orders/:id/review` | ผู้ที่เข้าสู่ระบบ | `routes/account-extras.ts` | ✓ |
| DELETE | `/orders/:id/review` | ผู้ที่เข้าสู่ระบบ | `routes/account-extras.ts` | ✓ |
| GET | `/orders/:id/slip` | ผู้ที่เข้าสู่ระบบ | `routes/customer.ts` | ✓ |
| POST | `/orders/:id/slip` | ผู้ที่เข้าสู่ระบบ | `routes/customer.ts` | ✓ |
| GET | `/orders/:id/swaps` | ผู้ที่เข้าสู่ระบบ | `routes/chat-cards.ts` | ✓ |
| POST | `/orders/:id/swaps` | ผู้ที่เข้าสู่ระบบ | `routes/chat-cards.ts` | ✓ |
| POST | `/orders/:id/swaps/:mid/answer` | ผู้ที่เข้าสู่ระบบ | `routes/chat-cards.ts` | ✓ |
| POST | `/orders/:id/typing` | ผู้ที่เข้าสู่ระบบ | `routes/engage.ts` | ✓ |
| GET | `/orders/:id/ws` | ผู้ที่เข้าสู่ระบบ | `routes/engage.ts` | ✓ |
| GET | `/orders/again` | ผู้ที่เข้าสู่ระบบ | `routes/customer.ts` | ✓ |
| GET | `/orders/history` | ผู้ที่เข้าสู่ระบบ | `routes/customer.ts` | ✓ |
| POST | `/places` | ทุกคน | `routes/places.ts` | ✓ |
| GET | `/places/names` | ทุกคน | `routes/places.ts` | ✓ |
| POST | `/places/near` | ทุกคน | `routes/places.ts` | ✓ |
| POST | `/push/apns` | ผู้ที่เข้าสู่ระบบ | `routes/engage.ts` | ✓ |
| DELETE | `/push/apns/:token` | ผู้ที่เข้าสู่ระบบ | `routes/engage.ts` | ✓ |
| POST | `/push/fcm` | ผู้ที่เข้าสู่ระบบ | `routes/engage.ts` | ✓ |
| DELETE | `/push/fcm/:token` | ผู้ที่เข้าสู่ระบบ | `routes/engage.ts` | ✓ |
| GET | `/push/inbox` | ทุกคน | `routes/engage.ts` |  |
| GET | `/push/key` | ทุกคน | `routes/engage.ts` |  |
| POST | `/push/subscribe` | ผู้ที่เข้าสู่ระบบ | `routes/engage.ts` |  |
| POST | `/push/unsubscribe` | ผู้ที่เข้าสู่ระบบ | `routes/engage.ts` |  |
| POST | `/quote` | ทุกคน | `routes/customer.ts` | ✓ |
| POST | `/reviews/:id/report` | ผู้ที่เข้าสู่ระบบ | `routes/safety.ts` | ✓ |
| GET | `/search` | ทุกคน | `routes/engage.ts` | ✓ |
| GET | `/shops` | ทุกคน | `routes/customer.ts` | ✓ |
| GET | `/shops/:id` | ทุกคน | `routes/customer.ts` | ✓ |
| GET | `/shops/:id/ask` | ผู้ที่เข้าสู่ระบบ | `routes/ask.ts` | ✓ |
| POST | `/shops/:id/ask` | ผู้ที่เข้าสู่ระบบ | `routes/ask.ts` | ✓ |
| DELETE | `/shops/:id/ask` | ผู้ที่เข้าสู่ระบบ | `routes/ask.ts` | ✓ |
| DELETE | `/shops/:id/ask/messages/:mid` | ผู้ที่เข้าสู่ระบบ | `routes/ask.ts` | ✓ |
| POST | `/shops/:id/ask/report` | ผู้ที่เข้าสู่ระบบ | `routes/ask.ts` | ✓ |
| GET | `/shops/:id/ask/ws` | ผู้ที่เข้าสู่ระบบ | `routes/ask.ts` | ✓ |
| POST | `/shops/:id/block` | ผู้ที่เข้าสู่ระบบ | `routes/safety.ts` | ✓ |
| DELETE | `/shops/:id/block` | ผู้ที่เข้าสู่ระบบ | `routes/safety.ts` | ✓ |
| GET | `/shops/:id/codes` | ทุกคน | `routes/customer.ts` | ✓ |
| GET | `/shops/:id/reviews` | ทุกคน | `routes/engage.ts` | ✓ |
| GET | `/shops/:id/slots` | ทุกคน | `routes/customer.ts` | ✓ |
| GET | `/spin/menu` | ทุกคน | `routes/engage.ts` | ✓ |
| GET | `/status` | ทุกคน | `index.ts` | ✓ |
| GET | `/team-chat` | ผู้ที่เข้าสู่ระบบ | `routes/team-chat.ts` | ✓ |
| POST | `/team-chat/cases/:no/rate` | ผู้ที่เข้าสู่ระบบ | `routes/team-chat.ts` | ✓ |
| DELETE | `/team-chat/chat` | ผู้ที่เข้าสู่ระบบ | `routes/team-chat.ts` | ✓ |
| POST | `/team-chat/messages` | ผู้ที่เข้าสู่ระบบ | `routes/team-chat.ts` | ✓ |
| POST | `/team-chat/photo` | ผู้ที่เข้าสู่ระบบ | `routes/team-chat.ts` | ✓ |
| GET | `/team-chat/photos/:id` | ผู้ที่เข้าสู่ระบบ | `routes/team-chat.ts` | ✓ |
| GET | `/team-chat/ws` | ผู้ที่เข้าสู่ระบบ | `routes/team-chat.ts` | ✓ |
| GET | `/widget` | ทุกคน | `routes/widget.ts` | ✓ |
| POST | `/widget/token` | ผู้ที่เข้าสู่ระบบ | `routes/widget.ts` | ✓ |
