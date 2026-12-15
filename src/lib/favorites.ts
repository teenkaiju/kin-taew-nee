/** ร้านโปรดของลูกค้า (ต้องล็อกอิน) — โหลดครั้งเดียวต่อหน้า แล้วสลับแบบเห็นผลทันที */
import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api.ts";
import { apiOnce } from "@/lib/prefetch.ts";
import { navigate } from "@/app/router.tsx";
import { useSession } from "@/app/session.tsx";

export function useFavorites(): { ids: Set<string>; toggle: (shopId: string) => void } {
  const { me } = useSession();
  const [ids, setIds] = useState<Set<string>>(new Set());
  const userId = me?.user?.id ?? null;

  useEffect(() => {
    if (!userId) {
      setIds(new Set());
      return;
    }
    let alive = true;
    apiOnce<{ shop_ids: string[] }>("/favorites")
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
