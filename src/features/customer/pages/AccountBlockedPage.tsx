/** ร้านที่บล็อกไว้: รายชื่อจาก GET /blocks (shops) · เลิกบล็อก = DELETE /shops/:id/block · ร้านกลับมาในรายการร้านและแชทได้ */
import { useEffect, useState } from "react";
import { api } from "@/lib/api.ts";
import { ErrorBox, Loading } from "@/components/ui.tsx";
import { EmptyState, toast } from "@/lib/motion.tsx";
import { t } from "@/lib/i18n.ts";
import { AcctIcon, AcctSubpage, useSignedIn } from "./AccountSettingsPage.tsx";
import { initialOf } from "@/lib/initial.ts";

type Shop = { id: string; name: string; image_url: string | null };

export default function AccountBlockedPage() {
  const user = useSignedIn("/account/blocked");
  const [shops, setShops] = useState<Shop[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!user) return;
    api<{ shops?: Shop[] }>("/blocks")
      .then((r) => setShops(r.shops ?? []))
      .catch((e) => setError(e.message));
  }, [user?.id]);

  async function unblock(s: Shop) {
    setBusy(s.id);
    setError(null);
    try {
      await api(`/shops/${s.id}/block`, { method: "DELETE" });
      setShops((cur) => cur?.filter((x) => x.id !== s.id) ?? null);
      toast(t("เลิกบล็อก {0} แล้ว", { 0: s.name }));
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(null);
    }
  }

  if (!user) return <Loading />;
  return (
    <AcctSubpage back="/account/settings" title={t("ร้านที่บล็อกไว้")}>
      <ErrorBox message={error} />
      {!shops ? (
        error ? null : (
          <Loading />
        )
      ) : shops.length === 0 ? (
        <EmptyState icon={<AcctIcon name="block" size={28} />} title={t("ยังไม่ได้บล็อกร้านไหน")} sub={t("บล็อกร้านได้จากเมนูในแชทของออเดอร์")} />
      ) : (
        <>
          <ul className="acct-card" aria-label={t("ร้านที่บล็อกไว้")}>
            {shops.map((s) => (
              <li key={s.id} className="acct-row static acct-blocked">
                {s.image_url ? (
                  <img className="acct-thumb" src={s.image_url} alt="" width={44} height={44} loading="lazy" />
                ) : (
                  <span className="ord-avatar acct-thumb" aria-hidden="true">
                    {initialOf(s.name)}
                  </span>
                )}
                <span className="acct-row-text">
                  <span className="acct-ellipsis">{s.name}</span>
                </span>
                <button
                  type="button"
                  className="btn sm acct-pill"
                  disabled={busy === s.id}
                  aria-label={t("เลิกบล็อก {0}", { 0: s.name })}
                  onClick={() => unblock(s)}
                >
                  {t("เลิกบล็อก")}
                </button>
              </li>
            ))}
          </ul>
          <p className="acct-note">{t("ร้านที่บล็อกไว้จะไม่ขึ้นในรายการร้าน วงล้อ และส่งแชทหาคุณไม่ได้")}</p>
        </>
      )}
    </AcctSubpage>
  );
}
