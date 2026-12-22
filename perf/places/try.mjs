const base = "https://photon.komoot.io/api/";
const run = async (q, extra) => {
  const u = `${base}?${new URLSearchParams({ q, limit: "8", bbox: "100.30,13.60,100.80,14.10", lat: "13.8196", lon: "100.5145", ...extra })}`;
  const r = await fetch(u, { headers: { Accept: "application/json" } }); const d = await r.json();
  console.log("Q|", q, JSON.stringify(extra), r.status, (d.features ?? []).map((f) => `${f.properties.name ?? f.properties.street} ${f.geometry.coordinates[1].toFixed(3)},${f.geometry.coordinates[0].toFixed(3)}`).join(" ; ") || JSON.stringify(d).slice(0, 200));
  await new Promise((r) => setTimeout(r, 1300));
};
for (const q of ["หอพัก", "7-Eleven", "เซ็นทรัล", "โรงอาหาร"]) for (const e of [{ zoom: "13" }, { zoom: "16", location_bias_scale: "0.1" }, { zoom: "14", location_bias_scale: "0.0" }]) await run(q, e);
for (const q of ["มหาวิทยาลัยเทคโนโลยีพระจอมเกล้าพระนครเหนือ", "มหาวิทยาลัยเทคโนโลยีพระจอมเกล้า", "หอพัก KMUTNB", "KMUTNB หอพัก", "อาคาร 81", "KMUTNB 81", "หอพักนักศึกษา", "เกตเวย์", "Gateway", "บิ๊กซี วงศ์สว่าง", "มจพ."]) await run(q, { zoom: "16", location_bias_scale: "0.1" });
