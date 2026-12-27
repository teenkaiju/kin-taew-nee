import { webVersionLabel, type ReleaseApp } from "@shared/release.ts";

// ค่าจาก vite.config.ts (define) · รันนอก Vite เช่นใน unit test = ไม่มีค่า
declare const __KTN_WEB_VERSIONS__: Record<ReleaseApp, string> | undefined;
declare const __KTN_WEB_COMMIT__: string | undefined;

/** เลขกับ commit แยกช่อง (เทียบกับ /version.json) */
export const webBuild = (app: ReleaseApp) => ({
  version: (typeof __KTN_WEB_VERSIONS__ === "undefined" ? undefined : __KTN_WEB_VERSIONS__)?.[app] ?? "dev",
  commit: typeof __KTN_WEB_COMMIT__ === "undefined" ? "" : __KTN_WEB_COMMIT__,
});

/** เลขเวอร์ชันเว็บของแอปนี้ เช่น "1.2.3 (a1b2c3d)" · เลขเดียวกับแอปมือถือของแอปนั้น ส่วน commit บอกว่าเป็นรอบ deploy ไหน */
export function webVersion(app: ReleaseApp): string {
  const versions = typeof __KTN_WEB_VERSIONS__ === "undefined" ? undefined : __KTN_WEB_VERSIONS__;
  const commit = typeof __KTN_WEB_COMMIT__ === "undefined" ? "" : __KTN_WEB_COMMIT__;
  return webVersionLabel(versions?.[app] ?? "dev", commit);
}
