/**
 * คิวข้อความแชทที่รอส่ง (ไม่ผูกกับหน้าเว็บ จึงทดสอบได้ใน tests/unit/outbox.test.ts) · ตัวที่หน้าเว็บใช้อยู่ที่ outbox.ts
 * - ส่งทีละข้อความตามลำดับที่กด · ข้อความหน้ายังไม่ถึง ข้อความหลังรอก่อน
 * - เน็ตหลุดหรือเซิร์ฟเวอร์สะดุด = ลองใหม่เอง (0.5, 1, 2 … 30 วินาที และทันทีที่เน็ตกลับมา) นานสุด 10 นาที แล้วค่อยให้คนกดส่งใหม่
 * - ทุกครั้งที่ลองใหม่ใช้รหัสเดิม เซิร์ฟเวอร์จึงไม่บันทึกซ้ำแม้คำตอบรอบก่อนหายกลางทาง (worker/lib/send-once.ts)
 * - ออกจากห้องหรือปิดเว็บก็ยังส่งต่อ: ข้อความเก็บในเครื่องจนส่งถึง (รูปเก็บเฉพาะระหว่างเปิดเว็บอยู่)
 */
export type OutItem = {
  key: string;
  /** รหัสที่เซิร์ฟเวอร์จะให้ข้อความนี้: มีในห้องแล้ว = ส่งถึงแล้ว ไม่ต้องโชว์ว่ารอส่งซ้ำ */
  id?: string;
  body: string;
  /** วินาที */
  at: number;
  state: "sending" | "queued" | "failed";
  tries: number;
  /** ส่งไปกับข้อความ (เช่น หัวข้อเคส) */
  json?: Record<string, unknown>;
  file?: File;
  preview?: string;
  /** เซิร์ฟเวอร์ไม่รับ: บอกเหตุผล */
  error?: string;
};
export type SentMsg = { id: string; created_at: number; body: string; photo: boolean; /** รหัสข้อความที่ตอบ */ reply_to?: string; sticker?: string };
type Saved = Record<string, OutItem[]>;

/** พ้นนี้แล้วไม่ส่งเอง: ข้อความเก่าไปแล้วอาจไม่ตรงกับตอนนี้ ให้คนกดส่งเอง */
export const GIVE_UP_MS = 10 * 60_000;

export type OutboxDeps = {
  post: (path: string, item: OutItem) => Promise<{ id: string; created_at: number }>;
  /** ส่งไม่ผ่านเพราะอะไร: ลองใหม่ได้ หรือเซิร์ฟเวอร์ไม่รับ (พร้อมเหตุผล) */
  verdict: (e: unknown) => { retry: boolean; error?: string };
  idOf: (path: string, item: OutItem) => Promise<string | undefined>;
  online: () => boolean;
  now: () => number;
  load: () => Saved;
  store: (all: Saved) => void;
  /** หน่วงก่อนลองใหม่ครั้งที่ n (มิลลิวินาที) */
  backoff?: (tries: number) => number;
};

type Room = { items: OutItem[]; running: boolean; timer?: ReturnType<typeof setTimeout> };

export function createOutbox(d: OutboxDeps) {
  const rooms = new Map<string, Room>();
  const watchers = new Map<string, Set<(sent?: SentMsg) => void>>();
  const backoff = d.backoff ?? ((n: number) => Math.min(500 * 2 ** (n - 1), 30_000) * (0.8 + Math.random() * 0.4));

  /** เก็บเฉพาะข้อความตัวอักษร · เขียนทับเฉพาะห้องที่แท็บนี้ถืออยู่ */
  function save() {
    const all = d.load();
    for (const [path, r] of rooms) {
      const keep = r.items.filter((x) => !x.file).map(({ file: _f, preview: _p, ...x }) => x);
      if (keep.length) all[path] = keep;
      else delete all[path];
    }
    d.store(all);
  }
  function roomOf(path: string): Room {
    let r = rooms.get(path);
    if (!r) {
      const old = d.now() - GIVE_UP_MS;
      const items = (d.load()[path] ?? []).map((x): OutItem => ({ ...x, state: x.state === "failed" || x.at * 1000 < old ? "failed" : "queued" }));
      rooms.set(path, (r = { items, running: false }));
    }
    return r;
  }
  const tell = (path: string, sent?: SentMsg) => watchers.get(path)?.forEach((f) => f(sent));
  function patch(path: string, key: string, change: Partial<OutItem>) {
    const r = roomOf(path);
    r.items = r.items.map((x) => (x.key === key ? { ...x, ...change } : x));
    save();
    tell(path);
  }
  function take(path: string, key: string, sent?: SentMsg) {
    const r = roomOf(path);
    const it = r.items.find((x) => x.key === key);
    r.items = r.items.filter((x) => x.key !== key);
    save();
    tell(path, sent);
    // ให้รูปจริงขึ้นแทนก่อนค่อยคืนหน่วยความจำ
    if (it?.preview) setTimeout(() => URL.revokeObjectURL(it.preview!), 10_000);
  }

  async function run(path: string): Promise<void> {
    const r = roomOf(path);
    if (r.running) return;
    clearTimeout(r.timer);
    r.running = true;
    try {
      for (;;) {
        const it = r.items.find((x) => x.state !== "failed");
        if (!it) return;
        if (!d.online()) {
          if (it.state !== "queued") patch(path, it.key, { state: "queued" });
          return;
        }
        const tries = it.tries + 1;
        const id = it.id ?? (await d.idOf(path, it));
        patch(path, it.key, { state: "sending", tries, id });
        try {
          const res = await d.post(path, { ...it, tries });
          take(path, it.key, {
            id: res.id,
            created_at: res.created_at,
            body: it.body,
            photo: !!it.file,
            ...(typeof it.json?.reply_to === "string" ? { reply_to: it.json.reply_to } : {}),
            ...(typeof it.json?.sticker === "string" ? { sticker: it.json.sticker } : {}),
          });
        } catch (e) {
          // ลบทิ้งระหว่างส่ง (ออกจากระบบ)
          if (!r.items.some((x) => x.key === it.key)) continue;
          const v = d.verdict(e);
          if (v.retry && d.now() - it.at * 1000 < GIVE_UP_MS) {
            patch(path, it.key, { state: "queued" });
            if (d.online()) r.timer = setTimeout(() => run(path), backoff(tries));
            return;
          }
          patch(path, it.key, { state: "failed", error: v.error });
        }
      }
    } finally {
      r.running = false;
    }
  }

  return {
    items: (path: string) => roomOf(path).items,
    run,
    push(path: string, item: Pick<OutItem, "key" | "body" | "json" | "file" | "preview">) {
      const r = roomOf(path);
      r.items = [...r.items, { ...item, at: Math.floor(d.now() / 1000), state: d.online() ? "sending" : "queued", tries: 0 }];
      save();
      tell(path);
      return run(path);
    },
    retry(path: string, key: string) {
      patch(path, key, { state: "queued", error: undefined, at: Math.floor(d.now() / 1000) });
      return run(path);
    },
    drop: (path: string, key: string) => take(path, key),
    /** ส่งทุกห้องที่ค้างอยู่ (เปิดเว็บ เน็ตกลับมา กลับมาที่แท็บ) */
    resume() {
      for (const path of Object.keys(d.load())) roomOf(path);
      return Promise.all([...rooms.keys()].map(run));
    },
    /** เปลี่ยนบัญชี: ทิ้งทุกอย่างของคนก่อน */
    clear() {
      for (const r of rooms.values()) {
        clearTimeout(r.timer);
        r.items = [];
      }
      rooms.clear();
      d.store({});
      for (const path of watchers.keys()) tell(path);
    },
    watch(path: string, f: (sent?: SentMsg) => void) {
      const set = watchers.get(path) ?? new Set();
      watchers.set(path, set.add(f));
      return () => void set.delete(f);
    },
  };
}
