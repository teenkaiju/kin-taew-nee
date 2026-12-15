import { test } from "node:test";
import assert from "node:assert/strict";
import { changedOrderId, chatSignal, roomEvent } from "../../worker/lib/chat-signal.ts";

test("roomEvent: รับแค่ typing และใส่บทบาทของคนส่ง", () => {
  assert.deepEqual(roomEvent('{"t":"typing"}', "customer"), { t: "typing", role: "customer" });
  assert.equal(roomEvent('{"t":"changed"}', "shop"), null);
  assert.equal(roomEvent('{"t":"seen","role":"shop"}', "customer"), null);
  assert.equal(roomEvent("ping", "shop"), null);
  assert.equal(roomEvent('{"t":"typing"}', undefined), null);
  assert.equal(roomEvent('{"t":"typing","x":"' + "a".repeat(300) + '"}', "shop"), null);
});

test("changedOrderId: คำขอที่เปลี่ยนออเดอร์ = บอกห้องแชท", () => {
  assert.equal(changedOrderId("POST", "/api/orders/ord_abc123/messages"), "ord_abc123");
  assert.equal(changedOrderId("POST", "/api/shop/orders/ord_abc123/status"), "ord_abc123");
  assert.equal(changedOrderId("POST", "/api/orders/ord_abc123/extras/x1/accept"), "ord_abc123");
  assert.equal(changedOrderId("POST", "/api/admin/orders/ord_abc123/refund"), "ord_abc123");
  assert.equal(changedOrderId("GET", "/api/orders/ord_abc123/messages"), null);
  assert.equal(changedOrderId("POST", "/api/orders/ord_abc123/typing"), null);
  assert.equal(changedOrderId("POST", "/api/orders/ord_abc123/chat/mute"), null);
  assert.equal(changedOrderId("POST", "/api/orders/ord_abc123/report"), null);
  assert.equal(changedOrderId("POST", "/api/orders"), null);
});

test("chatSignal: ไม่มีห้อง/ห้องล้มเหลว = เงียบ", async () => {
  await chatSignal({}, "o1", { t: "changed" });
  const sent: unknown[] = [];
  const env = {
    CHAT: {
      idFromName: (n: string) => n,
      get: (id: string) => ({
        async signal(ev: unknown, skip?: string) {
          if (id === "bad") throw new Error("down");
          sent.push([id, ev, skip]);
        },
      }),
    },
  };
  await chatSignal(env, "o1", { t: "typing", role: "shop" }, "shop");
  await chatSignal(env, "bad", { t: "changed" });
  assert.deepEqual(sent, [["o1", { t: "typing", role: "shop" }, "shop"]]);
});
