// Draws a picture for articles that have `art:` in their front matter instead of a photo.
// Same article, same picture: colours and pattern come from the article's address.
// No picture files are saved. Colours live in _sass/meta-currents/_article-art.scss, so the
// drawings follow the light and dark themes. See _includes/article-art.html for the settings.
(function () {
  const boxes = document.querySelectorAll('.article-art');
  if (!boxes.length) return;

  const NS = 'http://www.w3.org/2000/svg';
  const W = 1200;
  const H = 675;
  const PALETTES = 4;

  // Icons are drawn in a 100 x 100 square with lines only.
  const ICONS = {
    health: 'M50 84C22 64 14 50 14 36a18 18 0 0 1 36-6 18 18 0 0 1 36 6c0 14-8 28-36 48ZM22 48h16l6-12 10 24 7-12h17',
    tech: 'M28 28h44v44H28ZM40 40h20v20H40ZM38 28V14M50 28V14M62 28V14M38 86V72M50 86V72M62 86V72M28 38H14M28 50H14M28 62H14M86 38H72M86 50H72M86 62H72',
    news: 'M16 22h56v56H24a8 8 0 0 1-8-8ZM72 38h12v32a8 8 0 0 1-8 8h-4M26 34h36M26 46h16M26 56h16M26 66h36M50 46h12v10H50Z'
  };

  // Small seeded random generator (FNV-1a hash into mulberry32).
  function seeded(text) {
    let h = 2166136261;
    for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
    return function () {
      h = (h + 0x6d2b79f5) | 0;
      let t = Math.imul(h ^ (h >>> 15), 1 | h);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function el(name, attrs, parent) {
    const node = document.createElementNS(NS, name);
    for (const key in attrs) node.setAttribute(key, attrs[key]);
    if (parent) parent.appendChild(node);
    return node;
  }

  function newSvg() {
    return el('svg', { viewBox: '0 0 ' + W + ' ' + H, preserveAspectRatio: 'xMidYMid slice', 'aria-hidden': 'true', focusable: 'false' });
  }

  // ---- Topic cards -------------------------------------------------------

  function drawCard(box, rand) {
    const svg = newSvg();
    const phase = rand() * 6.28;
    const length = 420 + rand() * 380;
    const height = 34 + rand() * 46;
    const drift = 0.12 + rand() * 0.22;
    for (let i = 0; i < 17; i++) {
      let d = '';
      for (let x = -20; x <= W + 20; x += 20) {
        const y = -40 + i * 47
          + Math.sin(x / length * 6.28 + phase + i * drift) * height
          + Math.sin(x / length * 2.7 + phase * 2) * height * 0.6;
        d += (d ? 'L' : 'M') + x + ' ' + y.toFixed(1);
      }
      el('path', { d: d, class: 'art-wave', 'stroke-width': (1.5 + (i % 4) * 1.6).toFixed(1) }, svg);
    }
    el('circle', { cx: W / 2, cy: H / 2, r: 168, class: 'art-disc' }, svg);
    el('path', {
      d: ICONS[box.dataset.art] || ICONS.news, class: 'art-icon',
      transform: 'translate(' + (W / 2 - 100) + ' ' + (H / 2 - 100) + ') scale(2)'
    }, svg);
    box.appendChild(svg);
  }

  // ---- Maps --------------------------------------------------------------

  const STYLES = ['atlas', 'dots', 'globe'];
  const WIDE = ['United States', 'Canada', 'Russia', 'China', 'Brazil', 'Australia'];
  const RAD = Math.PI / 180;

  let world;
  function loadWorld(url) {
    if (!world) {
      world = fetch(url).then(function (r) {
        if (!r.ok) throw new Error('map outlines: ' + r.status);
        return r.json();
      }).then(unpack);
    }
    return world;
  }

  // Outlines arrive as steps from the previous point, in 1/q degree. Countries share border lines.
  function unpack(data) {
    const line = function (nums) {
      const out = [];
      let x = 0, y = 0;
      for (let i = 0; i < nums.length; i += 2) {
        x += nums[i];
        y += nums[i + 1];
        out.push([x / data.q, y / data.q]);
      }
      return out;
    };
    // Follow a line across the date line instead of jumping back around the world.
    const smooth = function (points) {
      let add = 0;
      const out = points.map(function (p, i) {
        if (i) {
          const step = p[0] - points[i - 1][0];
          if (step > 180) add -= 360;
          if (step < -180) add += 360;
        }
        return [p[0] + add, p[1]];
      });
      out.box = bounds(out);
      return out;
    };
    const arcs = data.arcs.map(line);
    const ring = function (ids) {
      let out = [];
      ids.forEach(function (i) {
        const arc = i < 0 ? arcs[~i].slice().reverse() : arcs[i];
        out = out.concat(out.length ? arc.slice(1) : arc);
      });
      return smooth(out);
    };
    const kinds = { c: [], b: [], d: [] };
    arcs.forEach(function (arc, i) { if (arc.length > 1) kinds[data.kind[i]].push(smooth(arc)); });
    return {
      countries: data.countries.map(function (c) {
        return { name: c.n, claimed: c.d, polys: c.p.map(function (rings) { return rings.map(ring); }) };
      }),
      coast: kinds.c, borders: kinds.b, disputed: kinds.d,
      lakes: data.lakes.map(function (l) { return smooth(line(l)); }),
      states: data.states.map(function (l) { return smooth(line(l)); })
    };
  }

  function bounds(points) {
    const b = [Infinity, Infinity, -Infinity, -Infinity];
    points.forEach(function (p) {
      if (p[0] < b[0]) b[0] = p[0];
      if (p[1] < b[1]) b[1] = p[1];
      if (p[0] > b[2]) b[2] = p[0];
      if (p[1] > b[3]) b[3] = p[1];
    });
    return b;
  }

  // Cut a closed shape to a rectangle (Sutherland-Hodgman), so off-screen land is not drawn.
  function clip(points, view) {
    for (let side = 0; side < 4 && points.length; side++) {
      const axis = side % 2, limit = view[side], low = side < 2;
      const inside = function (p) { return low ? p[axis] >= limit : p[axis] <= limit; };
      const out = [];
      for (let i = 0; i < points.length; i++) {
        const a = points[(i || points.length) - 1], b = points[i];
        if (inside(a) !== inside(b)) {
          const t = (limit - a[axis]) / (b[axis] - a[axis]);
          out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
        }
        if (inside(b)) out.push(b);
      }
      points = out;
    }
    return points;
  }

  function inRing(points, x, y) {
    let inside = false;
    for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
      const a = points[i], b = points[j];
      if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) inside = !inside;
    }
    return inside;
  }

  function inShape(rings, x, y) {
    return rings.reduce(function (yes, r) { return inRing(r, x, y) ? !yes : yes; }, false);
  }

  function toPath(points, close) {
    let last = null;
    points = points.filter(function (p, i) { // skip steps too small to see
      if (last && i < points.length - 1 && Math.abs(p[0] - last[0]) < 1.6 && Math.abs(p[1] - last[1]) < 1.6) return false;
      last = p;
      return true;
    });
    return points.length ? 'M' + points.map(function (p) { return p[0].toFixed(1) + ' ' + p[1].toFixed(1); }).join('L') + (close ? 'Z' : '') : '';
  }

  // The country to highlight: `country`, or the one named in `region`, or else the one under the pin.
  function findFocus(data, spot) {
    if (spot.country === 'none') return undefined;
    if (spot.country) return data.countries.find(function (c) { return c.name === spot.country; });
    return data.countries.find(function (c) { return c.name === spot.region; })
      || data.countries.find(function (c) {
        return !c.claimed && c.polys.some(function (rings) { return inShape(rings, spot.lon, spot.lat); });
      });
  }

  // Flat map, Mercator, with the pin a little above the middle. Everything is worked out in drawing units.
  function flatView(data, spot) {
    const scale = W / spot.span;
    const up = function (lat) { return Math.log(Math.tan(Math.PI / 4 + Math.max(-84, Math.min(84, lat)) * RAD / 2)) / RAD; };
    const at = [W / 2, H * 0.44];
    const y0 = up(spot.lat);
    const frame = [-30, -30, W + 30, H + 30];
    const place = function (p, shift) { return [(p[0] + shift - spot.lon) * scale + at[0], (y0 - up(p[1])) * scale + at[1]]; };
    const down = function (y) { return (Math.atan(Math.exp((y0 - (y - at[1]) / scale) * RAD)) / RAD - 45) * 2; };
    const geo = [spot.lon - at[0] / scale - 1, down(H + 60), spot.lon + (W - at[0]) / scale + 1, down(-60)];
    // Repeat the world on both sides, so maps near the date line are complete.
    const copies = function (points, fn) {
      [-360, 0, 360].forEach(function (shift) {
        const b = points.box;
        if (b[0] + shift < geo[2] && b[2] + shift > geo[0] && b[1] < geo[3] && b[3] > geo[1]) {
          fn(points.map(function (p) { return place(p, shift); }), shift);
        }
      });
    };
    const shapes = data.countries.map(function (c) {
      const polys = [];
      c.polys.forEach(function (rings) {
        copies(rings[0], function (outer, shift) {
          const cut = [outer].concat(rings.slice(1).map(function (r) { return r.map(function (p) { return place(p, shift); }); }))
            .map(function (r) { return clip(r, frame); }).filter(function (r) { return r.length > 2; });
          if (cut.length) polys.push(cut);
        });
      });
      return { country: c, polys: polys };
    }).filter(function (s) { return s.polys.length; });

    const lines = function (list) {
      let d = '';
      list.forEach(function (points) {
        copies(points, function (pts) {
          let run = [];
          const flush = function () { if (run.length > 1) d += toPath(run); run = []; };
          for (let i = 0; i < pts.length; i++) {
            const seen = function (p) { return p && p[0] > -200 && p[0] < W + 200 && p[1] > -200 && p[1] < H + 200; };
            if (seen(pts[i]) || seen(pts[i - 1]) || seen(pts[i + 1])) run.push(pts[i]); else flush();
          }
          flush();
        });
      });
      return d;
    };
    const areas = function (list) {
      const out = [];
      list.forEach(function (points) { copies(points, function (pts) { const c = clip(pts, frame); if (c.length > 2) out.push(c); }); });
      return out;
    };
    let grid = '';
    const step = spot.span > 30 ? 10 : spot.span > 12 ? 5 : 2;
    for (let g = Math.ceil(geo[0] / step) * step; g < geo[2]; g += step) { const x = place([g, 0], 0)[0].toFixed(1); grid += 'M' + x + ' 0V' + H; }
    for (let g = Math.ceil(geo[1] / step) * step; g < geo[3]; g += step) { grid += 'M0 ' + place([0, g], 0)[1].toFixed(1) + 'H' + W; }
    return { at: at, shapes: shapes, lines: lines, areas: areas, grid: grid };
  }

  const shapePath = function (shape) {
    return shape.polys.map(function (rings) { return rings.map(function (r) { return toPath(r, true); }).join(''); }).join('');
  };

  // Is any part of the claim behind this disputed area made by the highlighted country?
  const claimedBy = function (shape, focus) { return focus && shape.country.claimed && shape.country.claimed.indexOf(focus.name) >= 0; };

  function hatch(svg, id) {
    const p = el('pattern', { id: id, width: 14, height: 14, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' }, el('defs', {}, svg));
    el('rect', { width: 6, height: 14, class: 'art-focus' }, p);
    return 'url(#' + id + ')';
  }

  let hatches = 0;

  function drawAtlas(svg, data, spot, focus) {
    const map = flatView(data, spot);
    el('path', { d: map.grid, class: 'art-grid' }, svg);
    const coast = map.lines(data.coast);
    [70, 42, 18].forEach(function (width) { el('path', { d: coast, class: 'art-shallows', 'stroke-width': width }, svg); });
    el('path', { d: map.shapes.map(shapePath).join(''), class: 'art-land', 'fill-rule': 'evenodd' }, svg);
    map.shapes.forEach(function (s) {
      if (s.country === focus) el('path', { d: shapePath(s), class: 'art-focus', 'fill-rule': 'evenodd' }, svg);
      if (claimedBy(s, focus)) el('path', { d: shapePath(s), fill: hatch(svg, 'art-hatch-' + (++hatches)) }, svg);
    });
    el('path', { d: map.lines(data.states), class: 'art-state' }, svg);
    el('path', { d: map.lines(data.borders), class: 'art-border' }, svg);
    const lakes = map.areas(data.lakes); // over the borders, so no line runs through the Great Lakes
    el('path', { d: lakes.map(function (l) { return toPath(l, true); }).join(''), class: 'art-lake' }, svg);
    el('path', { d: map.lines(data.disputed), class: 'art-border art-border--disputed' }, svg);
    el('path', { d: coast, class: 'art-coast' }, svg);
    nameNeighbours(svg, map, focus, lakes, spot);
    return map.at;
  }

  function drawDots(svg, data, spot, focus) {
    const map = flatView(data, spot);
    const lakes = map.areas(data.lakes);
    const gapX = 19, gapY = 16.5;
    let plain = '', bright = '', rows = 0;
    const dot = function (x, y) { return 'M' + x.toFixed(1) + ' ' + y.toFixed(1) + 'h0'; };
    // For each row, find where it enters and leaves each country, then fill the land parts with dots.
    const spans = function (rings, y) {
      const xs = [];
      rings.forEach(function (r) {
        for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
          if ((r[i][1] > y) !== (r[j][1] > y)) xs.push(r[i][0] + (y - r[i][1]) / (r[j][1] - r[i][1]) * (r[j][0] - r[i][0]));
        }
      });
      return xs.sort(function (a, b) { return a - b; });
    };
    for (let y = 4; y < H; y += gapY, rows++) {
      const offset = rows % 2 ? gapX / 2 : 0;
      const wet = lakes.map(function (l) { return spans([l], y); });
      const dry = function (x) {
        return !wet.some(function (xs) { for (let i = 0; i + 1 < xs.length; i += 2) if (x > xs[i] && x < xs[i + 1]) return true; return false; });
      };
      map.shapes.forEach(function (s) {
        const own = s.country === focus, claim = claimedBy(s, focus);
        s.polys.forEach(function (rings) {
          const xs = spans(rings, y);
          for (let i = 0; i + 1 < xs.length; i += 2) {
            for (let n = Math.ceil((xs[i] - offset) / gapX); n * gapX + offset < xs[i + 1]; n++) {
              const x = n * gapX + offset;
              if (!dry(x)) continue;
              if (own || (claim && (n + rows) % 2)) bright += dot(x, y); else plain += dot(x, y);
            }
          }
        });
      });
    }
    el('path', { d: plain, class: 'art-dots' }, svg);
    el('path', { d: bright, class: 'art-dots art-dots--focus' }, svg);
    return map.at;
  }

  // Round view of the world. `centre` is the point facing the reader.
  function globe(svg, data, centre, cx, cy, r, focus, detail) {
    const g = el('g', {}, svg);
    const s0 = Math.sin(centre[1] * RAD), c0 = Math.cos(centre[1] * RAD);
    const project = function (p) {
      const a = (p[0] - centre[0]) * RAD, s = Math.sin(p[1] * RAD), c = Math.cos(p[1] * RAD);
      let x = c * Math.sin(a), y = c0 * s - s0 * c * Math.cos(a);
      const front = s0 * s + c0 * c * Math.cos(a) > 0;
      if (!front) { const k = Math.hypot(x, y) || 1; x /= k; y /= k; } // far side: hold at the edge
      const out = [cx + x * r, cy - y * r];
      out.front = front;
      return out;
    };
    const ring = function (points) {
      const every = detail ? 1 : 4;
      const pts = points.filter(function (p, i) { return i % every === 0; }).map(project);
      return pts.length > 2 && pts.some(function (p) { return p.front; }) ? toPath(pts, true) : '';
    };
    const lines = function (list) {
      let d = '';
      list.forEach(function (points) {
        let run = [];
        points.map(project).concat([{ front: false }]).forEach(function (p) {
          if (p.front) { run.push(p); return; }
          if (run.length > 1) d += toPath(run);
          run = [];
        });
      });
      return d;
    };
    const shape = function (c) {
      return c.polys.filter(function (rings) { return detail || rings[0].length > 12; }).map(function (rings) { return ring(rings[0]); }).join('');
    };
    el('circle', { cx: cx, cy: cy, r: r, class: 'art-ball' }, g);
    const net = [];
    for (let lon = -180; lon < 180; lon += 15) { const l = []; for (let lat = -80; lat <= 80; lat += 4) l.push([lon, lat]); net.push(l); }
    for (let lat = -75; lat <= 75; lat += 15) { const l = []; for (let lon = -180; lon <= 180; lon += 4) l.push([lon, lat]); net.push(l); }
    if (detail) el('path', { d: lines(net), class: 'art-grid' }, g);
    el('path', { d: data.countries.map(shape).join(''), class: 'art-land' }, g);
    if (focus) el('path', { d: shape(focus), class: 'art-focus' }, g);
    if (detail) {
      data.countries.forEach(function (c) {
        if (claimedBy({ country: c }, focus)) el('path', { d: shape(c), fill: hatch(svg, 'art-hatch-' + (++hatches)) }, g);
      });
      el('path', { d: lines(data.borders), class: 'art-border' }, g);
      el('path', { d: data.lakes.map(ring).join(''), class: 'art-lake' }, g);
      el('path', { d: lines(data.disputed), class: 'art-border art-border--disputed' }, g);
      el('path', { d: lines(data.coast), class: 'art-coast' }, g);
    }
    el('circle', { cx: cx, cy: cy, r: r, class: 'art-rim' }, g);
    return project;
  }

  function drawGlobe(svg, data, spot, focus) {
    // The globe is larger than the picture. Turn it so the pin sits on the visible part.
    const south = spot.lat < -12, r = 560, pinY = H * 0.42, cy = south ? 20 : 655;
    const tilt = Math.asin((cy - pinY) / r) / RAD;
    [r + 60, r + 28].forEach(function (glow) { el('circle', { cx: W / 2, cy: cy, r: glow, class: 'art-glow' }, svg); });
    return globe(svg, data, [spot.lon, spot.lat - tilt], W / 2, cy, r, focus, true)([spot.lon, spot.lat]);
  }

  // Write country names where they fit inside the visible part of the country.
  function nameNeighbours(svg, map, focus, lakes, spot) {
    const side = Math.max(230, (spot.place || '').length * 17 + 20, (spot.region || '').length * 11 + 20);
    const taken = [[W / 2 - side, map.at[1] - 60, W / 2 + side, map.at[1] + 170], [0, 0, 250, 250], [930, 560, W, H]];
    const size = 27;
    lakes.forEach(function (l) { taken.push(bounds(l)); });
    map.shapes.forEach(function (s) {
      if (s.country === focus || s.country.claimed) return;
      const name = s.country.name.toUpperCase(), half = name.length * size * 0.38;
      let best = null;
      s.polys.forEach(function (rings) {
        const b = bounds(rings[0]);
        if (b[2] - b[0] < half * 2 || b[3] - b[1] < 70) return;
        for (let i = 1; i < 14; i++) {
          for (let j = 1; j < 12; j++) {
            const x = b[0] + (b[2] - b[0]) * i / 14, y = b[1] + (b[3] - b[1]) * j / 12;
            const box = [x - half, y - size, x + half, y + size * 0.6];
            if (box[0] < 30 || box[2] > W - 30 || box[1] < 24 || box[3] > H - 24) continue;
            if (taken.some(function (t) { return box[0] < t[2] && box[2] > t[0] && box[1] < t[3] && box[3] > t[1]; })) continue;
            if (![[x, y], [box[0], y], [box[2], y], [box[0], box[1]], [box[2], box[1]]].every(function (p) { return inShape(rings, p[0], p[1]); })) continue;
            let room = Infinity;
            rings[0].forEach(function (p) {
              const d = Math.hypot(Math.max(0, Math.abs(p[0] - x) - half), p[1] - y);
              if (d < room) room = d;
            });
            if (room > 22 && (!best || room > best.room)) best = { room: room, x: x, y: y, box: box };
          }
        }
      });
      if (!best) return;
      taken.push(best.box);
      el('text', { x: best.x.toFixed(1), y: best.y.toFixed(1), class: 'art-country' }, svg).textContent = name;
    });
  }

  function drawMap(box, data, rand) {
    const spot = {
      lat: Number(box.dataset.lat), lon: Number(box.dataset.lon),
      span: Number(box.dataset.span) || 24, // width of the map in degrees
      region: box.dataset.region,
      place: box.dataset.place,
      country: box.dataset.country
    };
    const focus = findFocus(data, spot);
    let style = box.dataset.style;
    if (STYLES.indexOf(style) < 0) {
      // Dots and the globe need a country that stands out. Otherwise the atlas says more.
      const pick = STYLES[Math.floor(rand() * STYLES.length)];
      style = !focus || WIDE.indexOf(focus.name) >= 0 ? 'atlas' : pick;
    }
    box.classList.add('article-art--' + style);
    const svg = newSvg();
    const at = { atlas: drawAtlas, dots: drawDots, globe: drawGlobe }[style](svg, data, spot, focus);

    if (style !== 'globe') { // small globe in the corner: where in the world is this?
      const corner = el('g', { class: 'art-corner' }, svg);
      const p = globe(corner, data, [spot.lon, spot.lat * 0.6], 128, 128, 88, null, false)([spot.lon, spot.lat]);
      el('circle', { cx: p[0], cy: p[1], r: 9, class: 'art-pin' }, corner);
    }
    if (style === 'globe' && box.dataset.place) {
      // A solid tag, so the label is not read as the name of the land under it.
      const wide = Math.max(box.dataset.place.length * 33, (box.dataset.region || '').length * 21) + 60;
      const x = at[0], y = at[1] + 48, h = box.dataset.region ? 122 : 74;
      el('path', { d: 'M' + (x - 20) + ' ' + (y + 2) + 'L' + x + ' ' + at[1] + 'L' + (x + 20) + ' ' + (y + 2) + 'Z', class: 'art-tag' }, svg);
      el('rect', { x: x - wide / 2, y: y, width: wide, height: h, rx: 10, class: 'art-tag' }, svg);
    }
    el('circle', { cx: at[0], cy: at[1], r: 38, class: 'art-ring' }, svg);
    el('circle', { cx: at[0], cy: at[1], r: 18, class: 'art-pin' }, svg);
    if (box.dataset.place) el('text', { x: at[0], y: at[1] + 100, class: 'art-place' }, svg).textContent = box.dataset.place;
    if (box.dataset.region) el('text', { x: at[0], y: at[1] + 148, class: 'art-region' }, svg).textContent = box.dataset.region;
    box.appendChild(svg);
  }

  // ---- Charts ------------------------------------------------------------
  // Numbers and events from the article itself. Small cards get larger text and no note.

  // Rough width of a line of text, so labels can be wrapped or made smaller to fit.
  function textWidth(text, size) { return text.length * size * 0.56; }

  function wrap(text, size, room, most) {
    const lines = [''];
    text.split(' ').forEach(function (word) {
      const last = lines[lines.length - 1];
      if (last && textWidth(last + ' ' + word, size) > room) lines.push(word);
      else lines[lines.length - 1] = last ? last + ' ' + word : word;
    });
    if (lines.length > most) {
      lines.length = most;
      lines[most - 1] += '…';
    }
    return lines;
  }

  function write(svg, text, x, y, size, look, room, most) {
    const lines = wrap(String(text), size, room || 9999, most || 1);
    lines.forEach(function (line, i) {
      el('text', { x: x.toFixed(1), y: (y + i * size * 1.2).toFixed(1), 'font-size': size, class: 'art-text ' + (look || '') }, svg).textContent = line;
    });
    return y + lines.length * size * 1.2;
  }

  function said(item) { return item.show || Number(item.value).toLocaleString('en-US'); }

  const CHARTS = {
    // Seats in a parliament, with the number needed for a majority.
    seats: function (svg, spec, w, h, small) {
      const total = spec.total, need = Math.floor(total / 2) + 1;
      const groups = spec.groups.slice();
      const rest = total - groups.reduce(function (n, g) { return n + g.value; }, 0);
      if (rest > 0) groups.push({ label: 'Others', value: rest, plain: true });
      const pad = small ? 26 : 44;
      const top = small ? pad : write(svg, spec.title, pad, pad + 30, 34, 'art-text--strong', w - pad * 2, 1) - 6;
      const key = small ? 27 : 28, foot = h - (small ? 24 : 78);
      const outer = Math.min(w / 2 - pad, foot - key - 26 - top), inner = outer * 0.42;
      const cx = w / 2, cy = top + outer;
      const rows = Math.max(4, Math.round(Math.sqrt(total) / 2.1));
      const seats = [];
      let reach = 0;
      for (let r = 0; r < rows; r++) reach += inner + (outer - inner) * r / (rows - 1);
      for (let r = 0, left = total; r < rows; r++) {
        const radius = inner + (outer - inner) * r / (rows - 1);
        const n = r === rows - 1 ? left : Math.round(total * radius / reach);
        left -= n;
        for (let i = 0; i < n; i++) seats.push({ a: Math.PI * (1 - i / (n - 1)), r: radius });
      }
      seats.sort(function (a, b) { return b.a - a.a || a.r - b.r; });
      const size = Math.min((outer - inner) / (rows - 1), Math.PI * inner / Math.max(1, Math.round(total * inner / reach))) * 0.4;
      let at = 0;
      groups.forEach(function (g, i) {
        const look = g.plain ? 'art-mark--rest' : 'art-mark--' + i;
        for (let n = 0; n < g.value; n++, at++) {
          const s = seats[at];
          el('circle', { cx: (cx + Math.cos(s.a) * s.r).toFixed(1), cy: (cy - Math.sin(s.a) * s.r).toFixed(1), r: size.toFixed(1), class: look }, svg);
        }
      });
      write(svg, need, cx, cy - key * 1.05, small ? 50 : 58, 'art-text--strong art-text--middle');
      write(svg, 'for a majority', cx, cy, small ? 20 : 21, 'art-text--middle');
      let fit = key;
      const words = groups.map(function (g) { return g.label + ' ' + g.value; });
      const gap = groups.length > 2 ? 1.5 : 1.9;
      const width = function () { return words.reduce(function (n, t) { return n + textWidth(t, fit) + fit * gap; }, 0) - fit * (gap - 0.95); };
      while (width() > w - pad && fit > 14) fit -= 0.5;
      let x = (w - width()) / 2;
      groups.forEach(function (g, i) {
        el('circle', { cx: x + fit * 0.35, cy: foot - fit * 0.35, r: fit * 0.35, class: g.plain ? 'art-mark--rest' : 'art-mark--' + i }, svg);
        const t = el('text', { x: x + fit * 0.95, y: foot, 'font-size': fit, class: 'art-text' }, svg);
        t.textContent = g.label + ' ';
        el('tspan', { class: 'art-text--strong' }, t).textContent = g.value;
        x += textWidth(words[i], fit) + fit * gap;
      });
      return groups.map(function (g) { return g.label + ' ' + g.value; }).join(', ') + ' of ' + total + ' seats; ' + need + ' needed for a majority';
    },

    // A few amounts side by side. Bars always start at zero.
    bars: function (svg, spec, w, h, small) {
      const items = spec.items.slice(0, 5);
      const pad = small ? 28 : 48;
      const top = write(svg, spec.title, pad, pad + (small ? 20 : 26), small ? 30 : 34, 'art-text--strong', w - pad * 2, small ? 2 : 1) + (small ? 2 : 10);
      const end = h - (small ? 18 : 66), step = Math.min((end - top) / items.length, 165);
      const size = Math.min(27, step * 0.36);
      const most = spec.max || Math.max.apply(null, items.map(function (i) { return i.value; }));
      const thick = Math.min(step * 0.42, 62);
      const room = w - pad * 2 - Math.max.apply(null, items.map(function (i) { return textWidth(said(i), size + 5); })) - 24;
      items.forEach(function (item, i) {
        const y = top + i * step + (end - top - step * items.length) / 2;
        const main = items.some(function (o) { return o.main; }) ? item.main : i === 0;
        write(svg, item.label, pad, y + size, size, '', w - pad * 2, 1);
        const by = y + size * 1.4, bw = Math.max(5, room * item.value / most);
        const round = Math.min(4, bw / 2);
        el('path', {
          d: 'M' + pad + ' ' + by + 'h' + (bw - round).toFixed(1) + 'q' + round + ' 0 ' + round + ' ' + round + 'v' + (thick - round * 2).toFixed(1)
            + 'q0 ' + round + ' ' + -round + ' ' + round + 'H' + pad + 'Z',
          class: main ? 'art-mark--0' : 'art-mark--soft'
        }, svg);
        write(svg, said(item), pad + bw + 14, by + thick / 2 + size * 0.4, size + 5, 'art-text--strong');
      });
      return items.map(function (i) { return i.label + ': ' + said(i); }).join('; ');
    },

    // One figure that matters, with a plain sentence. `share` adds 100 squares, some filled in.
    number: function (svg, spec, w, h, small) {
      const pad = small ? 30 : 60;
      const box = spec.share ? Math.min(h - pad * 2, w * 0.36) : 0;
      const room = w - pad * 2 - (box ? box + pad * 0.8 : 0);
      const size = Math.min(small ? 118 : 170, room / (String(spec.value).length * 0.6));
      const words = small ? 29 : 36;
      const lines = wrap(spec.label, words, room, 4).length;
      const y = (h - size * 0.8 - 20 - lines * words * 1.2) / 2 + size * 0.75;
      write(svg, spec.value, pad, y, size, 'art-text--strong art-text--big');
      write(svg, spec.label, pad, y + 20 + words, words, '', room, 4);
      if (box) {
        const cell = box / 10, x0 = w - pad - box, y0 = (h - box) / 2;
        for (let i = 0; i < 100; i++) {
          el('rect', {
            x: (x0 + (i % 10) * cell).toFixed(1), y: (y0 + Math.floor(i / 10) * cell).toFixed(1),
            width: (cell * 0.84).toFixed(1), height: (cell * 0.84).toFixed(1), rx: 3,
            class: i < Math.round(spec.share) ? 'art-mark--0' : 'art-mark--rest'
          }, svg);
        }
      }
      return spec.value + ' ' + spec.label;
    },

    // What happened in what order. Steps are evenly spaced, not to scale.
    timeline: function (svg, spec, w, h, small) {
      const items = spec.items.slice(0, 5), last = items.length - 1;
      const dot = function (x, y, i) {
        el('circle', { cx: x, cy: y, r: i === last ? 15 : 10, class: i === last ? 'art-mark--0' : 'art-step' }, svg);
      };
      if (small) {
        const step = Math.min(82, (h - 40) / items.length), top = (h - step * last) / 2;
        const size = Math.min(26, step * 0.46);
        const lead = Math.max.apply(null, items.map(function (i) { return textWidth(i.when, size); })) + 76;
        el('path', { d: 'M40 ' + top + 'V' + (top + step * last), class: 'art-rail' }, svg);
        items.forEach(function (item, i) {
          const y = top + i * step;
          dot(40, y, i);
          write(svg, item.when, 68, y + size * 0.35, size, 'art-text--strong');
          const text = 23, long = wrap(item.what, text, w - lead - 14, 2).length > 1;
          write(svg, item.what, lead, y + text * (long ? -0.25 : 0.35), text, '', w - lead - 14, 2);
        });
      } else {
        const pad = 60, col = (w - pad * 2) / items.length, y = h * 0.4;
        write(svg, spec.title, pad, pad + 24, 34, 'art-text--strong', w - pad * 2, 1);
        el('path', { d: 'M' + (pad + 10) + ' ' + y + 'H' + (pad + 10 + col * last), class: 'art-rail' }, svg);
        items.forEach(function (item, i) {
          const x = pad + 10 + col * i;
          dot(x, y, i);
          write(svg, item.when, x - 10, y + 66, 32, 'art-text--strong');
          write(svg, item.what, x - 10, y + 108, 27, '', col - 22, 4);
        });
      }
      return items.map(function (i) { return i.when + ': ' + i.what; }).join('; ');
    }
  };

  function drawChart(box) {
    const spec = JSON.parse(box.dataset.spec);
    const small = box.clientWidth <= 480;
    // Same shape as the box, so nothing is cut off.
    const w = small ? 560 : 1000, h = Math.round(w * Math.min(0.75, Math.max(0.36, box.clientHeight / box.clientWidth)));
    const svg = newSvg();
    svg.setAttribute('viewBox', '0 0 ' + w + ' ' + h);
    svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
    const words = CHARTS[spec.type](svg, spec, w, h, small);
    if (!small && spec.note) write(svg, spec.note, spec.type === 'number' || spec.type === 'timeline' ? 60 : 46, h - 24, 20, 'art-text--quiet', w - 260, 1);
    box.setAttribute('aria-label', (spec.title ? spec.title + '. ' : '') + words + '.' + (spec.note ? ' ' + spec.note + '.' : ''));
    box.appendChild(svg);
  }

  // ---- Start -------------------------------------------------------------

  function draw(box) {
    const rand = seeded(box.dataset.seed || '');
    box.classList.add('article-art--' + Math.floor(rand() * PALETTES));
    if (CHARTS[box.dataset.art]) {
      try { drawChart(box); } catch (e) { box.textContent = ''; drawCard(box, rand); }
      return;
    }
    if (box.dataset.art !== 'map') { drawCard(box, rand); return; }
    loadWorld(box.dataset.world).then(function (data) { drawMap(box, data, rand); }).catch(function (e) {
      if (window.console) console.warn(e);
      drawCard(box, rand); // no outlines: fall back to a plain card
    });
  }

  // The home page lists every article, so draw each picture only when it is about to be seen.
  if (!('IntersectionObserver' in window)) { boxes.forEach(draw); return; }
  const watcher = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      if (!entry.isIntersecting) return;
      watcher.unobserve(entry.target);
      draw(entry.target);
    });
  }, { rootMargin: '400px' });
  boxes.forEach(function (box) { watcher.observe(box); });
})();
