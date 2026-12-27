/**
 * โครงระหว่างโหลดของเว็บแอดมิน (แคนวาส AD-Skeleton): วางตำแหน่งเดียวกับหน้าจริง เปลี่ยนหน้าแล้วไม่มีจอว่าง
 * โผล่หลัง 100ms (โหลดเร็วกว่านั้นไม่กะพริบ) · ลดการเคลื่อนไหว = ไม่มีแสงวิ่ง
 */
import { t } from "@/lib/i18n.ts";

type Kind = "work" | "table" | "chart" | "form" | "detail" | "chat";
const KIND: [RegExp, Kind][] = [
  [/^\/admin\/(numbers|money|ad\/)/, "chart"],
  [/^\/admin\/support/, "chat"],
  [/^\/admin\/(settings|system|alerts|invite|token-promo|broadcast|posts\/)/, "form"],
  [/^\/admin\/(shop|help|disputes|problems|bill|code)\//, "detail"],
  [/^\/admin\/(all-shops|billing|topups|codes|banners|payback|posts|places|admins|audit|done|reviews)/, "table"],
];
const kindOf = (path: string): Kind => KIND.find(([re]) => re.test(path))?.[1] ?? "work";

const B = ({ w, h = 14, r = 8 }: { w: number | string; h?: number; r?: number }) => <i style={{ width: w, height: h, borderRadius: r }} />;
const Lines = ({ of }: { of: number[] }) => (
  <>
    {of.map((w, i) => (
      <B key={i} w={`${w}%`} />
    ))}
  </>
);
const Row = ({ w }: { w: number }) => (
  <div className="sk-row">
    <B w={46} h={46} r={15} />
    <span>
      <B w={`${w}%`} />
      <B w={`${w - 24}%`} h={11} />
    </span>
  </div>
);
const Pane = () => (
  <div className="sk-pane">
    <B w="46%" h={26} r={10} />
    <B w="30%" />
    <div className="sk-box">
      <Lines of={[92, 78, 84, 70]} />
    </div>
    <span className="sk-line">
      <B w={120} h={46} r={14} />
      <B w={120} h={46} r={14} />
    </span>
  </div>
);
const Nums = () => (
  <div className="sk-nums">
    {[0, 1, 2, 3].map((i) => (
      <span key={i}>
        <B w={96} h={34} r={10} />
        <B w={130} />
      </span>
    ))}
  </div>
);
const Table = ({ rows = 6 }: { rows?: number }) => (
  <div className="sk-table">
    {Array.from({ length: rows }, (_, i) => (
      <div key={i}>
        <B w={`${34 - (i % 3) * 5}%`} />
        <B w="14%" />
        <B w="12%" />
        <B w={72} h={28} r={14} />
      </div>
    ))}
  </div>
);
const Bars = () => (
  <div className="sk-pane sk-bars">
    {[52, 60, 55, 78, 72, 40, 34].map((h, i) => (
      <B key={i} w="100%" h={h * 2} r={12} />
    ))}
  </div>
);

export function Skeleton({ kind }: { kind: Kind }) {
  return (
    <div className="adm-sk" role="status" aria-label={t("กำลังโหลด")}>
      {kind === "work" || kind === "chat" ? (
        <div className="adm-work">
          <div>
            {[60, 72, 54, 66, 58].map((w, i) => (
              <Row key={i} w={w} />
            ))}
          </div>
          <Pane />
        </div>
      ) : kind === "table" ? (
        <>
          <Nums />
          <Table />
        </>
      ) : kind === "chart" ? (
        <>
          <Nums />
          <Bars />
          <Table rows={3} />
        </>
      ) : kind === "detail" ? (
        <>
          <div className="sk-row">
            <B w={84} h={84} r={24} />
            <span>
              <B w="38%" h={28} r={10} />
              <B w="24%" />
            </span>
          </div>
          <Nums />
          <div className="adm-two">
            <Pane />
            <Pane />
          </div>
        </>
      ) : (
        <div className="adm-two">
          <div className="sk-pane">
            <Lines of={[40]} />
            <B w="100%" h={48} r={14} />
            <Lines of={[34]} />
            <B w="100%" h={48} r={14} />
            <B w={130} h={46} r={14} />
          </div>
          <Pane />
        </div>
      )}
    </div>
  );
}

/** ใช้แทน Loading ของแอปอื่น: เลือกโครงตามที่อยู่หน้า */
export function Loading({ kind }: { kind?: Kind }) {
  return <Skeleton kind={kind ?? kindOf(location.pathname)} />;
}
export const PaneLoading = () => (
  <div className="adm-sk" role="status" aria-label={t("กำลังโหลด")}>
    <Pane />
  </div>
);
