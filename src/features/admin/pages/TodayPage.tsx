/** วันนี้ › งานที่รอ: ทุกเรื่องอยู่รายการเดียว เรื่องด่วนอยู่บนสุด · จัดการในช่องขวาแล้วเรื่องถัดไปขึ้นเอง */
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api.ts";
import { Link } from "@/app/router.tsx";
import { ErrorBox } from "@/components/ui.tsx";
import { Loading } from "../components/Skeleton.tsx";
import { t } from "@/lib/i18n.ts";
import { useNarrow } from "@/lib/use-narrow.ts";
import { HeadLevel, Icon, Note, PageHead, Pinto } from "../components/AdminLayout.tsx";
import { ReviewDecide } from "../components/ReviewDecide.tsx";
import { MoneyTask } from "../components/MoneyTask.tsx";
import { StaleSlips, span, type Todo } from "../components/Overview.tsx";
import { TASK_ICON, TASK_LABEL, taskKey, type Task } from "../lib/tasks.ts";
import { whenTH } from "../lib/format.ts";
import BannersPage from "./BannersPage.tsx";
import DisputeDetailPage from "./DisputeDetailPage.tsx";
import DisputesPage from "./DisputesPage.tsx";
import ProblemsPage from "./ProblemsPage.tsx";
import ShopsPage from "./ShopsPage.tsx";

export default function TodayPage({
  tasks,
  todo,
  now,
  error,
  reload,
}: {
  tasks: Task[] | null;
  todo: Todo | null;
  now: number;
  error: string | null;
  reload: () => Promise<void>;
}) {
  const narrow = useNarrow();
  const [sel, setSel] = useState<string | null>(null);
  const cur = tasks?.find((x) => taskKey(x) === sel) ?? null;
  const listY = useRef(0);

  // จอใหญ่: เลือกเรื่องแรกให้ และขึ้นเรื่องถัดไปเมื่อเรื่องที่ทำจบ (เรื่องใหม่เข้ามาระหว่างทำอยู่ไม่แย่งหน้าจอ)
  useEffect(() => {
    if (!narrow && tasks?.length && !cur) setSel(taskKey(tasks[0]));
  }, [narrow, tasks, cur]);
  // มือถือ: เปิดเรื่อง = ขึ้นบนสุด · กลับ = อยู่ตำแหน่งเดิมของรายการ
  useEffect(() => {
    if (narrow) window.scrollTo(0, cur ? 0 : listY.current);
  }, [narrow, !!cur]);

  if (!tasks) return error ? <ErrorBox message={error} /> : <Loading />;
  const pick = (x: Task) => {
    if (narrow) listY.current = window.scrollY;
    setSel(taskKey(x));
  };

  return (
    <>
      <PageHead title={t("งานที่รอ")} />
      <ErrorBox message={error} />
      <div className="adm-work">
        {!(narrow && cur) && (
          <div className="adm-tasks">
            {tasks.length > 0 && (
              <ul aria-label={t("งานที่รอ")}>
                {tasks.map((x) => {
                  const [icon, tone] = TASK_ICON[x.kind];
                  const on = !narrow && cur === x;
                  return (
                    <li key={taskKey(x)}>
                      <button className={`adm-task${on ? " on" : ""}`} aria-current={on ? "true" : undefined} onClick={() => pick(x)}>
                        <span className={`adm-taskic ${tone}`}>
                          <Icon name={icon} size={24} />
                        </span>
                        <span className="txt">
                          <strong>{TASK_LABEL[x.kind]}</strong>
                          <span>{x.shop}</span>
                        </span>
                        <span className={`wait${x.urgent ? " hot" : ""}`}>
                          {x.until ? t("เหลือ {0}", { 0: span(x.until - now) }) : t("รอ {0}", { 0: span(now - x.at) })}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
            {todo && <StaleSlips todo={todo} now={now} />}
          </div>
        )}
        {cur ? (
          <article className="adm-sheet adm-taskpane" key={taskKey(cur)}>
            {narrow && (
              <button className="adm-back" onClick={() => setSel(null)}>
                <Icon name="back" size={20} />
                {t("งานที่รอ")}
              </button>
            )}
            <HeadLevel value="pane">
              <TaskBody task={cur} now={now} onDone={reload} />
            </HeadLevel>
          </article>
        ) : (
          tasks.length === 0 && (
            <div className="adm-sheet adm-clear">
              <span className="mark">
                <Pinto h={72} />
              </span>
              <strong>{t("ไม่มีงานค้างแล้ว")}</strong>
              <span className="adm-muted">{t("เรื่องใหม่จะขึ้นที่นี่และแจ้งเตือนถึงคุณ")}</span>
            </div>
          )
        )}
      </div>
    </>
  );
}

function TaskBody({ task, now, onDone }: { task: Task; now: number; onDone: () => void }) {
  switch (task.kind) {
    case "refund":
    case "payment":
      return <DisputeDetailPage id={task.id} onDone={onDone} />;
    case "silent":
      return <ProblemsPage id={task.id} onDone={onDone} />;
    case "shop":
      return <ShopsPage only={task.id} onDone={onDone} />;
    case "banner":
      return <BannersPage only={task.id} onDone={onDone} />;
    case "report":
      return <DisputesPage report={task.id} onDone={onDone} />;
    case "review":
      return <ReviewDecide id={task.id} onDone={onDone} />;
    case "topup":
    case "bill":
      return <MoneyTask kind={task.kind} id={task.id} onDone={onDone} />;
    case "overdue":
      return <OverdueTask task={task} />;
    case "help":
      return (
        <>
          <PageHead title={t("ร้านอนุญาตให้ช่วยตั้งค่าแล้ว")} />
          <span className="adm-muted">
            {task.shop} · {t("เข้าได้อีก {0}", { 0: span(task.until! - now) })}
          </span>
          <p className="adm-text">{t("เปิดหน้าร้านของเขาแล้วแก้เมนู รูป เวลาเปิด-ปิด และค่าส่งแทนได้ ร้านเห็นทุกอย่างที่แก้")}</p>
          <div className="adm-actions">
            <Link className="btn primary" href={`/admin/help/${task.id}`}>
              {t("เปิดหน้าร้านแล้วช่วยตั้ง")}
            </Link>
            <Link className="btn" href={`/admin/support?shop=${task.id}`}>
              {t("แชทกับร้าน")}
            </Link>
          </div>
        </>
      );
  }
}

/** ร้านคืนเงินเกินกำหนด: ทีมงานโอนแทนไม่ได้ ทำได้คือโทรหรือทักร้าน (เรื่องหายเองเมื่อร้านโอน) */
function OverdueTask({ task }: { task: Task }) {
  const [phone, setPhone] = useState<{ shop_phone: string | null; shop_id: string } | null>(null);
  useEffect(() => {
    api<{ refunds: { id: string; shop_phone: string | null; shop_id: string }[] }>("/admin/refunds/overdue")
      .then((r) => setPhone(r.refunds.find((x) => x.id === task.id) ?? null))
      .catch(() => {});
  }, [task.id]);
  return (
    <>
      <PageHead title={TASK_LABEL.overdue} />
      <span className="adm-muted">{t("ออเดอร์ #{0} · {1} · เลยกำหนดตั้งแต่ {2}", { 0: task.note ?? "", 1: task.shop, 2: whenTH(task.at) })}</span>
      <Note tone="warn" icon="warn">
        {t("เงินโอนตรงถึงร้าน ทีมงานโอนคืนแทนไม่ได้ ช่วยตามร้านให้โอนคืน เรื่องนี้หายเองเมื่อร้านแนบสลิปโอนคืน")}
      </Note>
      <div className="adm-actions">
        {phone?.shop_phone && (
          <a className="btn primary" href={`tel:${phone.shop_phone}`}>
            {t("โทรหาร้าน")} {phone.shop_phone}
          </a>
        )}
        {phone && (
          <Link className="btn" href={`/admin/support?shop=${phone.shop_id}`}>
            {t("แชทกับร้าน")}
          </Link>
        )}
        <Link className="btn" href={`/admin/orders?code=${task.note}`}>
          {t("ดูออเดอร์")}
        </Link>
      </div>
    </>
  );
}
