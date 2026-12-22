/** ร้านโปรดของลูกค้า (ต้องล็อกอิน) — โหลดครั้งเดียวต่อหน้า แล้วสลับแบบเห็นผลทันที */
import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api.ts";
import { apiOnce } from "@/lib/prefetch.ts";
import { fetchRecent, last, patchRecent } from "@/lib/recent.ts";
import { navigate } from "@/app/router.tsx";
import { useSession } from "@/app/session.tsx";

export function useFavorites(): { ids: Set<string>; toggle: (shopId: string) => void } {
  const { me } = useSession();
  const [ids, setIds] = useState<Set<string>>(() => new Set(last<{ shop_ids: string[] }>("/favorites")?.shop_ids));
  const userId = me?.user?.id ?? null;

  useEffect(() => {
    if (!userId) {
      setIds(new Set());
      return;
    }
    let alive = true;
    fetchRecent<{ shop_ids: string[] }>("/favorites", apiOnce)
      .then((r) => alive && setIds(new Set(r.shop_ids)))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [userId]);

  const toggle = useCallback(
    (shopId: string) => {
      if (!userId) return navigate(`/login?next=${encodeURIComponent(location.pathname)}`);
      const on = !ids.has(shopId);
      const flip = (add: boolean) =>
        setIds((prev) => {
          const next = new Set(prev);
          if (add) next.add(shopId);
          else next.delete(shopId);
          patchRecent<{ shop_ids: string[] }>("/favorites", (r) => ({ ...r, shop_ids: [...next] }));
          return next;
        });
      flip(on);
      // บันทึกไม่สำเร็จ → คืนค่าเดิม
      api(`/favorites/${shopId}`, { method: on ? "PUT" : "DELETE" }).catch(() => flip(!on));
    },
    [userId, ids]
  );

  return { ids, toggle };
}

/** เมนูโปรดของลูกค้า (GET /account/favorites · PUT/DELETE /account/favorite-menus/:id) — ยังไม่ล็อกอิน = ว่าง */
export function useFavoriteMenus(): { ids: Set<string>; ready: boolean; toggle: (menuId: string) => void } {
  const { me } = useSession();
  const [ids, setIds] = useState<Set<string>>(new Set());
  const [ready, setReady] = useState(false);
  const userId = me?.user?.id ?? null;

  useEffect(() => {
    setReady(false);
    if (!userId) {
      setIds(new Set());
      return;
    }
    let alive = true;
    api<{ menus: { id: string }[] }>("/account/favorites")
      .then((r) => {
        if (!alive) return;
        setIds(new Set(r.menus.map((m) => m.id)));
        setReady(true);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [userId]);

  const toggle = useCallback(
    (menuId: string) => {
      if (!userId) return navigate(`/login?next=${encodeURIComponent(location.pathname)}`);
      const on = !ids.has(menuId);
      const flip = (add: boolean) =>
        setIds((prev) => {
          const next = new Set(prev);
          if (add) next.add(menuId);
          else next.delete(menuId);
          return next;
        });
      flip(on);
      // บันทึกไม่สำเร็จ → คืนค่าเดิม
      api(`/account/favorite-menus/${menuId}`, { method: on ? "PUT" : "DELETE" }).catch(() => flip(!on));
    },
    [userId, ids]
  );

  return { ids, ready, toggle };
}
