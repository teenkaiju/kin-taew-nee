/** ชื่อเว็บสำหรับ Google (โชว์แทนที่อยู่เว็บในผลค้นหา) · อ่านจากหน้าแรก "/" เท่านั้น จึงใส่ตอน build ใน vite.config.ts */
import { SITE_ORIGINS } from "./sites.ts";

/** กัน "</script>" ในข้อความหลุดออกจากแท็ก */
export const jsonLd = (data: object) => `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, "\\u003c")}</script>`;

const url = `${SITE_ORIGINS.customer}/`;
export const siteNameLd = () =>
  jsonLd({
    "@context": "https://schema.org",
    "@graph": [
      { "@type": "WebSite", "@id": url + "#website", name: "กินแถวนี้", alternateName: ["Kin Taew Nee", "kintaewnee"], url, inLanguage: "th" },
      { "@type": "Organization", name: "กินแถวนี้", alternateName: "Kin Taew Nee", url, logo: `${url}icons/icon-512.png` },
    ],
  });
