/** หน้าตาของหน้าต่างตอนเปิดแอป (ใช้ทั้งหน้าจริงและตัวอย่างในแอดมิน) · คู่กับ iOS HomePopup.swift */
import type { Popup } from "@shared/home-extras.ts";
import { Pinto } from "@/features/customer/phone/kit.tsx";
import { t } from "@/lib/i18n.ts";

export function PopupCard({ p, onGo, onNever, onClose }: { p: Popup; onGo: () => void; onNever: () => void; onClose: () => void }) {
  const poster = p.layout === "poster" && !!p.image_url;
  const tag = p.kind === "ad" ? t("โฆษณา") : p.kind === "ours" ? t("กินแถวนี้") : null;
  const buttons = (
    <>
      <button type="button" className="main" onClick={onGo}>
        {p.cta || t("รับทราบ")}
      </button>
      {p.kind !== "news" && (
        <button type="button" className="never" onClick={onNever}>
          {t("ไม่ต้องแสดงอันนี้อีก")}
        </button>
      )}
    </>
  );
  return (
    <div className={`pop-card${poster ? " poster" : ""}`}>
      {p.image_url ? (
        <div className="pic">
          <img src={p.image_url} alt={poster ? p.title : ""} draggable={false} />
          {tag && !poster && <span className="tag">{tag}</span>}
          {poster && p.kind === "ad" && <span className="tag">{tag}</span>}
        </div>
      ) : (
        <div className="art">
          <Pinto height={84} />
        </div>
      )}
      {poster ? (
        <div className="over">{buttons}</div>
      ) : (
        <div className="words">
          <h2>{p.title}</h2>
          {p.body && <p>{p.body}</p>}
          {buttons}
        </div>
      )}
      <button type="button" className="x" aria-label={t("ปิด")} onClick={onClose}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
          <path d="M6 6l12 12M18 6L6 18" />
        </svg>
      </button>
    </div>
  );
}
