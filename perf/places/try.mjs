const { searchPlaces, cleanQuery } = await import(process.env.APP + "/worker/services/places.ts");
for (const q of ["มจพ", "พระจอมเกล้าพระนครเหนือ", "หอพัก", "วงศ์สว่าง", "ซอยวงศ์สว่าง 11", "เซ็นทรัล", "7-Eleven", "เกตเวย์ บางซื่อ", "ตึก 81", "KMUTNB", "วัดมัชฌันติการาม", "โรงอาหาร", "หอพัก มจพ", "อาคาร 81", "Gateway"]) {
  const t = Date.now();
  try { const r = await searchPlaces(cleanQuery(q)); console.log("Q|", q, "|", r.length, "|", Date.now() - t, "ms |", r.map((p) => `${p.name} (${p.detail}) ${p.lat.toFixed(3)},${p.lng.toFixed(3)}`).join(" ; ")); } catch (e) { console.log("Q|", q, "| ERR", e.message); }
  await new Promise((r) => setTimeout(r, 1500));
}
