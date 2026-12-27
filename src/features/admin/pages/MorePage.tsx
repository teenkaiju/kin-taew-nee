import { VersionLink } from "../components/Update.tsx";
/** เพิ่มเติม (มือถือ): หมวดที่ไม่อยู่บนแถบล่าง ค้นหา ภาษา และออกจากระบบ */
import { Link } from "@/app/router.tsx";
import { useSession } from "@/app/session.tsx";
import { t } from "@/lib/i18n.ts";
import { AdminFoot, Icon, type Counts } from "../components/AdminLayout.tsx";
import { SECTIONS } from "../lib/sections.ts";

export default function MorePage({ counts }: { counts: Counts }) {
  const { me } = useSession();
  return (
    <div className="adm-narrow">
      <h1>{t("เพิ่มเติม")}</h1>
      <Link href="/admin/search" className="adm-bigsearch">
        <Icon name="search" size={22} />
        <span>{t("ค้นหาทุกอย่าง")}</span>
      </Link>
      {SECTIONS.filter((s) => !s.bar).map((s) => (
        <section key={s.id} className="adm-results">
          <h2>{t(s.label)}</h2>
          <ul>
            {s.tabs.map(([href, label]) => (
              <li key={href}>
                <Link href={href} className="adm-task slim">
                  <span className="txt">
                    <strong>{t(label)}</strong>
                  </span>
                  {counts[href] ? <span className="adm-count">{counts[href]}</span> : null}
                  <Icon name="right" size={18} />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
      <span className="adm-muted">{me?.user?.email}</span>
      <VersionLink />
      <AdminFoot />
    </div>
  );
}
