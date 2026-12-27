import type { Env } from "../types.ts";
import { nameScore } from "../../shared/food-search.ts";

export type Guess = { kind: "shop" | "user"; id: string; text: string; sub: string };
/** จำนวนลูกค้าล่าสุดที่เดาชื่อให้ (คำขอละไม่เกิน 10 ms ในแผนฟรี) */
const USERS = 1000;

/** เดาชื่อร้านและลูกค้าจากที่แอดมินพิมพ์ ตรงกว่าขึ้นก่อน */
export async function guessNames(env: Env, raw: string, kinds: Guess["kind"][], max = 8): Promise<Guess[]> {
  const q = raw.trim().slice(0, 60);
  if (!q) return [];
  const [shops, users] = await Promise.all([
    kinds.includes("shop")
      ? env.DB.prepare("SELECT id, name, cuisine, phone FROM shops WHERE demo_only = 0 AND closed_at IS NULL LIMIT 2000").all<{
          id: string;
          name: string;
          cuisine: string | null;
          phone: string | null;
        }>()
      : null,
    kinds.includes("user")
      ? env.DB.prepare(
          "SELECT id, name, nickname, email FROM users WHERE role = 'customer' AND is_demo = 0 AND deleted_at IS NULL ORDER BY last_seen_at DESC LIMIT ?"
        )
          .bind(USERS)
          .all<{ id: string; name: string; nickname: string | null; email: string | null }>()
      : null,
  ]);
  const low = q.toLowerCase();
  const hits: (Guess & { score: number })[] = [];
  for (const s of shops?.results ?? []) {
    const score = Math.max(nameScore(q, s.name), low.length >= 3 && s.phone?.includes(low) ? 65 : 0);
    if (score) hits.push({ kind: "shop", id: s.id, text: s.name, sub: s.cuisine ?? "", score });
  }
  for (const u of users?.results ?? []) {
    const nick = u.nickname?.trim();
    const score = Math.max(nameScore(q, u.name), nick ? nameScore(q, nick) : 0, low.length >= 2 && u.email?.toLowerCase().startsWith(low) ? 65 : 0);
    // ร้านขึ้นก่อนเมื่อตรงเท่ากัน
    if (score) hits.push({ kind: "user", id: u.id, text: nick || u.name, sub: u.email ?? "", score: score - 1 });
  }
  return hits
    .sort((a, b) => b.score - a.score || a.text.length - b.text.length)
    .slice(0, max)
    .map(({ score: _, ...g }) => g);
}
