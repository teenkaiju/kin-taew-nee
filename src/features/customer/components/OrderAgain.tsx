import { useEffect, useRef, useState } from "react";
import { baht } from "@/lib/api.ts";
import { apiOnce } from "@/lib/prefetch.ts";
import { fetchRecent, last } from "@/lib/recent.ts";
import { t } from "@/lib/i18n.ts";
import { navigate } from "@/app/router.tsx";
import { lineKey, readCart, writeCart } from "@/lib/cart.ts";
import { queueText } from "@/lib/queue-text.ts";
import { rememberSlot } from "@/lib/home-slots.ts";

export type Again = {
  id: string;
  total: number;
  shop: { id: string; name: string; is_open: boolean; prep_minutes: number; queue_minutes: number; queue_count: number };
  items: { menu_item_id: string; name: string; qty: number; choices: string[]; note: string }[];
};

/** ออเดอร์ล่าสุดที่สำเร็จ (ร้านละ 1) · null = ยังไม่รู้ · ยังไม่เข้าสู่ระบบ = ไม่มี */
export function useAgain(userId: string | null | undefined): Again[] | null {
  const [list, setList] = useState<Again[] | null>(() => last<{ orders: Again[] }>("/orders/again")?.orders ?? null);
  useEffect(() => {
    if (userId === undefined) return;
    if (userId === null) return setList([]);
    let alive = true;
    fetchRecent<{ orders: Again[] }>("/orders/again", apiOnce)
      .then((r) => alive && setList(r.orders))
      .catch(() => alive && setList((old) => old ?? []));
    return () => {
      alive = false;
    };
  }, [userId]);
  return list;
}

/** สั่งอีกครั้ง: กดแล้วใส่เมนูเดิมลงตะกร้า แล้วไปหน้ายืนยัน */
export function OrderAgain({ list }: { list: Again[] }) {
  const box = useRef<HTMLElement>(null);
  // จำความสูงไว้จองที่ตอนเปิดครั้งหน้า
  useEffect(() => {
    if (box.current) rememberSlot({ again: box.current.offsetHeight });
  }, [list]);
  if (!list.length) return null;

  function again(o: Again) {
    const cart = readCart(o.shop.id);
    for (const i of o.items) {
      const k = lineKey(i.menu_item_id, i.choices, i.note);
      cart[k] = (cart[k] ?? 0) + i.qty;
    }
    writeCart(o.shop.id, cart);
    // เมนูที่หมดหรือถูกลบ หน้ายืนยันจะแจ้งตอนคิดราคา
    navigate(`/s/${o.shop.id}/checkout`);
  }

  return (
    <section ref={box} className="stack" style={{ gap: 8 }} aria-label={t("สั่งอีกครั้ง")}>
      <h2>{t("สั่งอีกครั้ง")}</h2>
      <div className="again-row">
        {list.map((o) => (
          <div key={o.id} className="card stack" style={{ gap: 4, padding: 10 }}>
            <strong style={{ fontSize: 14 }}>{o.shop.name}</strong>
            <span className="small muted">
              {o.items.map((i) => `${i.name} ×${i.qty}`).join(" · ")} · {baht(o.total)}
            </span>
            {o.shop.is_open ? (
              <span className={`queue-tag${o.shop.queue_count ? "" : " free"}`}>{queueText(o.shop)}</span>
            ) : (
              <span className="small muted">{t("ปิดอยู่")}</span>
            )}
            <button className="btn sm primary" disabled={!o.shop.is_open} onClick={() => again(o)}>
              {t("สั่งเหมือนเดิม")}
            </button>
          </div>
        ))}
      </div>
    </section>
  );
}
