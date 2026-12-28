// ---------- Plaque geometry ----------
// Seen from above: x right, y up. The base runs from w = -T to 0 and the raised code and
// lettering stand on it from w = 0 to d. Files are written with the base on the bed (z = w + T).
const EPS = 0.01;
let F = FONTS[0]; // the chosen lettering font; layout() sets it. Letter sizes below are in font units of 1/1000.
const GAP = 45; // least space between neighboring letters, so they never touch in plastic
function place(str) {
  const at = []; let x = 0, end = -1e9; F.ends ??= {};
  for (const c of str) {
    const blank = /\s/.test(c), g = blank ? null : F.g[c] || BOX;
    if (g) { const [a, z] = F.ends[c] ??= [Math.min(...g.flatMap(p => p.filter((_, i) => i % 2 === 0))), Math.max(...g.flatMap(p => p.filter((_, i) => i % 2 === 0)))]; x = Math.max(x, end + GAP - a); end = x + z; }
    at.push([x, g]); x += blank ? F.w[' '] : F.w[c] ?? 632;
  }
  return { at, width: x };
}
const span = str => place(str).width / 1000;
const area = p => { let s = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) s += p[j][0] * p[i][1] - p[i][0] * p[j][1]; return s / 2; };
const inside = (q, p) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > q[1]) !== (p[j][1] > q[1]) && q[0] < (p[j][0] - p[i][0]) * (q[1] - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; };

const esc = s => s.replace(/([\\;,:"])/g, '\\$1');
const payload = o => o.open ? `WIFI:T:nopass;S:${esc(o.ssid)};${o.hidden ? 'H:true;' : ''};` : `WIFI:T:WPA;S:${esc(o.ssid)};P:${esc(o.pass)};${o.hidden ? 'H:true;' : ''};`;

function makeQR(text, W, icon) {
  qrcode.stringToBytes = s => [...new TextEncoder().encode(s)];
  let q;
  // Most error correction that still keeps squares at least 1.8 mm on an 80 mm plaque
  // An icon hides squares in the middle, so it always gets one of the two strongest levels
  for (const lv of icon ? ['H', 'Q'] : ['H', 'Q', 'M']) { q = qrcode(0, lv); q.addData(text, 'Byte'); q.make(); if (W / (q.getModuleCount() + 8) >= (icon ? 1.4 : 1.8)) break; }
  const n = q.getModuleCount(), hole = icon ? 2 * Math.round(n * 0.1) + 1 : 0, a = (n - hole) / 2;
  return { hole, getModuleCount: () => n, isDark: (r, c) => !(r >= a && r < a + hole && c >= a && c < a + hole) && q.isDark(r, c) };
}

// Outline the dark squares. Squares that only touch at a corner stay separate bodies.
function traceQR(q, x0, y0, m) {
  const n = q.getModuleCount(), on = (r, c) => r >= 0 && c >= 0 && r < n && c < n && q.isDark(r, c);
  const D = [[1, 0], [0, 1], [-1, 0], [0, -1]], edges = new Set(), key = (x, y, d) => x + ',' + y + ',' + d, loops = [];
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (on(r, c)) {
    const y = n - 1 - r;
    if (!on(r + 1, c)) edges.add(key(c, y, 0));
    if (!on(r, c + 1)) edges.add(key(c + 1, y, 1));
    if (!on(r - 1, c)) edges.add(key(c + 1, y + 1, 2));
    if (!on(r, c - 1)) edges.add(key(c, y + 1, 3));
  }
  while (edges.size) {
    const first = edges.values().next().value; let [x, y, d] = first.split(',').map(Number); const pts = [];
    do {
      edges.delete(key(x, y, d)); x += D[d][0]; y += D[d][1];
      const nd = [(d + 1) % 4, d, (d + 3) % 4].find(k => edges.has(key(x, y, k)) || key(x, y, k) === first);
      if (nd !== d) { const a = D[(d + 1) % 4], b = D[(nd + 1) % 4]; pts.push([x0 + x * m + (a[0] + b[0]) * EPS, y0 + y * m + (a[1] + b[1]) * EPS]); }
      d = nd;
    } while (key(x, y, d) !== first);
    loops.push(pts);
  }
  return loops;
}

// WiFi symbol: a dot and three round-ended arcs, `w` wide, centered on cx, cy
function wifiIcon(cx, cy, w) {
  const u = w / 12.53, by = cy - 3.78 * u, at = (x, y, r, a) => [x + r * Math.cos(a), y + r * Math.sin(a)], Q = Math.PI / 4, t = 0.75 * u;
  const out = [Array.from({ length: 28 }, (_, i) => at(cx, by, 1.1 * u, i * Math.PI / 14))];
  for (const r of [3, 5.4, 7.8].map(v => v * u)) {
    const p = []; for (let i = 0; i <= 24; i++) p.push(at(cx, by, r + t, Q + i * Q / 12));
    const e = at(cx, by, r, 3 * Q), s = at(cx, by, r, Q);
    for (let i = 1; i < 8; i++) p.push(at(...e, t, 3 * Q + i * Math.PI / 8));
    for (let i = 24; i >= 0; i--) p.push(at(cx, by, r - t, Q + i * Q / 12));
    for (let i = 1; i < 8; i++) p.push(at(...s, t, Q + Math.PI + i * Math.PI / 8));
    out.push(p);
  }
  return out;
}

const BOX = [[60, 0, 570, 0, 570, 668, 60, 668], [170, 110, 170, 558, 460, 558, 460, 110]];
function textLoops(str, cx, base, size) {
  const out = [], { at, width } = place(str), x = cx - width * size / 2000;
  for (const [dx, gs] of at) for (const g of gs || []) { const p = []; for (let i = 0; i < g.length; i += 2) p.push([x + (dx + g[i]) * size / 1000, base + g[i + 1] * size / 1000]); out.push(p); }
  return out;
}
function wrap(str, room, k) {
  const ch = [...str], most = room / (5.6 * k), rows = [];
  const fill = limit => { const r = []; let at = 0; while (at < ch.length) { let e = at + 1; while (e < ch.length && span(ch.slice(at, e + 1)) <= limit) e++; r.push([at, e]); at = e; } return r; };
  const lines = fill(most).length || 1, limit = lines > 1 ? Math.min(most, span(str) / lines + 0.7) : most;
  for (let i = 0; i < ch.length;) {
    let e = i + 1; while (e < ch.length && span(ch.slice(i, e + 1)) <= limit) e++;
    // never hide a space at a line break
    const full = e; if (e < ch.length) while (e > i + 1 && (/\s/.test(ch[e]) || /\s/.test(ch[e - 1]))) e--;
    if (e === i + 1) e = full;
    rows.push(ch.slice(i, e).join('')); i = e;
  }
  return { rows, size: Math.min(8.5 * k, room / Math.max(...rows.map(span), 0.1)) };
}

function layout(o) {
  F = FONTS[o.font]; const CAP = F.cap / 1000;
  const W = o.width, k = W / 80;
  // The border sits in from the edge, so the plaque's side stays one color, and the QR
  // shrinks to keep its full blank margin inside the border.
  const rim = o.border ? 1.6 * k : 0, b = 2 * rim, wide = W - 2 * b, m = b ? b + 2.2 * k : 4 * k, room = W - 2 * m;
  const q = makeQR(payload(o), wide, o.icon), n = q.getModuleCount(), mod = wide / (n + 8);
  const jobs = []; let y = b + 5.5 * k;                       // measured down from the top edge
  const line = (s, size, after) => { y += CAP * size; jobs.push([s, y, size]); y += after; };
  if (o.title.trim()) { const t = o.title.trim(); line(t, Math.min(9.5 * k, room / span(t)), 0); } else y = b;
  const qrTop = y + 4 * mod; y += wide - 2.2 * mod;          // text below starts just past the quiet zone
  y = Math.max(y, qrTop + (n + 4) * mod);
  const block = (label, value) => {
    if (label) line(label, 5.4 * k, 3.4 * k);
    const f = wrap(value, room, k); f.rows.forEach((r, i) => line(r, f.size, i < f.rows.length - 1 ? 0.56 * f.size : 0));
    return f.rows.length;
  };
  const pw = o.showPass && !o.open; let rows = 1;
  if (o.showSsid) block('', o.ssid);
  if (pw) { if (o.showSsid) y += 7 * k; rows = block('Password', o.pass); }
  const H = Math.ceil(y + b + (o.showSsid || pw ? 6 * k : 0)), loops = traceQR(q, b + 4 * mod, H - qrTop - n * mod, mod);
  if (q.hole) loops.push(...wifiIcon(W / 2, H - qrTop - n * mod / 2, (q.hole - 1) * mod));
  for (const [s, yy, size] of jobs) loops.push(...textLoops(s, W / 2, H - yy, size));
  const frame = (d, R) => { const p = []; for (const [cx, cy, a] of [[W - d - R, d + R, -90], [W - d - R, H - d - R, 0], [d + R, H - d - R, 90], [d + R, d + R, 180]]) for (let i = 0; i <= 10; i++) { const t = (a + i * 9) * Math.PI / 180; p.push([cx + R * Math.cos(t), cy + R * Math.sin(t)]); } return p; };
  const edge = frame(0, 4 * k); let hole = null, tall = H;
  if (o.tab) { // rounded bump at the top center, blended into the edge, with a hole right through
    const t = Math.max(1, k), R = 8 * t, up = 3.5 * t, f = 4 * t, dx = Math.sqrt((R + f) ** 2 - (f - up) ** 2), g = Math.atan2(f - up, dx), cx = W / 2, cy = H + up;
    const arc = (x, y, r, a, z, n) => Array.from({ length: n + 1 }, (_, i) => [x + r * Math.cos(a + (z - a) * i / n), y + r * Math.sin(a + (z - a) * i / n)]);
    edge.splice(22, 0, ...arc(cx + dx, H + f, f, -Math.PI / 2, g - Math.PI, 12), ...arc(cx, cy, R, g, Math.PI - g, 40).slice(1, -1), ...arc(cx - dx, H + f, f, -g, -Math.PI / 2, 12));
    hole = arc(cx, cy, 2.5 * t, 0, -2 * Math.PI, 40).slice(0, -1); tall = cy + R;
  }
  if (o.border) loops.push(frame(rim, 2.4 * k), frame(b, 0.8 * k));
  return { W, H, tall, loops, edge, hole, mod, n, rows };
}

function solids(L, T, d) {
  const N = [L.edge, ...L.loops].map(p => { let a = 1e9, b = 1e9, c = -1e9, e = -1e9; for (const [x, y] of p) { a = Math.min(a, x); b = Math.min(b, y); c = Math.max(c, x); e = Math.max(e, y); } return { p, box: [a, b, c, e], a: Math.abs(area(p)), kids: [], in: [] }; });
  for (const s of N) for (const t of N) if (s !== t && t.a > s.a && s.box[0] >= t.box[0] && s.box[1] >= t.box[1] && s.box[2] <= t.box[2] && s.box[3] <= t.box[3] && inside(s.p[0], t.p)) s.in.push(t);
  for (const s of N) { s.depth = s.in.length; s.dark = s.depth % 2 === 1; const par = s.in.reduce((a, b) => !a || b.a < a.a ? b : a, null); if (par) par.kids.push(s); if ((area(s.p) > 0) !== (s.depth === 0 || s.dark)) s.p.reverse(); }
  const body = () => { const V = [], F = [], M = new Map(); return { V, F, v: (q, w) => { const X = +q[0].toFixed(4), Y = +q[1].toFixed(4), Z = +(w + T).toFixed(4), h = X + ' ' + Y + ' ' + Z; let i = M.get(h); if (i === undefined) { M.set(h, i = V.length); V.push([X, Y, Z]); } return i; } }; };
  // earcut drops points that line up exactly, which would leave cracks, so it works on
  // positions nudged by under 0.0001 mm. The model itself uses the exact positions.
  const jig = () => (Math.random() - 0.5) * 1e-4;
  const cap = (B, s, w, up, solidOnly) => {
    const rings = [s.p, ...(solidOnly ? [] : s.kids.map(c => c.p)), ...(s === N[0] && L.hole ? [L.hole] : [])], flat = [], holes = [], P = [];
    rings.forEach((r, i) => { if (i) holes.push(P.length); for (const q of r) { flat.push(q[0] + jig(), q[1] + jig()); P.push(q); } });
    const t = earcut(flat, holes); let sum = 0;
    for (let i = 0; i < t.length; i += 3) sum += area([P[t[i]], P[t[i + 1]], P[t[i + 2]]]);
    for (let i = 0; i < t.length; i += 3) { const f = [t[i], t[i + 1], t[i + 2]].map(j => B.v(P[j], w)); B.F.push((sum > 0) === up ? f : f.reverse()); }
  };
  // material lies to the left of a->b
  const wall = (B, p, lo, hi, flip) => p.forEach((q, i) => { let a = q, b = p[(i + 1) % p.length]; if (flip) [a, b] = [b, a]; const A = B.v(a, lo), C = B.v(b, lo), E = B.v(b, hi), G = B.v(a, hi); B.F.push([A, C, E], [A, E, G]); });
  const light = body(), dark = body();
  for (const s of N) {
    if (s.dark) { cap(dark, s, d, true); cap(dark, s, 0, false); }
    if (s.depth) wall(dark, s.p, 0, d);
  }
  // The base is one plain slab, so nothing small ever touches the bed
  cap(light, N[0], 0, true, true); cap(light, N[0], -T, false, true);
  wall(light, N[0].p, -T, 0); if (L.hole) wall(light, L.hole, -T, 0);
  for (const B of [light, dark]) { // every edge must be shared by exactly two faces
    const E = new Set(); for (const f of B.F) for (let i = 0; i < 3; i++) { const h = f[i] + '_' + f[(i + 1) % 3]; if (f[i] === f[(i + 1) % 3] || E.has(h)) throw Error('mesh'); E.add(h); }
    for (const h of E) if (!E.has(h.split('_').reverse().join('_'))) throw Error('mesh');
  }
  return { light, dark };
}

// ---------- File writers ----------
function stl(B) {
  const u = new DataView(new ArrayBuffer(84 + 50 * B.F.length)); u.setUint32(80, B.F.length, true); let o = 84;
  for (const f of B.F) { const [a, b, c] = f.map(i => B.V[i]), s = [0, 1, 2].map(i => b[i] - a[i]), t = [0, 1, 2].map(i => c[i] - a[i]), n = [s[1] * t[2] - s[2] * t[1], s[2] * t[0] - s[0] * t[2], s[0] * t[1] - s[1] * t[0]], l = Math.hypot(...n) || 1; for (const x of [...n.map(v => v / l), ...a, ...b, ...c]) { u.setFloat32(o, x, true); o += 4; } o += 2; }
  return new Uint8Array(u.buffer);
}
function zip(files) {
  const te = new TextEncoder(), T = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; }), parts = [], dir = []; let at = 0;
  for (const [name, text] of files) {
    const nm = te.encode(name), dt = te.encode(text); let c = -1; for (const b of dt) c = T[(c ^ b) & 255] ^ (c >>> 8); c = ~c >>> 0;
    const rec = (sig, central) => { const h = new DataView(new ArrayBuffer(central ? 46 : 30)); h.setUint32(0, sig, true); let p = 4; if (central) { h.setUint16(p, 20, true); p += 2; } h.setUint16(p, 20, true); h.setUint16(p + 8, 0x21, true); h.setUint32(p + 10, c, true); h.setUint32(p + 14, dt.length, true); h.setUint32(p + 18, dt.length, true); h.setUint16(p + 22, nm.length, true); if (central) h.setUint32(42, at, true); return new Uint8Array(h.buffer); };
    dir.push(rec(0x02014b50, true), nm); const l = rec(0x04034b50, false); parts.push(l, nm, dt); at += l.length + nm.length + dt.length;
  }
  const size = dir.reduce((a, b) => a + b.length, 0), e = new DataView(new ArrayBuffer(22)); e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, size, true); e.setUint32(16, at, true);
  const all = [...parts, ...dir, new Uint8Array(e.buffer)], out = new Uint8Array(at + size + 22); let p = 0; for (const a of all) { out.set(a, p); p += a.length; } return out;
}
// Cura reads "cura:" settings on each part: extruder_nr (counted from 0) assigns the nozzle.
// Its Ultimaker profiles skip retraction on moves under 5 mm, which leaves strands between
// the small raised shapes, so the dark part asks for retraction on short moves too.
const DARK_SETTINGS = { retraction_min_travel: 0.8, retraction_combing_max_distance: 1 };
function threeMF(S, darkExt, colors) {
  const obj = (id, name, B, ext, pi, more = {}) => `<object id="${id}" type="model" name="${name}" pid="1" pindex="${pi}"><metadatagroup><metadata name="cura:extruder_nr" type="xs:integer" preserve="true">${ext}</metadata>${Object.entries(more).map(([key, v]) => `<metadata name="cura:${key}" type="xs:float" preserve="true">${v}</metadata>`).join('')}</metadatagroup><mesh><vertices>${B.V.map(v => `<vertex x="${v[0]}" y="${v[1]}" z="${v[2]}"/>`).join('')}</vertices><triangles>${B.F.map(f => `<triangle v1="${f[0]}" v2="${f[1]}" v3="${f[2]}"/>`).join('')}</triangles></mesh></object>`;
  const x = '<?xml version="1.0" encoding="UTF-8"?>\n';
  return zip([
    ['[Content_Types].xml', x + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>'],
    ['_rels/.rels', x + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>'],
    ['3D/3dmodel.model', x + `<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02" xmlns:cura="http://software.ultimaker.com/xml/cura/3mf/2015/10"><resources><basematerials id="1"><base name="Light" displaycolor="${colors[0]}"/><base name="Dark" displaycolor="${colors[1]}"/></basematerials>${obj(2, 'Plaque light', S.light, 1 - darkExt, 0)}${obj(3, 'Code and text dark', S.dark, darkExt, 1, DARK_SETTINGS)}<object id="4" type="model" name="WiFi plaque"><components><component objectid="2"/><component objectid="3"/></components></object></resources><build><item objectid="4"/></build></model>`]
  ]);
}

// ---------- Page ----------
const $ = i => document.getElementById(i);
$('font').replaceChildren(...FONTS.map((f, i) => new Option(f.name + (i ? '' : ' (clearest)'), i)));
const SAMPLE = { ssid: 'Sample-Network', pass: 'sample-password' };
let saver = null, busy = false, noSave = false;
const read = () => ({ title: $('heading').value, ssid: $('network').value, pass: $('wifi-password').value, open: $('open').checked, hidden: $('hidden').checked, icon: $('icon').checked, border: $('border').checked, tab: $('tab').checked, font: +$('font').value, showSsid: $('show-ssid').checked, showPass: $('show-pass').checked, width: +$('width').value, thick: +$('thick').value, depth: +$('depth').value });
function check(o) {
  const bytes = new TextEncoder().encode(o.ssid).length;
  if (!o.ssid) return 'Enter your network name.';
  if (bytes > 32) return 'A WiFi network name can be 32 characters at most.';
  if (!o.open && !o.pass) return 'Enter the password.';
  if (!o.open && (o.pass.length < 8 || o.pass.length > 63)) return 'A WPA password has 8 to 63 characters. This one has ' + o.pass.length + '.';
  if (!(o.width >= 60 && o.width <= 200)) return 'Choose a width from 2.4 to 7.8 inches (60 to 200 mm).';
  if (!(o.depth >= 0.2 && o.depth <= 2)) return 'Choose a raised height from 0.2 to 2 mm.';
  if (!(o.thick >= 0.4 && o.thick <= 20)) return 'Choose a base thickness from 0.4 to 20 mm.';
  return '';
}
function notes(o, L) {
  const out = [], all = [...(o.title + (o.showSsid ? o.ssid : '') + (o.open || !o.showPass ? '' : o.pass))];
  const miss = [...new Set(all.filter(c => !/\s/.test(c) && !F.g[c]))];
  if (miss.length) out.push(`The lettering has no shape for ${miss.join(' ')}, so it prints as a box. The QR code still has the real character.`);
  if (!o.open && o.showPass && /\s/.test(o.pass)) out.push('The password contains a space. Check that it belongs there, as guests may not notice it.');
  if (!o.open && L.rows > 1) out.push('The password is long, so it prints on more than one line.');
  if (!F.clear && !o.open && o.showPass && /[0OIl]/.test(o.pass)) out.push(`Some letters and numbers in your password, such as 0 and O or I and l, can look alike in ${F.name}. Atkinson Hyperlegible Mono and JetBrains Mono keep them distinct.`);
  if (L.mod < 1.3) out.push('The QR squares are small at this size. A wider plaque will scan more easily.');
  return out;
}
function draw() {
  const o = read(), err = check(o), v = { ...o, ssid: o.ssid || SAMPLE.ssid, pass: o.pass || SAMPLE.pass };
  if (!(v.width >= 60 && v.width <= 200)) v.width = 80;
  const sample = !o.ssid || (!o.open && !o.pass); let L = null;
  try { L = layout(v); } catch (e) { }
  if (L) {
    const path = ps => ps.map(p => 'M' + p.map(q => q[0].toFixed(3) + ' ' + (L.tall - q[1]).toFixed(3)).join('L') + 'Z').join('');
    $('plaque').setAttribute('viewBox', `0 0 ${L.W} ${L.tall}`);
    $('slab').setAttribute('d', path(L.hole ? [L.edge, L.hole] : [L.edge])); $('slab').setAttribute('fill', $('light').value);
    $('ink').setAttribute('d', path(L.loops)); $('ink').setAttribute('fill', $('dark').value);
    $('dims').textContent = `${(L.W / 25.4).toFixed(2)} × ${(L.tall / 25.4).toFixed(2)} in (${L.W} × ${+L.tall.toFixed(1)} mm). QR squares ${L.mod.toFixed(1)} mm.`;
  }
  const lum = h => { const c = [1, 3, 5].map(i => parseInt(h.substr(i, 2), 16) / 255).map(x => x <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]; };
  const a = lum($('light').value), b = lum($('dark').value), n = L && !sample ? notes(o, L) : [];
  if ((a + .05) / (b + .05) < 4) n.push('These two colors are too close, or reversed. Phones need a dark code on a light plaque.');
  $('sample').hidden = !sample; $('status').textContent = noSave ? 'You can design and preview a plaque here, but this shared view cannot save files. Ask whoever shared it for the HTML copy, which can.' : err;
  $('notes').replaceChildren(...n.map(t => { const li = document.createElement('li'); li.textContent = t; return li; }));
  for (const i of ['get3mf', 'getlight', 'getdark']) $(i).disabled = !!err || !L || busy || noSave;
}
async function save(kind) {
  const o = read(); if (check(o)) return draw();
  if (!saver && self.claude?.use) { $('status').textContent = 'Downloads are not ready in this view. Wait a moment and press again, or open this page in a browser on your computer.'; return; }
  busy = true; draw(); let msg;
  try {
    let S; for (let i = 0; !S; i++) try { S = solids(layout(o), o.thick, o.depth); } catch (e) { if (i > 7) throw e; }
    const [name, data, type] = kind === '3mf' ? ['guest-wifi-plaque.3mf', threeMF(S, +$('nozzle').value, [$('light').value, $('dark').value]), 'model/3mf'] : [`guest-wifi-${kind}.stl`, stl(S[kind]), 'model/stl'];
    const blob = new Blob([data], { type });
    if (saver) await saver.save({ filename: name, data: blob });
    else { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 9000); }
    msg = 'Saved ' + name + '.';
  } catch (e) { msg = e.message === 'mesh' ? 'The model did not close up properly, so nothing was saved. Try a slightly different width.' : 'The file was not saved. Press the button to try again.'; }
  busy = false; draw(); $('status').textContent = msg;
}
// The two width fields follow each other; the model uses millimeters
const toInches = mm => +(mm / 25.4).toFixed(2);
$('inches').addEventListener('input', () => { const v = +$('inches').value; if (toInches(+$('width').value) !== v) $('width').value = v ? +(v * 25.4).toFixed(1) : ''; });
$('width').addEventListener('input', () => { const v = +$('width').value; $('inches').value = v ? toInches(v) : ''; });
for (const e of document.querySelectorAll('input,select')) e.addEventListener('input', draw);
$('open').addEventListener('change', () => { $('passrow').hidden = $('passtick').hidden = $('open').checked; draw(); });
$('form').addEventListener('submit', e => { e.preventDefault(); save('3mf'); });
$('getlight').addEventListener('click', () => save('light')); $('getdark').addEventListener('click', () => save('dark'));
self.claude?.use?.('downloads').then(d => { saver = d; noSave = !d; draw(); }).catch(() => { });
draw();
