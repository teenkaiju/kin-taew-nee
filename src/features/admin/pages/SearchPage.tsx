/** ค้นหาทุกอย่าง: ร้าน ลูกค้า รหัสออเดอร์ และหน้าต่าง ๆ ของแอดมิน ในช่องเดียว */
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api.ts";
import { Link } from "@/app/router.tsx";
import { Blank } from "../components/Blank.tsx";
import { ErrorBox } from "@/components/ui.tsx";
import { t } from "@/lib/i18n.ts";
import { Icon } from "../components/AdminLayout.tsx";
import { PAGE_WORDS, SECTIONS } from "../lib/sections.ts";

type Found = {
  shops: { id: string; name: string; cuisine: string | null; status: string }[];
  users: { id: string; name: string; email: string; suspended: number }[];
  order: { code: string; shop_name: string } | null;
  /** ไม่เจอตรงตัว ผลนี้เดาจากคำที่ใกล้เคียง */
  guessed?: boolean;
};
const NONE: Found = { shops: [], users: [], order: null };

export default function SearchPage() {
  const [q, setQ] = useState(() => new URLSearchParams(location.search).get("q") ?? "");
  const [found, setFound] = useState<Found>(NONE);
  const [asked, setAsked] = useState("");
  const [error, setError] = useState<string | null>(null);
  const box = useRef<HTMLInputElement>(null);
  const key = q.trim();

  useEffect(() => box.current?.focus(), []);
  useEffect(() => {
    // จำคำค้นไว้ในที่อยู่ กดกลับมาแล้วผลเดิมยังอยู่
    history.replaceState(history.state, "", `/admin/search${key ? `?q=${encodeURIComponent(key)}` : ""}`);
    if (key.length < 2) {
      setFound(NONE);
      setAsked("");
      return;
    }
    let live = true;
    const id = setTimeout(
      () =>
        api<Found>(`/admin/search?q=${encodeURIComponent(key)}`)
          .then((r) => live && (setFound(r), setAsked(key), setError(null)))
          .catch((e) => live && setError(e.message)),
      250
    );
    return () => {
      live = false;
      clearTimeout(id);
    };
  }, [key]);

  const low = key.toLowerCase();
  const pages = SECTIONS.flatMap((s) => s.tabs.map(([href, label]) => ({ href, label: t(label), sec: t(s.label), icon: s.icon }))).filter(
    (p) => !key || `${p.label} ${p.sec} ${PAGE_WORDS[p.href] ?? ""}`.toLowerCase().includes(low)
  );
  const none = key.length >= 2 && asked === key && !found.shops.length && !found.users.length && !found.order && !pages.length;

  const row = (href: string, icon: string, name: string, sub: string, tag?: string) => (
    <li key={href}>
      <Link href={href} className="adm-task">
        <span className="adm-taskic grey">
          <Icon name={icon} size={22} />
        </span>
        <span className="txt">
          <strong>{name}</strong>
          {sub && <span>{sub}</span>}
        </span>
        {tag && <span className="adm-tag bad">{tag}</span>}
      </Link>
    </li>
  );

  return (
    <div className="adm-narrow">
      <h1>{t("ค้นหาทุกอย่าง")}</h1>
      <label className="adm-bigsearch">
        <Icon name="search" size={22} />
        <input
          ref={box}
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={t("ชื่อร้าน ลูกค้า อีเมล หรือรหัสออเดอร์")}
          aria-label={t("ค้นหาทุกอย่าง")}
          autoComplete="off"
        />
      </label>
      <ErrorBox message={error} />
      {none && (
        <Blank icon="search" tone="grey" title={t("ไม่พบ “{0}”", { 0: key })} sub={t("ลองพิมพ์ชื่อร้านบางส่วน หรือรหัสออเดอร์ให้ครบ")}>
          <button
            className="btn"
            onClick={() => {
              setQ("");
              box.current?.focus();
            }}
          >
            {t("ล้างคำค้น")}
          </button>
        </Blank>
      )}
      {found.guessed && <span className="adm-muted">{t("ไม่เจอตรงตัว อาจหมายถึง")}</span>}
      {found.order && (
        <section className="adm-results">
          <h2>{t("ออเดอร์")}</h2>
          <ul>{row(`/admin/orders?code=${found.order.code}`, "order", `#${found.order.code}`, found.order.shop_name)}</ul>
        </section>
      )}
      {found.shops.length > 0 && (
        <section className="adm-results">
          <h2>{t("ร้านค้า")}</h2>
          <ul>{found.shops.map((s) => row(`/admin/shop/${s.id}`, "shop", s.name, s.status === "approved" ? (s.cuisine ?? "") : t("ยังไม่เปิดร้าน")))}</ul>
        </section>
      )}
      {found.users.length > 0 && (
        <section className="adm-results">
          <h2>{t("ลูกค้า")}</h2>
          <ul>{found.users.map((u) => row(`/admin/users?id=${u.id}`, "user", u.name || t("ไม่มีชื่อ"), u.email, u.suspended ? t("ถูกระงับ") : undefined))}</ul>
        </section>
      )}
      {pages.length > 0 && (
        <section className="adm-results">
          <h2>{t("หน้าในแอดมิน")}</h2>
          <ul className={key ? "" : "two"}>{pages.map((p) => row(p.href, p.icon, p.label, p.sec === p.label ? "" : p.sec))}</ul>
        </section>
      )}
    </div>
  );
}
