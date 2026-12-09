import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { api } from "./api.ts";

export type Me = {
  user: { id: string; email: string; name: string; avatar_url: string | null; role: "customer" | "admin" } | null;
  shop: { id: string; name: string; status: string; is_open: number } | null;
};

const Ctx = createContext<{ me: Me | null; reload: () => Promise<void> }>({ me: null, reload: async () => {} });

export function SessionProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Me | null>(null);
  const reload = useCallback(async () => {
    try {
      setMe(await api<Me>("/me"));
    } catch {
      setMe({ user: null, shop: null });
    }
  }, []);
  useEffect(() => {
    reload();
  }, [reload]);
  return <Ctx.Provider value={{ me, reload }}>{children}</Ctx.Provider>;
}

export const useSession = () => useContext(Ctx);
