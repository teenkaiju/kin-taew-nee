// รายการคำสั่ง API ทั้งหมด อ่านจากโค้ดจริง → docs/API-LIST.md
//   node scripts/api-list.mjs         เขียนไฟล์ใหม่
//   node scripts/api-list.mjs check   ไม่ผ่านเมื่อ (1) รายการไม่ตรงกับโค้ด (2) แอปมือถือเรียกคำสั่งที่ไม่มีแล้ว
//                                     (3) คำสั่งที่แอปเคยใช้หายไป (4) คำสั่งที่แอปใช้ยังไม่มีคู่มือใน docs/APP-API.md
// คำสั่งที่แอปเคยใช้เก็บใน tests/shapes/app-commands.json (เพิ่มได้ ไม่ลบเอง เพราะแอปรุ่นเก่ายังอยู่ในมือถือคน)
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const LIST = "docs/API-LIST.md";
const GUIDE = "docs/APP-API.md";
const USED = "tests/shapes/app-commands.json";
const METHODS = ["get", "post", "put", "patch", "delete", "all", "on"];

const read = (f) => readFileSync(join(ROOT, f), "utf8");
const fail = (msg) => {
  throw new Error(`api-list: ${msg}`);
};

/** ตัดคอมเมนต์ออก · ต้องมีช่องว่างนำหน้า ไม่งั้น "/orders/*" ในข้อความจะถูกนับเป็นคอมเมนต์ */
const noComments = (s) => s.replace(/(?<=^|\s)\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " ")).replace(/^\s*\/\/.*$/gm, "");

const join2 = (base, path) => (base + "/" + path).replace(/\/{2,}/g, "/").replace(/(.)\/$/, "$1");

/** คำสั่งและตัวตรวจสิทธิ์ (use) ของ router ตัวหนึ่ง ตามลำดับที่เขียน */
function routerSteps(src, name, file) {
  const steps = [];
  const starts = [...src.matchAll(new RegExp(`^${name}\\.(use|${METHODS.join("|")})\\(`, "gm"))];
  starts.forEach((m, i) => {
    const text = src.slice(m.index + m[0].length, starts[i + 1]?.index ?? src.length);
    const lit = /^\s*"([^"]*)"\s*,/.exec(text);
    if (!lit) fail(`${file}: ${name}.${m[1]}(…) ต้องใส่ที่อยู่เป็นข้อความตรงๆ ตัวอ่านรายการถึงจะเห็น`);
    // ส่วนก่อนตัวทำงาน (requireUser, rateLimit(…)) บอกว่าใครใช้ได้
    const rest = text.slice(lit[0].length);
    const head = m[1] === "use" ? rest.split(";")[0] : rest.split(/=>/)[0];
    steps.push({ kind: m[1], path: lit[1], head, body: rest, file });
  });
  return steps;
}

/** ทุกอย่างที่ต่อเข้า app ใน worker/index.ts ตามลำดับจริง (Hono ใช้ตัวตรวจสิทธิ์ที่ต่อไว้ก่อนหน้า) */
function allSteps() {
  const index = noComments(read("worker/index.ts"));
  const from = {};
  for (const [, def, named, path] of index.matchAll(/^import\s+(?:(\w+)\s*,?\s*)?(?:\{([^}]*)\}\s*)?from\s+"\.\/(routes\/[^"]+)"/gm)) {
    if (def) from[def] = { file: `worker/${path}`, name: "default" };
    for (const n of (named ?? "")
      .split(",")
      .map((x) => x.trim())
      .filter(Boolean)) {
      const [orig, as] = n.split(/\s+as\s+/);
      from[as ?? orig] = { file: `worker/${path}`, name: orig };
    }
  }
  const out = [];
  const files = new Map();
  const mounts = [...index.matchAll(/^app\.(\w+)\(/gm)];
  const direct = routerSteps(index, "app", "worker/index.ts");
  let d = 0;
  for (const m of mounts) {
    if (m[1] !== "route") {
      if (m[1] === "use" || METHODS.includes(m[1])) out.push(direct[d++]);
      continue;
    }
    const r = /^app\.route\("([^"]*)",\s*(\w+)\)/.exec(index.slice(m.index)) ?? fail("app.route อ่านไม่ออก");
    const src = from[r[2]] ?? fail(`ไม่รู้ว่า ${r[2]} มาจากไฟล์ไหน`);
    if (!files.has(src.file)) files.set(src.file, noComments(read(src.file)));
    const text = files.get(src.file);
    const name = src.name === "default" ? /^export default (\w+)/m.exec(text)?.[1] : src.name;
    const steps = routerSteps(text, name, src.file);
    if (!steps.some((s) => s.kind !== "use")) fail(`${src.file}: ไม่พบคำสั่งของ ${name}`);
    for (const s of steps) out.push({ ...s, path: join2(r[1], s.path) });
  }
  // ไฟล์ใน routes/ ที่มี router แต่ไม่ได้ต่อเข้า app = ลืมต่อ หรือรายการจะขาด
  for (const f of readdirSync(join(ROOT, "worker/routes")).filter((x) => x.endsWith(".ts")))
    if (!files.has(`worker/routes/${f}`) && /new Hono</.test(read(`worker/routes/${f}`))) fail(`worker/routes/${f} ยังไม่ได้ต่อใน worker/index.ts`);
  return out;
}

const covers = (pattern, path) =>
  pattern === "*" || pattern === "/*" ? true : pattern.endsWith("/*") ? (path + "/").startsWith(pattern.slice(0, -1)) : pattern === path;

/** กติกาพนักงานและโหมดช่วยร้าน อ่านจากรายการอนุญาตจริง */
function shopRules() {
  const staff = noComments(read("worker/services/staff.ts"));
  const help = noComments(read("worker/services/help.ts"));
  const pick = (block) => [...block.matchAll(/\["([A-Z]+)",\s*\/(.+)\/[,\]]/g)].map(([, m, re]) => [m, new RegExp(re)]);
  const part = (src, a, b) => {
    const i = src.indexOf(a);
    const j = src.indexOf(b, i + a.length);
    return i < 0 || j < 0 ? fail(`หา "${a}" ไม่เจอ`) : src.slice(i, j);
  };
  const rules = {
    หน้าร้าน: pick(part(staff, "  front: [", "\n  ],")),
    คนส่ง: pick(part(staff, "  delivery: [", "\n  ],")),
    ทีมงานช่วยร้าน: pick(part(help, "const ALLOWED", "\n];")),
  };
  for (const [k, v] of Object.entries(rules)) if (!v.length) fail(`อ่านสิทธิ์ของ${k}ไม่ออก`);
  return (method, path) => {
    const sub = path.replace(/^\/shop/, "").replace(/:\w+/g, "x") || "/";
    return Object.entries(rules).flatMap(([who, list]) => (list.some(([m, re]) => m === method && re.test(sub)) ? [who] : []));
  };
}

function apiList() {
  const steps = allSteps();
  const shopWho = shopRules();
  const out = new Map();
  const uses = [];
  for (const s of steps) {
    if (s.kind === "use") {
      uses.push(s);
      continue;
    }
    if (s.kind === "on") fail(`${s.file}: ยังไม่รองรับ .on(…) ใน ${s.path}`);
    // แอดมินทดลอง: ทางรวมที่ตอบ 403 ไม่ใช่คำสั่ง
    if (s.kind === "all") {
      if (s.file.endsWith("/admin-demo.ts")) continue;
      fail(`${s.file}: ยังไม่รองรับ .all(…) ใน ${s.path}`);
    }
    const method = s.kind.toUpperCase();
    const key = `${method} ${s.path}`;
    if (s.file.endsWith("/admin-demo.ts")) {
      out.set(key, { method, path: s.path, file: null, demo: true });
      continue;
    }
    const prev = out.get(key);
    if (prev?.file) fail(`${key} มีสองที่: ${prev.file} กับ ${s.file} (ตัวหลังไม่ถูกเรียก)`);
    const heads = [s.head, ...uses.filter((u) => covers(u.path, s.path)).map((u) => u.head)].join(" ");
    let who;
    if (/\brequireAdmin\b/.test(heads)) who = prev?.demo ? "แอดมิน (แอดมินทดลองดูได้)" : "แอดมิน";
    else if (/\bstaffGuard\b/.test(heads)) who = ["เจ้าของร้าน", ...shopWho(method, s.path)].join(" · ");
    else if (/\brequireUser\b/.test(heads)) who = "ผู้ที่เข้าสู่ระบบ";
    else who = "ทุกคน";
    out.set(key, { method, path: s.path, who, file: s.file });
  }
  const list = [...out.values()];
  for (const r of list) if (!r.file) fail(`${r.method} ${r.path} มีแต่ในแอดมินทดลอง`);
  return list;
}

// ---------- คำสั่งที่แอปมือถือเรียก ----------
const APPS = ["ios", "ios-shop", "android-native", "android-shop-native"];
/** โค้ดที่แอป iOS สองตัวใช้ร่วมกัน นับเป็นของทั้งสองแอป */
const SHARED = { ios: "ios-shared", "ios-shop": "ios-shared" };

/** ไฟล์โค้ดของแอป (ไม่รวมชุดทดสอบและของที่ build แล้ว) */
function appFiles(dir) {
  const out = [];
  const walk = (d) => {
    for (const e of readdirSync(join(ROOT, d), { withFileTypes: true })) {
      if (e.isDirectory()) {
        if (!/^(build|Pods|DerivedData|\..*|test|androidTest|.*Tests|node_modules)$/.test(e.name)) walk(`${d}/${e.name}`);
      } else if (/\.(swift|kt)$/.test(e.name)) out.push(`${d}/${e.name}`);
    }
  };
  walk(dir);
  return out;
}

/** วิธีเรียก จากคำสั่งที่อยู่ก่อนหน้าที่อยู่ในบรรทัดเดียวกัน (ไม่รู้ = null เท่ากับทุกวิธีที่มีจริง) */
function methodOf(before, after) {
  const named = /^[^"]*method:\s*"([A-Z]+)"/.exec(after)?.[1] ?? /"(GET|POST|PUT|PATCH|DELETE)",\s*$/.exec(before)?.[1];
  if (named) return named;
  const calls = [
    ...before.matchAll(
      /(?:\.|\b)(getIfAvailable|get|fetch|last|raw|warm|postUnit|postJson|post|putJson|put|patchJson|patch|delete|upload\w*|say\w*|Loader|AuthImage|SlipZoom|ZoomImage|PhotoViewer|ChatThumb|liveRoom|rememberLiveRoom|authImage\w*)\s*(?:<[^(]*>)?\(/g
    ),
  ];
  const c = calls.at(-1)?.[1];
  if (!c) return null;
  if (/^(post|upload|say)/.test(c)) return "POST";
  if (/^put/.test(c)) return "PUT";
  if (/^patch/.test(c)) return "PATCH";
  return c === "delete" ? "DELETE" : "GET";
}

/** หาคำสั่งจากที่อยู่ที่แอปเขียน · "*" = ค่าที่แอปใส่เอง (id หรือชื่อคำสั่งย่อย) */
function findRoutes(list, method, path) {
  const want = path.split("/").slice(1);
  const fit = (r, tail) => {
    const have = r.path.split("/").slice(1);
    if (tail ? have.length <= want.length : have.length !== want.length) return -1;
    let score = 0;
    for (let i = 0; i < want.length; i++) {
      const param = have[i].startsWith(":");
      if (want[i].includes("*")) score += param ? 2 : 0;
      else if (want[i] === have[i]) score += 2;
      else if (param) score += 1;
      else return -1;
    }
    return score;
  };
  for (const tail of [false, true]) {
    if (tail && !want.at(-1).includes("*")) break;
    const hits = list.filter((r) => !method || r.method === method).map((r) => ({ r, n: fit(r, tail) }));
    const best = Math.max(...hits.map((h) => h.n), -1);
    if (best >= 0) return hits.filter((h) => h.n === best).map((h) => h.r);
  }
  return [];
}

function appCommands(list) {
  const used = new Map();
  const missing = [];
  for (const app of APPS)
    for (const file of [...appFiles(app), ...(SHARED[app] ? appFiles(SHARED[app]) : [])]) {
      read(file)
        .split("\n")
        .forEach((line, i) => {
          if (/^\s*(\/\/|\*|\/\*)/.test(line)) return;
          // \(id) ของ Swift และ $id ${o.id} ของ Kotlin → *
          const flat = line.replace(/\\\((?:[^()]|\([^()]*\))*\)/g, "*").replace(/\$\{[^}]*\}|\$\w+/g, "*");
          for (const m of flat.matchAll(/"(\/[a-z][a-zA-Z0-9/_*.-]*)(\?[^"]*)?"/g)) {
            const before = flat.slice(0, m.index);
            const path = m[1].replace(/(.)\/$/, "$1");
            const hits = findRoutes(list, methodOf(before, flat.slice(m.index)), path);
            for (const r of hits) {
              const key = `${r.method} ${r.path}`;
              used.set(key, (used.get(key) ?? new Set()).add(app));
            }
            if (!hits.length && /(?:\b[Aa]pi|APIClient\.shared)\.\w+(?:<[^(]*>)?\([^"]*(?:"[A-Z]+",\s*)?$|Loader<\w+>\($/.test(before))
              missing.push(`${file}:${i + 1} ${path}`);
          }
        });
    }
  return { used, missing };
}

// ---------- คู่มือและไฟล์รายการ ----------
/** :eid กับ :id ถือว่าเป็นคำสั่งเดียวกัน (ชื่อตัวแปรเปลี่ยนได้ แอปไม่เห็น) */
const same = (key) => key.replace(/\{[^}]*\}/g, "").replace(/:\w+/g, ":x");

/** มีคู่มือแล้วไหม · `:step{out|done}` = ต้องมีแถวของทุกตัวเลือก */
function documented(guide, key) {
  const either = key.match(/:\w+\{([^}]*\|[^}]*)\}/);
  if (!either) return guide.has(same(key));
  return guide.has(same(key)) || either[1].split("|").every((x) => guide.has(same(key.replace(either[0], x))));
}

/** คำสั่งที่มีคู่มือแล้ว: หัวข้อหรือตารางใน APP-API.md ที่เขียน `GET /ที่อยู่` (มี ?ตัวเลือก ต่อท้ายได้) */
function guideKeys() {
  // นับเฉพาะหัวข้อของคำสั่ง หรือช่องแรกของตาราง · แค่พูดถึงในประโยคไม่นับว่ามีคู่มือ
  const out = new Set();
  for (const line of read(GUIDE).split("\n")) {
    const at = line.match(/^(?:#+ .*|\| )`((?:GET|POST|PUT|PATCH|DELETE)) (\/[^`\s?]*)[^`]*`/);
    if (at) out.add(same(`${at[1]} ${at[2]}`));
  }
  return out;
}

const GROUPS = [
  ["ล็อกอินและบัญชี", /^\/(auth|account|me)(\/|$)/],
  ["แอดมิน (เว็บแอดมินเท่านั้น แอปมือถือไม่ใช้)", /^\/admin\//],
  ["ร้านค้าและพนักงาน", /^\/(shop|staff|bills)(\/|$)/],
  ["ลูกค้าและทั่วไป", /./],
];

function render(list, guide) {
  const rows = (re, taken) =>
    list
      .filter((r) => !taken.has(r) && re.test(r.path) && taken.add(r))
      .sort((a, b) => (a.path === b.path ? METHODS.indexOf(a.method.toLowerCase()) - METHODS.indexOf(b.method.toLowerCase()) : a.path < b.path ? -1 : 1));
  const taken = new Set();
  const out = [
    "# รายการคำสั่ง API ทั้งหมด",
    "",
    "> ไฟล์นี้สร้างจากโค้ดด้วย `npm run api:list` ห้ามแก้เอง · `npm run check` ไม่ผ่านเมื่อไม่ตรงกับโค้ด",
    "",
    // ไม่ใส่จำนวนในไฟล์: PR ที่เพิ่มคนละคำสั่งจะได้ไม่ชนกัน
    `ทุกที่อยู่ขึ้นต้นด้วย \`/api\` · วิธีใช้ ช่องที่ส่งและได้รับ อยู่ใน [APP-API.md](APP-API.md) (มี ✓ ในช่องคู่มือ)`,
    "",
    "**ใครใช้ได้** คือด่านแรกก่อนถึงคำสั่ง · หลังจากนั้นแต่ละคำสั่งยังตรวจอีกว่าเป็นเจ้าของข้อมูลนั้นจริง (ออเดอร์ของตัวเอง ร้านของตัวเอง) ไม่ใช่ = 404",
    "",
  ];
  const sections = GROUPS.map(([title, re]) => [title, rows(re, taken)]);
  for (const [title, rs] of sections) {
    out.push(`## ${title}`, "", "| วิธี | ที่อยู่ | ใครใช้ได้ | ไฟล์ | คู่มือ |", "|---|---|---|---|---|");
    for (const r of rs)
      out.push(
        `| ${r.method} | \`${r.path.replace(/\{([^}]*)\}/, "").replace(/\|/g, "\\|")}\` | ${r.who} | \`${r.file.replace("worker/", "")}\` | ${documented(guide, `${r.method} ${r.path}`) ? "✓" : ""} |`
      );
    out.push("");
  }
  return out.join("\n");
}

function main(mode) {
  const list = apiList();
  const live = new Set(list.map((r) => same(`${r.method} ${r.path}`)));
  const { used, missing } = appCommands(list);
  const guide = guideKeys();
  const text = render(list, guide);
  const saved = JSON.parse(read(USED));

  if (mode !== "check") {
    writeFileSync(join(ROOT, LIST), text);
    const next = [...new Set([...saved, ...used.keys()])].sort();
    writeFileSync(join(ROOT, USED), JSON.stringify(next, null, 2) + "\n");
    console.log(`${LIST}: ${list.length} คำสั่ง · ${USED}: ${next.length} คำสั่ง (ใหม่ ${next.length - saved.length})`);
    return 0;
  }

  const errors = [];
  if (read(LIST) !== text) errors.push(`${LIST} ไม่ตรงกับโค้ด: รัน npm run api:list แล้ว commit ไฟล์ที่ได้`);
  for (const x of missing) errors.push(`แอปเรียกคำสั่งที่ไม่มีในหลังบ้าน: ${x}`);
  for (const key of saved)
    if (!live.has(same(key))) errors.push(`${key} หายไป แต่แอปรุ่นเก่ายังเรียกอยู่ เอากลับมา หรือถามเจ้าของก่อน (docs/APP-API.md "แก้ API โดยไม่ให้แอปรุ่นเก่าพัง")`);
  for (const key of saved) if (live.has(same(key)) && !documented(guide, key)) errors.push(`${key} ยังไม่มีคู่มือใน ${GUIDE}`);
  const known = new Set(saved.map(same));
  for (const [key, apps] of used) {
    if (known.has(same(key))) continue;
    // คนทำ Android ไม่แก้ไฟล์กลาง: เตือนพอ ทีมเว็บ + iOS จดให้
    const onlyAndroid = [...apps].every((a) => a.startsWith("android"));
    const msg = `แอปเริ่มใช้ ${key} แต่ยังไม่ได้จดไว้: รัน npm run api:list แล้วเขียนคู่มือใน ${GUIDE}`;
    if (onlyAndroid) console.warn(`เตือน: ${msg}`);
    else errors.push(msg);
  }
  if (errors.length) {
    console.error("API ยังไม่ผ่าน:\n" + errors.map((e) => "- " + e).join("\n"));
    return 1;
  }
  console.log(`API ok (${list.length} คำสั่ง · แอปมือถือใช้ ${saved.length} มีคู่มือครบ)`);
  return 0;
}

process.exit(main(process.argv[2]));
