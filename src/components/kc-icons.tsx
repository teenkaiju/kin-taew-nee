/** ไอคอนของห้องแชท */
const svg = (d: string, size = 22, fill = false) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill={fill ? "currentColor" : "none"}
    stroke={fill ? "none" : "currentColor"}
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d={d} />
  </svg>
);
export const KC_ICON = {
  back: "M15 5l-7 7 7 7",
  down: "M12 5v14M6 13l6 6 6-6",
  more: "M5 12h.01M12 12h.01M19 12h.01",
  send: "M4 12l16-8-6 16-3-7z",
  plus: "M12 5v14M5 12h14",
  photo: "M3 5h18v14H3zM8.5 10.5a1.5 1.5 0 1 0 0-.01M21 16l-5-5-8 8",
  camera: "M4 8h3l2-3h6l2 3h3v11H4zM12 17a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7",
  receipt: "M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6",
  note: "M5 4h14v16H5zM9 9h6M9 12h6M9 15h4",
  store: "M4 10v10h16V10M3 10l2-6h14l2 6M3 10h18M10 20v-5h4v5",
  pin: "M12 21s-7-7.6-7-12a7 7 0 0 1 14 0c0 4.4-7 12-7 12zM12 11.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5",
  chat: "M4 5h16v11H9l-5 4z",
  addMenu: "M4 6h10M4 12h10M4 18h7M18 14v6M15 17h6",
  check: "M5 12l5 5 9-10",
  flag: "M5 21V4h11l-1.5 4L16 12H5",
  trash: "M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13",
  block: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM5.6 5.6l12.8 12.8",
  close: "M6 6l12 12M18 6L6 18",
  clock: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2",
  swap: "M4 8h14l-3-3M20 16H6l3 3",
  bell: "M6 9a6 6 0 1 1 12 0c0 6 3 8 3 8H3s3-2 3-8M10 21a2 2 0 0 0 4 0",
  bellOff: "M6 9a6 6 0 0 1 .5-2.4M9.5 3.6A6 6 0 0 1 18 9c0 6 3 8 3 8H8M3 17h2M10 21a2 2 0 0 0 4 0M3 3l18 18",
  next: "M9 5l7 7-7 7",
  reply: "M9 14L4 9l5-5M4 9h10a6 6 0 0 1 6 6v3",
  undo: "M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3",
  erase: "M9 5h12v14H9l-6-7zM12.5 9.5l5 5M17.5 9.5l-5 5",
  smile: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM8.5 14.5s1.2 2 3.5 2 3.5-2 3.5-2M9 9.5v.01M15 9.5v.01",
  copy: "M9 9h11v11H9zM15 9V4H4v11h5",
  qr: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 18h2v2h-2zM14 20h1M20 14v1",
  again: "M20 11a8 8 0 1 0-2 6M20 5v6h-6",
};
export const kcIcon = (name: keyof typeof KC_ICON, size = 22) => svg(KC_ICON[name], size);
export type KcIcon = keyof typeof KC_ICON;
