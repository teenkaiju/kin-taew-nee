import { Component, type ReactNode } from "react";
import { t } from "@/lib/i18n.ts";

/** รหัสอ้างอิงฝั่งเครื่องลูกค้า (ให้บอกร้าน/ทีมงาน) */
function clientRef(): string {
  const a = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  return "C-" + Array.from(crypto.getRandomValues(new Uint8Array(4)), (x) => a[x % a.length]).join("");
}

/** หน้าพังจากบั๊กในโค้ด → แสดงหน้าที่อ่านเข้าใจ แทนจอขาว */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean; ref: string }> {
  state = { failed: false, ref: "" };
  static getDerivedStateFromError() {
    return { failed: true, ref: clientRef() };
  }
  componentDidCatch(error: unknown) {
    console.error(`[${this.state.ref}]`, error);
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="phone" role="alert" style={{ padding: 24, justifyContent: "center", gap: 12, textAlign: "center" }}>
        <span className="error-mark" aria-hidden="true">
          !
        </span>
        <h1>{t("โหลดหน้านี้ไม่ได้")}</h1>
        <p className="muted" style={{ margin: 0 }}>
          {t("ระบบมีปัญหาชั่วคราว ลองใหม่อีกครั้ง")}
          <br />
          {t("ของในตะกร้าและออเดอร์ของคุณยังอยู่ครบ")}
        </p>
        <p className="small muted" style={{ margin: 0 }}>
          {t("รหัสอ้างอิง {0} · บอกรหัสนี้กับร้านหรือทีมงานได้", { 0: this.state.ref })}
        </p>
        <button className="btn primary" onClick={() => location.reload()}>
          {t("ลองอีกครั้ง")}
        </button>
        <a href="/" className="btn">
          {t("กลับหน้าแรก")}
        </a>
      </div>
    );
  }
}
