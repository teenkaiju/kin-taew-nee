import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";

const dir = (p: string) => fileURLToPath(new URL(p, import.meta.url));

// เขียนโค้ดแบบ React แต่ตอน build ใช้ preact/compat แทน react-dom เพื่อให้ไฟล์เล็กลง (~200KB → ~20KB)
// อยากกลับไปใช้ react-dom จริง ลบ resolve.alias ออกได้เลย
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@/": dir("./src/"),
      "@shared/": dir("./shared/"),
      react: "preact/compat",
      "react-dom/client": "preact/compat/client",
      "react-dom": "preact/compat",
      "react/jsx-runtime": "preact/jsx-runtime",
    },
  },
  build: { outDir: "dist/client", emptyOutDir: true },
  server: { proxy: { "/api": "http://localhost:8787" } },
});
