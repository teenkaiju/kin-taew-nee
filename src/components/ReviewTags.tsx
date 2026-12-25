import { REVIEW_TAGS, REVIEW_TAG_LABEL, type ReviewTag } from "@shared/review-tags.ts";
import { t } from "@/lib/i18n.ts";

/** ป้ายที่ลูกค้าเลือกไว้ในรีวิว · ไม่มีป้าย = ไม่แสดงอะไร */
export function ReviewTags({ tags }: { tags?: ReviewTag[] | null }) {
  if (!tags?.length) return null;
  return (
    <span className="row wrap" style={{ gap: 6 }}>
      {tags.map((k) => (
        <span key={k} className="tag">
          {t(REVIEW_TAG_LABEL[k])}
        </span>
      ))}
    </span>
  );
}

/** แตะเลือกป้ายตอนรีวิว เลือกได้หลายอัน ไม่บังคับ · phone = ชิปของหน้ามือถือแบบใหม่ */
export function ReviewTagPicker({ value, onChange, phone = false }: { value: ReviewTag[]; onChange: (tags: ReviewTag[]) => void; phone?: boolean }) {
  return (
    <div className={phone ? "ph-chips center" : "chips"} role="group" aria-label={t("คำชม")}>
      {REVIEW_TAGS.map((k) => {
        const on = value.includes(k);
        return (
          <button
            key={k}
            type="button"
            className={phone ? undefined : `chip${on ? " on" : ""}`}
            aria-pressed={on}
            onClick={() => onChange(on ? value.filter((x) => x !== k) : [...value, k])}
          >
            {t(REVIEW_TAG_LABEL[k])}
          </button>
        );
      })}
    </div>
  );
}
