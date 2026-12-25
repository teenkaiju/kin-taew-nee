// เลขเวอร์ชันของทุกแอปอยู่ที่ versions.json (ดู shared/release.ts และ docs/RELEASE-APPS.md)
//
//   npm run versions:check              ตรวจ versions.json (รวมอยู่ใน npm run check)
//   npm run version:get -- customer     พิมพ์เลขของแอป
//   npm run version:bump -- shop minor  ขยับเลข (major | minor | patch) แล้วบันทึก
import { readFileSync, writeFileSync, existsSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { RELEASE_APPS, MOBILE_APPS, SEMVER_RE, bumpVersion } from "../shared/release.ts";

const root = fileURLToPath(new URL("..", import.meta.url));
const file = `${root}versions.json`;
const data = JSON.parse(readFileSync(file, "utf8"));
const [cmd, app, part] = process.argv.slice(2);

function fail(msg) {
  console.error(`✗ ${msg}`);
  process.exit(1);
}

function check() {
  const errs = [];
  const workers = new Set(
    readdirSync(root)
      .filter((f) => /^wrangler(\..+)?\.jsonc$/.test(f))
      .map((f) => /"name":\s*"([^"]+)"/.exec(readFileSync(`${root}${f}`, "utf8"))?.[1])
  );
  for (const a of Object.keys(data)) if (!RELEASE_APPS.includes(a)) errs.push(`ไม่รู้จักแอป "${a}"`);
  for (const a of RELEASE_APPS) {
    const v = data[a];
    if (!v) {
      errs.push(`${a}: ไม่มีใน versions.json`);
      continue;
    }
    if (!SEMVER_RE.test(v.version ?? "")) errs.push(`${a}: version ต้องเป็นแบบ 1.2.3 (ได้ "${v.version}")`);
    if (v.web && !workers.has(v.web.worker)) errs.push(`${a}: ไม่เจอ worker "${v.web.worker}" ในไฟล์ wrangler*.jsonc`);
    if (!MOBILE_APPS.includes(a)) continue;
    if (!v.ios || !existsSync(`${root}${v.ios.project}/project.pbxproj`)) errs.push(`${a}: ไม่เจอโปรเจกต์ iOS "${v.ios?.project}"`);
    const gradle = `${root}${v.android?.dir}/app/build.gradle.kts`;
    if (!v.android || !existsSync(gradle)) errs.push(`${a}: ไม่เจอโปรเจกต์ Android "${v.android?.dir}"`);
    else {
      const g = readFileSync(gradle, "utf8");
      if (!g.includes("versions.json")) errs.push(`${a}: ${v.android.dir}/app/build.gradle.kts ไม่ได้อ่านเลขจาก versions.json`);
      if (!g.includes(`applicationId = "${v.android.applicationId}"`)) errs.push(`${a}: applicationId ใน Gradle ไม่ตรงกับ versions.json`);
    }
    if (v.ios && existsSync(`${root}${v.ios.project}/project.pbxproj`)) {
      const pbx = readFileSync(`${root}${v.ios.project}/project.pbxproj`, "utf8");
      if (!pbx.includes(`PRODUCT_BUNDLE_IDENTIFIER = ${v.ios.bundleId};`)) errs.push(`${a}: bundle id ใน Xcode ไม่ตรงกับ versions.json`);
    }
  }
  if (errs.length) fail(`versions.json:\n  ${errs.join("\n  ")}`);
  console.log(`versions ok (${RELEASE_APPS.map((a) => `${a} ${data[a].version}`).join(" · ")})`);
}

if (cmd === "check") check();
else if (cmd === "get") {
  if (!data[app]) fail(`ไม่รู้จักแอป "${app}" (มี ${RELEASE_APPS.join(", ")})`);
  console.log(data[app].version);
} else if (cmd === "bump") {
  if (!data[app]) fail(`ไม่รู้จักแอป "${app}" (มี ${RELEASE_APPS.join(", ")})`);
  if (!["major", "minor", "patch"].includes(part)) fail("ระบุ major, minor หรือ patch");
  const before = data[app].version;
  data[app].version = bumpVersion(before, part);
  writeFileSync(file, JSON.stringify(data, null, 2) + "\n");
  console.log(`${app}: ${before} → ${data[app].version} · commit แล้วเปิด PR · ปล่อยขึ้นสโตร์ด้วย tag ${app}-v${data[app].version} หลัง merge`);
} else fail("ใช้: check | get <app> | bump <app> <major|minor|patch>");
