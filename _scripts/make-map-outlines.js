// Makes assets/data/world-outline.json, the outlines used by assets/js/article-art.js.
// Source: Natural Earth (public domain). Only needed again if the outlines should change.
//   npm i world-atlas@2 topojson-client@3 topojson-simplify@3   (in any scratch folder)
//   also download ne_50m_lakes.geojson and ne_50m_admin_1_states_provinces_lines.geojson from
//   https://github.com/nvkelso/natural-earth-vector/tree/master/geojson into that folder
//   cd that-folder && node path/to/make-map-outlines.js path/to/assets/data/world-outline.json
const fs = require('fs'), path = require('path');
const { createRequire } = require('module');
const need = createRequire(path.join(process.cwd(), 'x.js'));
const T = need('topojson-client'), Z = need('topojson-simplify');
const Q = 100, DETAIL = Number(process.argv[3]) || 0.0015;

const NAMES = {
  'Bosnia and Herz.': 'Bosnia and Herzegovina', 'Macedonia': 'North Macedonia', 'Dem. Rep. Congo': 'DR Congo',
  'S. Sudan': 'South Sudan', 'Central African Rep.': 'Central African Republic', 'Dominican Rep.': 'Dominican Republic',
  'Eq. Guinea': 'Equatorial Guinea', 'Solomon Is.': 'Solomon Islands', 'United States of America': 'United States'
};
// Areas whose status is disputed: never labelled, dashed borders, and hatched when a claimant is highlighted.
const DISPUTED = {
  'Crimea': ['Ukraine', 'Russia'], 'W. Sahara': ['Morocco'], 'Palestine': [], 'Kosovo': ['Serbia'],
  'Somaliland': ['Somalia'], 'N. Cyprus': ['Cyprus'], 'Siachen Glacier': ['India', 'Pakistan']
};
// Ceasefire lines that are ordinary borders in the source: Kashmir and the Golan Heights.
const DASHED = [[72.5, 32.3, 81, 37.2], [35.5, 32.6, 36, 33.5]];

let w = JSON.parse(fs.readFileSync(need.resolve('world-atlas/countries-50m.json')));
w = Z.simplify(Z.presimplify(w, Z.planarTriangleArea), DETAIL);
w = Z.filter(w, Z.filterWeight(w, DETAIL * 4, Z.planarRingArea));
const raw = w.arcs;
const abs = i => (i < 0 ? ~i : i);

const countries = [];
for (const g of w.objects.countries.geometries) {
  const name = g.properties.name;
  if (name === 'Antarctica' || !g.arcs) continue;
  const polys = g.type === 'Polygon' ? [g.arcs] : g.arcs;
  const keep = [], crimea = [];
  for (const p of polys) {
    const pts = p[0].flatMap(i => T.feature(w, { type: 'LineString', arcs: [i] }).geometry.coordinates);
    const x = pts.map(q => q[0]), y = pts.map(q => q[1]);
    const isCrimea = name === 'Russia' && Math.min(...x) > 32 && Math.max(...x) < 37 && Math.min(...y) > 44 && Math.max(...y) < 47;
    (isCrimea ? crimea : keep).push(p);
  }
  const add = (n, p) => p.length && countries.push(Object.assign({ n: NAMES[n] || n, p }, DISPUTED[n] ? { d: DISPUTED[n] } : {}));
  add(name, keep);
  add('Crimea', crimea);
}
const owners = raw.map(() => new Set());
countries.forEach((c, k) => c.p.flat(2).forEach(i => owners[abs(i)].add(k)));

const line = i => T.feature(w, { type: 'LineString', arcs: [i] }).geometry.coordinates;
const enc = pts => {
  const o = []; let x = 0, y = 0;
  pts.forEach((p, i) => {
    const a = Math.round(p[0] * Q), b = Math.round(p[1] * Q);
    if (i && a === x && b === y) return;
    o.push(a - x, b - y); x = a; y = b;
  });
  return o;
};
const out = { note: 'Outlines from Natural Earth (public domain), simplified by _scripts/make-map-outlines.js', q: Q, arcs: [], kind: '', countries, lakes: [], states: [] };
raw.forEach((a, i) => {
  const pts = owners[i].size ? line(i) : [];
  out.arcs.push(enc(pts));
  const own = [...owners[i]].map(k => countries[k]);
  const mid = pts[Math.floor(pts.length / 2)] || [0, 0];
  const box = DASHED.some(b => mid[0] >= b[0] && mid[0] <= b[2] && mid[1] >= b[1] && mid[1] <= b[3]);
  out.kind += own.length < 2 ? 'c' : own.some(c => c.d) || box ? 'd' : 'b';
});

// Drop points that barely change the line (Douglas-Peucker).
const thin = (pts, tol) => {
  if (pts.length < 3) return pts;
  const [a, b] = [pts[0], pts[pts.length - 1]], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  let far = 0, at = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const p = pts[i];
    const d = len ? Math.abs((b[0] - a[0]) * (a[1] - p[1]) - (a[0] - p[0]) * (b[1] - a[1])) / len : Math.hypot(p[0] - a[0], p[1] - a[1]);
    if (d > far) { far = d; at = i; }
  }
  return far <= tol ? [a, b] : thin(pts.slice(0, at + 1), tol).slice(0, -1).concat(thin(pts.slice(at), tol));
};
const load = f => JSON.parse(fs.readFileSync(f)).features;
for (const f of load(fs.existsSync('ne_50m_lakes.json') ? 'ne_50m_lakes.json' : 'ne_50m_lakes.geojson')) {
  if (f.properties.scalerank > 1) continue;
  for (const p of f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates) {
    let area = 0; p[0].forEach((q, i) => { const r = p[0][(i + 1) % p[0].length]; area += q[0] * r[1] - r[0] * q[1]; });
    if (Math.abs(area) / 2 > 0.12) out.lakes.push(enc(thin(p[0], 0.03)));
  }
}
const S = 'ne_50m_admin_1_states_provinces_lines';
for (const f of load(fs.existsSync(S + '.json') ? S + '.json' : S + '.geojson')) {
  if (!/United States|Canada/.test(f.properties.ADM0_NAME || f.properties.adm0_name)) continue;
  for (const l of f.geometry.type === 'LineString' ? [f.geometry.coordinates] : f.geometry.coordinates) out.states.push(enc(thin(l, 0.03)));
}
const s = JSON.stringify(out);
fs.writeFileSync(process.argv[2], s);
console.log(s.length, 'bytes,', require('zlib').gzipSync(s).length, 'compressed,', countries.length, 'countries', out.lakes.length, 'lakes', out.states.length, 'state lines', out.kind.split('d').length - 1, 'dashed');
