import type { ReactNode } from "react";

/** ไอคอนเส้นจากแคนวาสแอปร้าน (สีตามตัวอักษรรอบ ๆ) */
function Ic({ size = 18, sw = 2, children, className }: { size?: number; sw?: number; children: ReactNode; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={sw} aria-hidden="true" className={className}>
      {children}
    </svg>
  );
}
type P = { size?: number; className?: string };

export const InfoIcon = (p: P) => (
  <Ic {...p}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 11v6M12 7.5h.01" />
  </Ic>
);
export const ChevronIcon = ({ size = 16, className = "chev" }: P) => (
  <Ic size={size} className={className}>
    <path d="M9 5l7 7-7 7" />
  </Ic>
);
export const CheckIcon = ({ size = 14, className }: P) => (
  <Ic size={size} sw={3} className={className}>
    <path d="M5 12l5 5L20 7" />
  </Ic>
);
export const DocIcon = (p: P) => (
  <Ic {...p}>
    <path d="M5 4h14v16H5z" />
    <path d="M9 8h6M9 12h6M9 16h4" />
  </Ic>
);
export const ClockIcon = (p: P) => (
  <Ic {...p}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7v5l3 2" />
  </Ic>
);
export const PhotoIcon = (p: P) => (
  <Ic {...p}>
    <rect x="3" y="5" width="18" height="14" rx="2" />
    <circle cx="9" cy="10" r="2" />
    <path d="M21 16l-5-5-8 8" />
  </Ic>
);
export const ChatIcon = (p: P) => (
  <Ic {...p}>
    <path d="M4 5h16v11H9l-5 4z" />
  </Ic>
);
export const PenIcon = ({ size = 14, className = "note-ic" }: P) => (
  <Ic size={size} className={className}>
    <path d="M4 20h4L19 9l-4-4L4 16z" />
  </Ic>
);
export const BackIcon = ({ size = 22, className }: P) => (
  <Ic size={size} className={className}>
    <path d="M15 5l-7 7 7 7" />
  </Ic>
);
export const StoreIcon = (p: P) => (
  <Ic {...p}>
    <path d="M4 10l1.5-5h13L20 10" />
    <path d="M4 10v9h16v-9" />
    <path d="M4 10c0 1.7 1.3 3 3 3s3-1.3 3-3c0 1.7 1.3 3 3 3s3-1.3 3-3c0 1.7 1.3 3 3 3" />
  </Ic>
);
export const KeyIcon = (p: P) => (
  <Ic {...p}>
    <circle cx="8" cy="15" r="4" />
    <path d="M11 12l9-9M16 7l3 3" />
  </Ic>
);
export const StoreOffIcon = (p: P) => (
  <Ic {...p}>
    <path d="M4 10l1.5-5h13L20 10v9H4z" />
    <path d="M9 14h6" />
  </Ic>
);
export const OkCircleIcon = (p: P) => (
  <Ic {...p}>
    <circle cx="12" cy="12" r="9" />
    <path d="M8 12l3 3 5-6" />
  </Ic>
);
export const XCircleIcon = (p: P) => (
  <Ic {...p}>
    <circle cx="12" cy="12" r="9" />
    <path d="M15 9l-6 6M9 9l6 6" />
  </Ic>
);
export const XIcon = ({ size = 14, className }: P) => (
  <Ic size={size} sw={2.5} className={className}>
    <path d="M6 6l12 12M18 6L6 18" />
  </Ic>
);
