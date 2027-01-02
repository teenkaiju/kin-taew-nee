/**
 * ตอบกลับ คัดลอก และยกเลิกข้อความ ใช้ทุกห้องแชท (ออเดอร์ ถามก่อนสั่ง ทีมงาน) · เพิ่มรายการใหม่ในเมนู: extra
 * ห้องวาง root ที่ section, bind ที่กล่องรายการ, bar เหนือช่องพิมพ์ และ layer ท้ายห้อง · ส่งข้อความ = take() ได้รหัสที่ตอบแล้วปิดแถบ
 */
import { useRef, useState, type ReactNode } from "react";
import { ReplyBar, type Quote } from "@/components/ChatReply.tsx";
import { UnsendSheet, useMessageMenu, type MenuItem } from "@/components/MessageMenu.tsx";
import { api } from "@/lib/api.ts";
import { haptic } from "@/lib/haptics.ts";
import { t } from "@/lib/i18n.ts";
import { toast } from "@/lib/motion.tsx";
import type { OutItem } from "@/lib/outbox-core.ts";

/** ข้อความที่ใช้เมนูได้ · unsend_until = คนที่เปิดอยู่ยกเลิกได้ถึงเมื่อไร */
export type Said = Omit<Quote, "kind"> & { kind?: string; unsend_until?: number; reply?: Quote };
export const quoteOf = ({ id, body, kind, mine, by, author_name, sticker }: Said): Quote => ({
  id,
  body,
  kind: kind ?? "text",
  mine,
  by,
  author_name,
  sticker,
});
/** ข้อความรอส่งใช้รหัสคนละแบบกับข้อความในห้อง */
export const pendingMid = (p: OutItem) => `wait:${p.key}`;

type Options<M extends Said> = {
  messages: M[];
  pending: OutItem[];
  drop: (key: string) => void;
  /** ชื่อคนพิมพ์ข้อความที่จะตอบ */
  who: (q: Quote) => string;
  /** ห้องยังส่งข้อความได้ */
  open: boolean;
  /** ยกเลิกข้อความที่ส่งแล้ว · ไม่ใส่ = ห้องนี้ยกเลิกไม่ได้ */
  onUnsend?: (m: M) => void;
  extra?: (m: M) => MenuItem[];
};

async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast(t("คัดลอกแล้ว"));
  } catch {
    toast(t("คัดลอกไม่ได้"));
  }
}

export const canUnsend = (m: Said) => !!m.unsend_until && Date.now() / 1000 < m.unsend_until;

export function useMessageActions<M extends Said>({ messages, pending, drop, who, open, onUnsend, extra }: Options<M>) {
  const [to, setTo] = useState<Quote | null>(null);
  const root = useRef<HTMLElement>(null);
  const find = (id: string) => messages.find((m) => m.id === id);
  const reply = (id: string) => {
    const m = find(id);
    if (!m) return;
    setTo(quoteOf(m));
    root.current?.querySelector<HTMLTextAreaElement>(".kc-input")?.focus();
  };
  const unsendable = (id: string) => {
    const m = find(id);
    return !!onUnsend && !!m && m.kind !== "unsent" && canUnsend(m);
  };
  const itemsOf = (id: string): MenuItem[] => {
    const p = pending.find((x) => pendingMid(x) === id);
    if (p)
      return [
        ...(p.file || p.json?.sticker ? [] : [{ icon: "copy" as const, label: t("คัดลอก"), run: () => void copy(p.body) }]),
        // ยังไม่ถึงเซิร์ฟเวอร์: เอาออกจากคิวได้เลย
        { icon: "trash", label: t("ยกเลิกข้อความ"), bad: true, run: () => drop(p.key) },
      ];
    const m = find(id);
    if (!m || m.kind === "unsent") return [];
    return [
      ...(open ? [{ icon: "reply" as const, label: t("ตอบกลับ"), run: () => reply(id) }] : []),
      ...(extra?.(m) ?? []),
      ...((m.kind ?? "text") === "text" ? [{ icon: "copy" as const, label: t("คัดลอก"), run: () => void copy(m.body) }] : []),
      ...(unsendable(id) ? [{ icon: "trash" as const, label: t("ยกเลิกข้อความ"), bad: true, run: () => onUnsend!(m) }] : []),
    ];
  };
  const menu = useMessageMenu(itemsOf);
  // ข้อความที่กำลังจะตอบถูกยกเลิกไปแล้ว: แถบบอกตามจริง
  const now = to && find(to.id);
  const shown = to && (now?.kind === "unsent" ? { ...to, gone: "unsent" as const } : to);
  const bar: ReactNode = open && shown && <ReplyBar q={shown} who={who(shown)} onClose={() => setTo(null)} />;
  return {
    root,
    bind: menu.bind,
    layer: menu.layer,
    bar,
    reply,
    /** กำลังจะส่งข้อความ: รหัสที่ตอบ (ถ้ามี) แล้วปิดแถบ */
    take() {
      setTo(null);
      return to?.id;
    },
    /** แก้ข้อความที่ส่งไม่ไป: กลับมาตอบข้อความเดิม */
    again: (p: OutItem) => {
      const m = find(String(p.json?.reply_to ?? ""));
      if (m) setTo(quoteOf(m));
    },
    /** ข้อความเดิมของข้อความรอส่ง */
    quoteFor: (p: OutItem) => {
      const m = find(String(p.json?.reply_to ?? ""));
      return m ? quoteOf(m) : undefined;
    },
    photo: {
      onReply: open ? reply : undefined,
      canUnsend: unsendable,
      onUnsend: (id: string) => {
        const m = find(id);
        if (m) onUnsend?.(m);
      },
    },
  };
}
export type MessageActions = ReturnType<typeof useMessageActions>;

/** ลูกค้าและร้านยกเลิกข้อความของตัวเอง: ถามก่อน แล้วให้เซิร์ฟเวอร์ตัดสินเรื่องเวลา · path = ที่อยู่ของข้อความในห้อง */
export function useUnsend(path: string, toShop: boolean, reload: () => unknown) {
  const [id, setId] = useState<string | null>(null);
  async function run(mid: string) {
    try {
      await api(`${path}/${mid}`, { method: "DELETE" });
      haptic("success");
    } catch (e: any) {
      haptic("warning");
      toast(t(e.message));
    }
    await reload();
  }
  const layer: ReactNode = id && <UnsendSheet note={toShop ? t("ร้านอาจอ่านไปแล้ว") : t("ลูกค้าอาจอ่านไปแล้ว")} onYes={() => run(id)} onClose={() => setId(null)} />;
  return { ask: (m: { id: string }) => setId(m.id), layer };
}
