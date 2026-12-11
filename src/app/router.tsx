import { useEffect, useState, type AnchorHTMLAttributes, type MouseEvent } from "react";

const listeners = new Set<() => void>();
let lastNav: "push" | "back" | "replace" = "replace";

/** การเปลี่ยนหน้าครั้งล่าสุดเป็นแบบไหน (ใช้เลือกอนิเมชันเปลี่ยนหน้า) */
export const navKind = () => lastNav;

export function navigate(to: string, replace = false) {
  lastNav = replace ? "replace" : "push";
  if (replace) history.replaceState(null, "", to);
  else history.pushState(null, "", to);
  window.scrollTo(0, 0);
  listeners.forEach((l) => l());
}

window.addEventListener("popstate", () => {
  lastNav = "back";
  listeners.forEach((l) => l());
});

export function usePath(): string {
  const [path, setPath] = useState(location.pathname);
  useEffect(() => {
    const l = () => setPath(location.pathname);
    listeners.add(l);
    return () => void listeners.delete(l);
  }, []);
  return path;
}

/** จับคู่ path แบบ "/o/:id" คืนพารามิเตอร์ หรือ null */
export function match(pattern: string, path: string): Record<string, string> | null {
  const p = pattern.split("/").filter(Boolean);
  const s = path.split("/").filter(Boolean);
  if (p.length !== s.length) return null;
  const out: Record<string, string> = {};
  for (let i = 0; i < p.length; i++) {
    if (p[i].startsWith(":")) out[p[i].slice(1)] = decodeURIComponent(s[i]);
    else if (p[i] !== s[i]) return null;
  }
  return out;
}

export function Link({ href, onClick, ...rest }: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) {
  return (
    <a
      href={href}
      onClick={(e: MouseEvent<HTMLAnchorElement>) => {
        onClick?.(e);
        if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || href.startsWith("http") || href.startsWith("/api/")) return;
        e.preventDefault();
        navigate(href);
      }}
      {...rest}
    />
  );
}
