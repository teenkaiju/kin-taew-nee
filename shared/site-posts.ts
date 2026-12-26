/** ข่าวและบล็อกของเว็บกลาง (/web) — รูปแบบบล็อก หมวด และการตรวจค่าที่แอดมินส่งมา (ใช้ทั้งเซิร์ฟเวอร์และหน้าแอดมิน) */
export const POST_CATEGORIES = { update: "อัปเดตแอป", shops: "สำหรับร้านค้า", story: "เบื้องหลัง", press: "ข่าวประชาสัมพันธ์" } as const;
export type PostCategory = keyof typeof POST_CATEGORIES;
export type PostBlock =
  | { t: "h"; text: string }
  | { t: "p"; text: string }
  | { t: "quote"; text: string }
  | { t: "img"; key: string; alt: string }
  | { t: "btn"; text: string; url: string };

export const POST_TITLE_MAX = 120;
export const POST_EXCERPT_MAX = 200;
export const POST_BLOCKS_MAX = 60;
const LIMIT = { h: 120, p: 4000, quote: 300, btn: 40 } as const;
export const POST_IMAGE_RE = /^images\/posts\/[a-z0-9]+\.(jpeg|png|webp)$/;
export const POST_SLUG_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/** ลิงก์ของปุ่ม: หน้าในเว็บเรา (/...) หรือ https:// เท่านั้น */
export const isPostUrl = (u: string) => (/^\/(?!\/)/.test(u) || /^https:\/\/[^\s/]+\.[^\s]+$/.test(u)) && !/[\s"'<>\\]/.test(u) && u.length <= 300;

export type PostInput = {
  title: string;
  slug: string;
  excerpt: string;
  category: PostCategory;
  cover_key: string | null;
  cover_big: string;
  cover_small: string;
  pinned: boolean;
  blocks: PostBlock[];
};

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/** ตรวจตอนบันทึกร่าง: ยอมให้ยังไม่ครบ แต่ของที่ใส่มาต้องถูกรูปแบบ */
export function cleanPost(raw: unknown): PostInput | { error: string } {
  const v = (raw ?? {}) as Record<string, unknown>;
  const slug = str(v.slug, 60).toLowerCase();
  if (!POST_SLUG_RE.test(slug)) return { error: "ที่อยู่โพสต์ใช้ a–z ตัวเลข และขีดกลาง" };
  const category = v.category as PostCategory;
  if (!Object.hasOwn(POST_CATEGORIES, String(category))) return { error: "เลือกหมวดของโพสต์" };
  const cover_key = v.cover_key == null || v.cover_key === "" ? null : String(v.cover_key);
  if (cover_key && !POST_IMAGE_RE.test(cover_key)) return { error: "รูปปกไม่ถูกต้อง" };
  if (!Array.isArray(v.blocks) || v.blocks.length > POST_BLOCKS_MAX) return { error: `ใส่ได้ไม่เกิน ${POST_BLOCKS_MAX} ส่วน` };
  const blocks: PostBlock[] = [];
  for (const b of v.blocks as Record<string, unknown>[]) {
    if (b?.t === "h" || b?.t === "p" || b?.t === "quote") blocks.push({ t: b.t, text: str(b.text, LIMIT[b.t]) });
    else if (b?.t === "img") {
      const key = String(b.key ?? "");
      if (!POST_IMAGE_RE.test(key)) return { error: "มีรูปที่ยังอัปโหลดไม่เสร็จ" };
      blocks.push({ t: "img", key, alt: str(b.alt, 160) });
    } else if (b?.t === "btn") {
      const url = str(b.url, 300);
      if (url && !isPostUrl(url)) return { error: "ลิงก์ของปุ่มต้องขึ้นต้นด้วย https:// หรือ /" };
      blocks.push({ t: "btn", text: str(b.text, LIMIT.btn), url });
    } else return { error: "มีส่วนที่ระบบไม่รู้จัก" };
  }
  return {
    title: str(v.title, POST_TITLE_MAX),
    slug,
    excerpt: str(v.excerpt, POST_EXCERPT_MAX),
    category,
    cover_key,
    cover_big: str(v.cover_big, 14),
    cover_small: str(v.cover_small, 40),
    pinned: v.pinned === true,
    blocks,
  };
}

/** ยังขาดอะไรก่อนขึ้นเว็บ (null = พร้อม) */
export function postMissing(p: Pick<PostInput, "title" | "blocks">): string | null {
  if (!p.title) return "ใส่ชื่อโพสต์ก่อน";
  if (!p.blocks.some((b) => (b.t === "p" || b.t === "h" || b.t === "quote") && b.text)) return "เขียนเนื้อหาอย่างน้อยหนึ่งส่วน";
  if (p.blocks.some((b) => b.t === "btn" && (!b.text || !b.url))) return "มีปุ่มที่ยังไม่ได้ใส่ข้อความหรือลิงก์";
  if (p.blocks.some((b) => b.t === "img" && !b.alt)) return "มีรูปที่ยังไม่ได้เขียนคำบรรยาย (สำหรับคนที่มองไม่เห็นรูป)";
  return null;
}

/** ข้อความสั้นในหน้ารวม: ใช้คำโปรย ถ้าไม่มีใช้ย่อหน้าแรก */
export function postSummary(p: Pick<PostInput, "excerpt" | "blocks">): string {
  if (p.excerpt) return p.excerpt;
  const first = p.blocks.find((b) => b.t === "p" && b.text);
  return first && "text" in first ? first.text.replace(/\s+/g, " ").slice(0, 140) : "";
}
