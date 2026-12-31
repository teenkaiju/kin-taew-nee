/** แถวในห้องทีมงาน (ร้าน ลูกค้า และแอดมิน): ป้ายวัน ข้อความ รูป การ์ดเรื่องที่แจ้ง และข้อความระบบ */
import type { ReactNode } from "react";
import { CASE_KINDS, CaseCard } from "@/components/CaseHelp.tsx";
import { dayLabel, Receipt, receiptMarks, sameGroup } from "@/components/ChatBits.tsx";
import { PhotoRow, type Pic } from "@/components/ChatPhotos.tsx";
import { Sticker, stickerOf } from "@/components/Stickers.tsx";
import { QuoteBox, type Quote } from "@/components/ChatReply.tsx";
import { Rich } from "@/components/ChatRoomParts.tsx";
import { MoreButton } from "@/components/MessageMenu.tsx";
import type { GrantMeta, SupportMsg } from "@/components/SupportThread.tsx";
import { timeTH } from "@/lib/api.ts";
import { t } from "@/lib/i18n.ts";
import { photoRun } from "@/lib/photo-groups.ts";

type Props = {
  messages: SupportMsg[];
  /** เวลาที่อีกฝั่งเปิดอ่านล่าสุด · ไม่ส่งมา = ไม่บอกสถานะอ่าน */
  peerSeen?: number;
  /** ห้องนี้มีรูป */
  photos: boolean;
  picOf: (m: SupportMsg) => Pic;
  onPhoto: (id: string) => void;
  who: (q: Quote) => string;
  grantCard?: (g: GrantMeta) => ReactNode;
  onOpenCard?: (m: SupportMsg) => void;
  onCalled?: (m: SupportMsg) => void;
};

export function SupportRows({ messages, peerSeen, photos, picOf, onPhoto, who, grantCard, onOpenCard, onCalled }: Props) {
  const said = messages.filter((m) => m.sender !== "system");
  const marks = receiptMarks(peerSeen === undefined ? [] : said, (m) => peerSeen! >= m.created_at);
  const mark = (m: SupportMsg) => (m.mine ? marks.get(said.indexOf(m)) : undefined);
  /** ข้อความถัดไปของคนเดียวกันในนาทีเดียวกัน: เวลาขึ้นที่ตัวท้ายตัวเดียว */
  const joined = (m: SupportMsg, next?: SupportMsg) =>
    next?.sender !== "system" && sameGroup(m, next) && m.author_name === next?.author_name && mark(m) === undefined;
  const meta = (m: SupportMsg) => (
    <span className="kc-meta">
      {!m.mine && m.author_name ? `${m.author_name} · ` : ""}
      {timeTH(m.created_at)}
      {mark(m) !== undefined && <Receipt read={mark(m)!} />}
    </span>
  );

  function card(m: SupportMsg) {
    if (m.kind === "grant" && m.meta && grantCard)
      return (
        <div key={m.id} className="kc-msg wide">
          {grantCard(m.meta)}
          <span className="kc-meta">{timeTH(m.created_at)}</span>
        </div>
      );
    if (m.meta && CASE_KINDS.includes(m.kind ?? ""))
      return (
        <div key={m.id} className={`kc-msg wide${m.mine ? " mine" : ""}`}>
          <div className="kc-line" data-mid={m.id}>
            <CaseCard
              kind={m.kind}
              meta={m.meta}
              onOpen={onOpenCard && (m.kind === "order" || m.kind === "setup") ? () => onOpenCard(m) : undefined}
              onCalled={onCalled ? () => onCalled(m) : undefined}
            />
            <MoreButton />
          </div>
          {meta(m)}
        </div>
      );
    if (m.sender === "system")
      return (
        <div key={m.id} className="small muted" style={{ alignSelf: "center", textAlign: "center" }}>
          {t(m.body)} · {timeTH(m.created_at)}
        </div>
      );
    return null;
  }

  function photoRow(pics: SupportMsg[], next?: SupportMsg) {
    const end = pics.at(-1)!;
    return (
      <div key={pics[0].id} className={`kc-msg${end.mine ? " mine" : ""}${joined(end, next) ? " joined" : ""}`}>
        <div className="kc-line" data-mid={pics.length > 1 ? undefined : end.id}>
          <PhotoRow pics={pics.map(picOf)} onOpen={onPhoto} />
          {pics.length === 1 && <MoreButton />}
        </div>
        {!joined(end, next) && meta(end)}
      </div>
    );
  }

  function bubble(m: SupportMsg, next: SupportMsg | undefined, follows: boolean) {
    const gone = m.kind === "unsent";
    const code = stickerOf(m);
    return (
      <div key={m.id} data-mid={m.id} className={`bubble ${m.mine ? "mine" : ""}${gone ? " unsent" : code ? " bare" : ""}${joined(m, next) ? " joined" : ""}`}>
        {!m.mine && m.author_name && !follows && (
          <span className="small" style={{ fontWeight: 600 }}>
            {m.author_name}
          </span>
        )}
        {m.reply && <QuoteBox q={m.reply} who={who(m.reply)} />}
        {code ? <Sticker code={code} /> : <span>{gone ? t(m.body) : <Rich text={m.body} />}</span>}
        {!joined(m, next) && (
          <time className="small">
            {timeTH(m.created_at)}
            {mark(m) !== undefined && <Receipt read={mark(m)!} />}
          </time>
        )}
        {!gone && <MoreButton />}
      </div>
    );
  }

  let day = "";
  let skipTo = 0;
  return (
    <>
      {messages.flatMap((m, i) => {
        const d = new Date(m.created_at * 1000).toDateString();
        const first = d !== day;
        day = d;
        if (i < skipTo) return [];
        const before = messages[i - 1];
        const run = photos ? photoRun(messages, i, (x) => x.author_name ?? "") : 0;
        if (run) skipTo = i + run;
        const line = run
          ? photoRow(messages.slice(i, i + run), messages[i + run])
          : (card(m) ?? bubble(m, messages[i + 1], !first && !!before && before.sender !== "system" && joined(before, m)));
        if (!first) return [line];
        return [
          <div key={`d-${d}`} className="kc-day">
            {dayLabel(m.created_at)}
          </div>,
          line,
        ];
      })}
    </>
  );
}
