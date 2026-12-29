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

/** ไอคอนเส้นของแอปร้านดีไซน์ใหม่ (แคนวาส ShopV2) เลือกด้วยชื่อ */
const GLYPHS: Record<string, string> = {
  orders: "M5 4h14v16H5zM9 8h6M9 12h6M9 16h4",
  chat: "M4 5h16v11H9l-5 4z",
  people: "M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21v-1a6 6 0 0 1 12 0v1M16 3.5a4 4 0 0 1 0 7.5M22 21v-1a6 6 0 0 0-4-5.6",
  bowl: "M3 11h18a9 9 0 0 1-18 0zM8 7c0-1.5 1-2 1-3M12 7c0-1.5 1-2 1-3M16 7c0-1.5 1-2 1-3",
  chart: "M4 20V10M10 20V4M16 20v-7M22 20H2",
  sliders: "M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1M15 4v4M9 10v4M17 16v4",
  help: "M12 21a9 9 0 1 0-9-9c0 1.6.4 3.1 1.1 4.4L3 21l4.6-1.1A9 9 0 0 0 12 21zM9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .8-1 1.5v.2M12 16.5h.01",
  sound: "M4 9h4l5-4v14l-5-4H4zM17 9a4 4 0 0 1 0 6M19.5 6.5a8 8 0 0 1 0 11",
  mute: "M4 9h4l5-4v14l-5-4H4zM17 9l5 6M22 9l-5 6",
  search: "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4-4",
  warn: "M12 3l10 18H2zM12 10v5M12 18h.01",
  clock: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3 2",
  slip: "M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6",
  bike: "M3 7h11v9H3zM14 10h4l3 3v3h-7M7 18a1.6 1.6 0 1 0 0 .1M17 18a1.6 1.6 0 1 0 0 .1",
  coin: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM15 9.5c-.6-1-1.7-1.5-3-1.5-1.7 0-3 .9-3 2s1.3 1.6 3 2 3 .9 3 2-1.3 2-3 2c-1.3 0-2.4-.5-3-1.5M12 6v2M12 16v2",
  tag: "M3 12V4h8l10 10-8 8zM7.5 7.5h.01",
  check: "M5 12.5l4.5 4.5L19 7.5",
  pin: "M9 4h6l-1 6 3 3v2H7v-2l3-3zM12 15v5",
  lock: "M6 11h12v10H6zM8 11V7a4 4 0 0 1 8 0v4",
  dots: "M6 12h.01M12 12h.01M18 12h.01",
  bell: "M6 8a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8M10 20a2 2 0 0 0 4 0",
  logout: "M10 4H5v16h5M15 8l4 4-4 4M19 12H9",
  x: "M6 6l12 12M18 6L6 18",
  plus: "M12 5v14M5 12h14",
  star: "M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9L3.5 9.700l5.9-.8z",
  bank: "M3 9l9-5 9 5zM5 9v9M10 9v9M14 9v9M19 9v9M3 20h18",
  back: "M9 7L4 12l5 5M4 12h11a5 5 0 0 1 0 10",
  cal: "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4",
  qr: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 18h2v2h-2zM18 14h2M14 18v2",
  camera: "M4 8h4l2-3h4l2 3h4v11H4zM12 10a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z",
  bag: "M5 8h14l-1 12H6zM9 8V6a3 3 0 0 1 6 0v2",
  phone: "M5 4h4l2 5-2.5 1.500a11 11 0 0 0 5 5L15 13l5 2v4a1 1 0 0 1-1 1A15 15 0 0 1 4 5a1 1 0 0 1 1-1z",
  photo: "M4 5h16v14H4zM4 16l4.500-4.500 4 4 2.500-2.500L20 17.500M15.500 9.500h.1",
  net: "M3 9.500a13 13 0 0 1 18 0M6.200 13a8.500 8.500 0 0 1 11.600 0M9.300 16.300a4 4 0 0 1 5.400 0M12 19.500h.01",
  save: "M12 4v11M7.500 10.500 12 15l4.500-4.500M5 19.500h14",
  trash: "M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13",
  pen: "M4 20h4L19 9l-4-4L4 16z",
  "chev-l": "M15 6l-6 6 6 6",
  "chev-r": "M9 6l6 6-6 6",
  "chev-d": "M6 9l6 6 6-6",
  "chev-u": "M6 15l6-6 6 6",
};
export function Glyph({ name, size = 20, className }: { name: string; size?: number; className?: string }) {
  return (
    <svg
      className={className ?? "sv2-ic"}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={name === "dots" ? 3.5 : 2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={GLYPHS[name] ?? GLYPHS.dots} />
    </svg>
  );
}
