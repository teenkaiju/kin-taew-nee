import { Component, type ReactNode } from "react";
import { t } from "@/lib/i18n.ts";

/** หน้าพังจากบั๊กในโค้ด → แสดงหน้าที่อ่านเข้าใจ แทนจอขาว */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: unknown) {
    console.error(error);
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="phone" style={{ padding: 24, justifyContent: "center", gap: 12, textAlign: "center" }}>
        <h1>{t("ขออภัย มีบางอย่างผิดพลาด")}</h1>
        <p className="muted">{t("ตะกร้าและออเดอร์ของคุณยังอยู่ครบ ลองโหลดหน้าใหม่อีกครั้ง")}</p>
        <button className="btn primary" onClick={() => location.reload()}>
          {t("โหลดใหม่")}
        </button>
        <a href="/" className="btn">
          {t("กลับหน้าแรก")}
        </a>
      </div>
    );
  }
}
