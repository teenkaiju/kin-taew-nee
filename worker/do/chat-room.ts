import { DurableObject } from "cloudflare:workers";
import type { Env } from "../types.ts";
import { ROOM_MAX_SOCKETS, roomEvent, type ChatSignal } from "../lib/chat-signal.ts";

/**
 * ห้องแชทเรียลไทม์: 1 ห้องต่อ 1 ออเดอร์ และห้องอื่นตามชื่อใน worker/services/live-room.ts (Durable Object แบบ SQLite ใช้ได้ในแผนฟรี)
 * - ถือสาย WebSocket ของลูกค้าและร้าน แบบ Hibernation: ไม่มีข้อความวิ่ง = ไม่คิดเวลา
 * - ไม่เก็บข้อความเอง (ข้อความอยู่ D1 เหมือนเดิม) แค่บอกอีกฝั่งว่า "มีของใหม่" ให้ไปโหลด
 * - วิธีต่อ: docs/CHAT-REALTIME.md
 */
export class ChatRoom extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    // แอปส่ง "ping" กันสายหลุด: ตอบ "pong" เองโดยไม่ปลุกห้อง (ไม่เสียโควตา)
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
  }

  /** worker หลักตรวจสิทธิ์แล้วส่งต่อมา (X-Chat-Role: customer | shop | team) */
  async fetch(request: Request): Promise<Response> {
    const role = request.headers.get("X-Chat-Role");
    if (role !== "customer" && role !== "shop" && role !== "team") return new Response("bad role", { status: 400 });
    // กันเปิดสายค้างเยอะเกินในห้องเดียว: ปิดสายเก่าสุด
    const open = this.ctx.getWebSockets();
    if (open.length >= ROOM_MAX_SOCKETS) open[0].close(4000, "too many");
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    this.ctx.acceptWebSocket(server, [role]);
    server.send(JSON.stringify({ t: "hello" }));
    return new Response(null, { status: 101, webSocket: client });
  }

  /** ข้อความจากแอป: ตอนนี้มีแค่ {"t":"typing"} → บอกอีกฝั่ง */
  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer) {
    const role = this.ctx.getTags(ws)[0];
    const ev = roomEvent(typeof message === "string" ? message : "", role);
    if (ev) this.broadcast(ev, role);
  }

  async webSocketClose(ws: WebSocket, code: number, reason: string) {
    try {
      ws.close(code, reason);
    } catch {
      /* ปิดไปแล้ว */
    }
  }

  /** worker หลักเรียกเมื่อมีของใหม่ (RPC) · skip = ไม่ส่งให้ฝั่งนี้ (ฝั่งที่ทำเอง) */
  async signal(ev: ChatSignal, skip?: string) {
    this.broadcast(ev, skip);
  }

  private broadcast(ev: ChatSignal, skip?: string) {
    const text = JSON.stringify(ev);
    for (const ws of this.ctx.getWebSockets()) {
      if (skip && this.ctx.getTags(ws)[0] === skip) continue;
      try {
        ws.send(text);
      } catch {
        /* สายหลุด ปล่อยให้แอปต่อใหม่ */
      }
    }
  }
}
