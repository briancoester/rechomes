// Builds public/geo/<STATE>.json: counties (with map outlines) and cities for the location picker.
// One-off: npm i us-atlas topojson-client d3-geo all-the-cities, then node build-geo.mjs <outDir>
import { createRequire } from "module"; import fs from "fs";
const require = createRequire(import.meta.url);
const topo = require("topojson-client"), { geoMercator, geoPath, geoContains, geoCentroid, geoDistance } = require("d3-geo");
const atlas = require("us-atlas/counties-10m.json"), cities = require("all-the-cities");
const FIPS = { "01":"AL","02":"AK","04":"AZ","05":"AR","06":"CA","08":"CO","09":"CT","10":"DE","11":"DC","12":"FL","13":"GA","15":"HI","16":"ID","17":"IL","18":"IN","19":"IA","20":"KS","21":"KY","22":"LA","23":"ME","24":"MD","25":"MA","26":"MI","27":"MN","28":"MS","29":"MO","30":"MT","31":"NE","32":"NV","33":"NH","34":"NJ","35":"NM","36":"NY","37":"NC","38":"ND","39":"OH","40":"OK","41":"OR","42":"PA","44":"RI","45":"SC","46":"SD","47":"TN","48":"TX","49":"UT","50":"VT","51":"VA","53":"WA","54":"WV","55":"WI","56":"WY","72":"PR" };
const out = process.argv[2]; fs.mkdirSync(out, { recursive: true });
const fc = topo.feature(atlas, atlas.objects.counties);
const W = 400, H = 300;
const label = (f, st) => {
  const n = f.properties.name, code = +f.id.slice(2);
  if (st === "DC") return "District of Columbia";
  if (["VA","MD","MO","NV"].includes(st) && code >= 500) return `${n} city`;
  if (st === "LA") return `${n} Parish`;
  if (st === "AK" || st === "PR") return n;
  return `${n} County`;
};
let total = 0;
for (const [fp, st] of Object.entries(FIPS)) {
  const feats = fc.features.filter((f) => f.id.startsWith(fp));
  if (!feats.length) continue;
  const proj = geoMercator().fitExtent([[6, 6], [W - 6, H - 6]], { type: "FeatureCollection", features: feats });
  const path = geoPath(proj).digits(1);
  const counties = [];  // filled below, in name order
  const seen = new Set();
  const cents = feats.map((f) => geoCentroid(f));
  const countyOf = (lonlat) => {
    let i = feats.findIndex((f) => geoContains(f, lonlat));
    if (i < 0) { let best = 1e9; cents.forEach((c, k) => { const d = geoDistance(c, lonlat); if (d < best) { best = d; i = k; } }); }
    return i;
  };
  // Counties are sorted by name below; remember each county's place in that order so cities can point at it.
  const order = feats.map((f, i) => ({ f, i, n: label(f, st) })).sort((a, b) => a.n.localeCompare(b.n));
  const rank = new Map(order.map((o, r) => [o.i, r]));
  const cs = cities.filter((c) => c.country === "US" && c.adminCode === st && c.population >= (["MD","VA","DC"].includes(st) ? 500 : 1500))
    .sort((a, b) => a.name.localeCompare(b.name))
    .filter((c) => !seen.has(c.name) && seen.add(c.name))
    .map((c) => ({ n: c.name, c: rank.get(countyOf(c.loc.coordinates)) }));
  for (const o of order) counties.push({ n: o.n, d: path(o.f) || "" });
  fs.writeFileSync(`${out}/${st}.json`, JSON.stringify({ w: W, h: H, counties, cities: cs }));
  total += counties.length;
}
console.log("counties", total);

// The whole-country map of states (already projected, with Alaska and Hawaii tucked in).
const sTopo = require("us-atlas/states-albers-10m.json");
const sFeats = topo.feature(sTopo, sTopo.objects.states).features;
const sp = geoPath().digits(1);
const states = sFeats.map((f) => { const b = sp.bounds(f); const c = sp.centroid(f); return { id: FIPS[f.id], n: f.properties.name, d: sp(f), cx: +c[0].toFixed(1), cy: +c[1].toFixed(1), area: +sp.area(f).toFixed(0) }; });
fs.writeFileSync(`${out}/US.json`, JSON.stringify({ viewBox: "-60 10 1020 600", states }));
console.log("states", states.length);
