import { locale } from "@/lib/i18n.ts";
/** 10 ม.ค. */
export const dayMonth = (sec: number) => new Date(sec * 1000).toLocaleDateString(locale(), { day: "numeric", month: "short" });
