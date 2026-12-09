import { test } from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync, verify } from "node:crypto";
import { vapidJwt } from "../../worker/lib/vapid.ts";

test("VAPID JWT ลงชื่อ ES256 ถูกต้องและตรวจด้วยกุญแจสาธารณะได้", async () => {
  const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
  const jwt = await vapidJwt(JSON.stringify(privateKey.export({ format: "jwk" })), "https://fcm.googleapis.com", "https://example.dev", 1000);
  const [h, p, s] = jwt.split(".");
  assert.deepEqual(JSON.parse(Buffer.from(h, "base64url").toString()), { typ: "JWT", alg: "ES256" });
  const payload = JSON.parse(Buffer.from(p, "base64url").toString());
  assert.equal(payload.aud, "https://fcm.googleapis.com");
  assert.equal(payload.exp, 1000 + 12 * 3600);
  const ok = verify("sha256", Buffer.from(`${h}.${p}`), { key: publicKey, dsaEncoding: "ieee-p1363" }, Buffer.from(s, "base64url"));
  assert.ok(ok);
});
