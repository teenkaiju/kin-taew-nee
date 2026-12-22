// สร้างไฟล์หน้าตาแผนที่ (MapLibre Style v8) ใช้ไฟล์เดียวกันทั้งเว็บ iOS Android · ข้อมูล OpenMapTiles จาก OpenFreeMap
// แก้สีที่ P แล้วรัน: node scripts/map-style.mjs (เขียนทับทุกที่ที่มีไฟล์อยู่)
import fs from "node:fs";
const P = {
  ground: "#FAF7F2",
  campus: "#F7EEDC",
  hospital: "#F8E6E1",
  green: "#E3EBD8",
  water: "#CFE1E8",
  building: "#F0E9DF",
  buildingLine: "#E3D9CB",
  road: "#FFFFFF",
  roadEdge: "#E6DDD0",
  main: "#FCEADB",
  mainEdge: "#EFD3BD",
  path: "#D9CDBD",
  rail: "#CFC5B8",
  text: "#44403C",
  soft: "#78716C",
  waterText: "#5B7F8E",
  spotShop: "#8A5A2B",
  spotService: "#6B6A8A",
  spotBus: "#4F7A6B",
};
const THAI = [{ url: "asset://NotoSansThai.ttf", "unicode-range": ["U+0E00-0E7F"] }];
function makeStyle() {
  const S = "openmaptiles";
  const z = (s, b = 1.4) => ["interpolate", ["exponential", b], ["zoom"], ...s.flatMap(([a, v]) => [a, v])];
  const is = (...c) => ["match", ["get", "class"], c, true, false],
    br = ["get", "brunnel"];
  const L = (id, type, layer, paint, filter, min, max, layout) => ({
    id,
    type,
    source: S,
    "source-layer": layer,
    ...(min != null && { minzoom: min }),
    ...(max != null && { maxzoom: max }),
    ...(filter && { filter }),
    ...(layout && { layout }),
    paint,
  });
  const fill = (id, layer, c, f, o) => L(id, "fill", layer, { "fill-color": c, ...(o && { "fill-opacity": o }) }, f);
  const line = (id, layer, c, w, f, min, cap = "round", x) =>
    L(id, "line", layer, { "line-color": c, "line-width": z(w), ...x }, f, min, null, { "line-cap": cap, "line-join": "round" });
  const noTun = ["!=", br, "tunnel"],
    flat = ["match", br, ["bridge", "tunnel"], false, true],
    T = "transportation";
  const kinds = [
    [
      "service",
      ["service", "track"],
      14.5,
      [
        [14.5, 0.8],
        [16, 2.4],
        [18, 8],
        [20, 20],
      ],
    ],
    [
      "minor",
      ["minor", "busway", "raceway"],
      12.5,
      [
        [12.5, 0.6],
        [14, 2.2],
        [16, 6],
        [18, 15],
        [20, 34],
      ],
    ],
    [
      "tertiary",
      ["tertiary"],
      11,
      [
        [11, 0.8],
        [14, 3.4],
        [16, 8],
        [18, 19],
        [20, 40],
      ],
    ],
    [
      "secondary",
      ["secondary"],
      9,
      [
        [9, 0.6],
        [14, 4.4],
        [16, 10],
        [18, 23],
        [20, 46],
      ],
      1,
    ],
    [
      "primary",
      ["primary", "trunk"],
      7,
      [
        [7, 0.6],
        [14, 5.2],
        [16, 12],
        [18, 26],
        [20, 50],
      ],
      1,
    ],
    [
      "motorway",
      ["motorway"],
      5,
      [
        [5, 0.6],
        [14, 5.6],
        [16, 12],
        [18, 26],
        [20, 50],
      ],
      1,
    ],
  ];
  const roads = (p, f) => [
    ...kinds.map(([n, c, m, w, g]) =>
      line(
        p + n + "-edge",
        T,
        g ? P.mainEdge : P.roadEdge,
        w.map(([a, b]) => [a, b + (a < 15 ? 1.2 : 2)]),
        ["all", is(...c), f],
        g ? m : Math.max(m, 12),
        p == "bridge-" ? "butt" : "round"
      )
    ),
    ...kinds.map(([n, c, m, w, g]) => line(p + n, T, g ? P.main : P.road, w, ["all", is(...c), f], m)),
  ];
  const rail = ["all", is("rail", "transit"), noTun];
  const name = (id, layer, c, size, f, min, max, x = {}) =>
    L(id, "symbol", layer, { "text-color": c, "text-halo-color": P.ground, "text-halo-width": 1.6 }, f, min, max, {
      "text-field": ["coalesce", ["get", "name:th"], ["get", "name"]],
      "text-font": ["Noto Sans Regular"],
      "text-size": z(size),
      "text-max-width": 8,
      "text-line-height": 1.35,
      "text-padding": 6,
      ...x,
    });
  const along = (n) => ({ "symbol-placement": "line", "text-rotation-alignment": "map", "symbol-spacing": n, "text-max-angle": 30 });
  const place = is("college", "school", "hospital", "place_of_worship", "town_hall", "library", "stadium", "railway"),
    mark = { "symbol-sort-key": ["get", "rank"], "text-padding": 10 };
  // จุดสังเกต: จุดเล็ก + ชื่อ (ร้านอาหารไม่ใส่ เพราะร้านในแอปเรามีหมุดเอง) · ตัวหลังสำคัญกว่า
  const spots = [
    ["bus", ["bus_stop", "bus_station"], P.spotBus, 16],
    ["service", ["bank", "fuel", "pharmacy", "clinic"], P.spotService, 16],
    ["shop", ["convenience", "supermarket", "marketplace", "mall", "department_store"], P.spotShop, 15.5],
  ].flatMap(([n, c, col, min]) => {
    const k = ["match", ["get", "subclass"], c, true, false],
      f = n == "bus" ? k : ["all", k, ["has", "name"]];
    return [
      L(
        "spot-" + n,
        "circle",
        "poi",
        {
          "circle-color": col,
          "circle-radius": z([
            [15, 2.2],
            [18, 4.5],
          ]),
          "circle-stroke-color": "#FFFFFF",
          "circle-stroke-width": 1.2,
        },
        f,
        min
      ),
      name(
        "name-spot-" + n,
        "poi",
        col,
        [
          [15, 10.5],
          [18, 13],
        ],
        f,
        min,
        null,
        {
          ...(n == "bus" && { "text-field": "ป้ายรถเมล์" }),
          "text-anchor": "top",
          "text-offset": [0, 0.55],
          "text-padding": 4,
          "symbol-sort-key": ["get", "rank"],
        }
      ),
    ];
  });
  return {
    version: 8,
    name: "กินแถวนี้",
    center: [100.5145, 13.8196],
    zoom: 15,
    sources: { [S]: { type: "vector", url: "https://tiles.openfreemap.org/planet" } },
    glyphs: "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf",
    // อักษรไทยวาดจากไฟล์ฟอนต์ของแอปเอง สระและวรรณยุกต์จึงซ้อนถูกที่ (ฟอนต์จากเซิร์ฟเวอร์แผนที่วางทีละตัว ไม่ซ้อนให้)
    // แอปใช้ไฟล์ในแอป · เว็บสลับเป็นไฟล์ฟอนต์ของเว็บใน MapPicker.tsx
    "font-faces": { "Noto Sans Regular": THAI, "Noto Sans Bold": THAI },
    layers: [
      { id: "ground", type: "background", paint: { "background-color": P.ground } },
      fill("green-land", "landcover", P.green, is("wood", "grass"), 0.7),
      fill("campus", "landuse", P.campus, is("university", "college", "school", "kindergarten")),
      fill("hospital", "landuse", P.hospital, is("hospital")),
      fill("park", "park", P.green, ["==", ["geometry-type"], "Polygon"]),
      fill("green-play", "landuse", P.green, is("pitch", "playground", "stadium", "cemetery")),
      fill("water", "water", P.water, noTun),
      line(
        "waterway",
        "waterway",
        P.water,
        [
          [10, 0.6],
          [14, 1.6],
          [18, 7],
        ],
        noTun
      ),
      {
        ...L(
          "building",
          "fill",
          "building",
          { "fill-color": P.building, "fill-outline-color": P.buildingLine, "fill-opacity": ["interpolate", ["linear"], ["zoom"], 14, 0, 15, 1] },
          null,
          14
        ),
      },
      line(
        "path",
        T,
        P.path,
        [
          [15, 0.8],
          [18, 2.4],
        ],
        ["all", is("path"), noTun],
        15,
        "butt",
        { "line-dasharray": [2, 1.6] }
      ),
      ...roads("road-", flat),
      line(
        "rail",
        T,
        P.rail,
        [
          [10, 0.6],
          [15, 1.8],
          [18, 4],
        ],
        rail,
        10,
        "butt"
      ),
      line(
        "rail-ties",
        T,
        P.ground,
        [
          [14, 0.6],
          [18, 2.2],
        ],
        rail,
        14,
        "butt",
        { "line-dasharray": [4, 4] }
      ),
      ...roads("bridge-", ["==", br, "bridge"]),
      ...spots,
      name(
        "name-water",
        "water_name",
        P.waterText,
        [
          [12, 12],
          [17, 14],
        ],
        null,
        11
      ),
      name(
        "name-road",
        "transportation_name",
        P.soft,
        [
          [14, 11],
          [18, 14],
        ],
        is("minor", "service", "tertiary"),
        15,
        null,
        along(260)
      ),
      name(
        "name-road-main",
        "transportation_name",
        P.text,
        [
          [12, 11],
          [18, 15],
        ],
        is("secondary", "primary", "trunk", "motorway"),
        12,
        null,
        along(320)
      ),
      name(
        "name-landmark",
        "poi",
        P.text,
        [
          [14, 11],
          [18, 14],
        ],
        ["all", place, ["has", "name"], ["<=", ["get", "rank"], 14]],
        14,
        16,
        mark
      ),
      name(
        "name-landmark-near",
        "poi",
        P.text,
        [
          [14, 11],
          [18, 14],
        ],
        ["all", place, ["has", "name"]],
        16,
        null,
        mark
      ),
      name(
        "name-area",
        "place",
        P.soft,
        [
          [11, 11],
          [16, 14],
        ],
        is("suburb", "quarter", "neighbourhood", "village", "hamlet"),
        11,
        16
      ),
      name(
        "name-town",
        "place",
        P.text,
        [
          [8, 12],
          [14, 17],
        ],
        is("city", "town", "state"),
        5,
        14,
        { "text-font": ["Noto Sans Bold"] }
      ),
    ],
  };
}
const TARGETS = ["public/map-style.json", "ios/customer/KinTaewNee/map-style.json", "android/customer/app/src/main/assets/map-style.json"];
const json = JSON.stringify(makeStyle());
for (const t of TARGETS) if (t.startsWith("public/") || fs.existsSync(t)) fs.writeFileSync(t, json);
