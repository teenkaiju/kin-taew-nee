/**
 * ตัวเตือนโค้ด (npm run lint) · เริ่มจากกฎที่จับบั๊กจริง: ลืม await, ตัวแปรไม่ได้ใช้, กฎของ hook
 * "warn" = มีของเดิมเยอะ ยังไม่บล็อก · จำนวนคำเตือนห้ามเพิ่ม (--max-warnings ใน package.json) แก้ได้เท่าไรลดเลขลงตาม
 */
import tseslint from "typescript-eslint";
import hooks from "eslint-plugin-react-hooks";

export default tseslint.config(
  {
    files: ["src/**/*.{ts,tsx}", "worker/**/*.ts", "shared/**/*.ts"],
    languageOptions: { parser: tseslint.parser, parserOptions: { project: "./tsconfig.json", tsconfigRootDir: new URL("../..", import.meta.url).pathname } },
    linterOptions: { reportUnusedDisableDirectives: "off" },
    plugins: { "@typescript-eslint": tseslint.plugin, "react-hooks": hooks },
    rules: {
      "@typescript-eslint/no-floating-promises": "error",
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_", caughtErrors: "none", ignoreRestSiblings: true }],
      "react-hooks/rules-of-hooks": "error",
      "react-hooks/exhaustive-deps": "warn",
    },
  },
  {
    // หน้าเว็บมีของเดิมเยอะ (ส่วนใหญ่เป็นการโหลดซ้ำที่จัดการข้อผิดพลาดในตัวเอง) · หลังบ้านห้ามลืม await เด็ดขาด
    files: ["src/**/*.{ts,tsx}"],
    rules: { "@typescript-eslint/no-floating-promises": "warn" },
  }
);
