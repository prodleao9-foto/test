/* The pieces: what they weigh, where they may go, and their detailed models.
   Every model has a solid mesh and three weights of blueprint line: 0 outline, 1 structure, 2 planking and mesh.
   Models face the bow (-z) with y = 0 at the bottom.
   kind: section (hull) | deck (spans the hull) | mast | top (sits on a mast) | jib | sprit | rudder | item (stands on deck) | low (in the hold)
   opts: sliders offered for the piece, as key: [label, min, max, step]. */
const Kit = (() => {
  THREE.ColorManagement.legacyMode = false;
  const Q = Math.PI / 2, WOOD = '#a8703f', DARK = '#5b3b26', PALE = '#d8b07a', IRON = '#3a3f4b', BRASS = '#d9a441', CLOTH = '#f1e8d3', ROPE = '#8d7a5b', GLASS = '#f7d777';

  class Model {
    constructor() { this.seg = [[], [], []]; this.pos = []; this.col = []; }
    line(tier, pts, closed) { const n = pts.length; for (let i = 0; i < n - (closed ? 0 : 1); i++) this.seg[tier].push(...pts[i], ...pts[(i + 1) % n]); return this; }
    tri(c, ...v) { const k = new THREE.Color(c); for (const p of v) { this.pos.push(...p); this.col.push(k.r, k.g, k.b); } return this; }
    quad(c, a, b, d, e) { return this.tri(c, a, b, d, a, d, e); }
    /* a solid: its sharp edges are drawn as structure, its whole mesh as fine lines */
    add(geo, c, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1, tier = 1) {
      const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz)), g = geo.clone().applyMatrix4(m), k = new THREE.Color(c);
      const sharp = new THREE.EdgesGeometry(g, 28).attributes.position.array, all = new THREE.EdgesGeometry(g, 1).attributes.position.array;
      for (const v of sharp) this.seg[tier].push(v); for (const v of all) this.seg[2].push(v);
      const p = (g.index ? g.toNonIndexed() : g).attributes.position.array; for (const v of p) this.pos.push(v); for (let i = 0; i < p.length; i += 3) this.col.push(k.r, k.g, k.b);
      return this;
    }
    box(w, h, l, c, ...p) { return this.add(new THREE.BoxGeometry(w, h, l), c, ...p); }
    cyl(a, b, h, c, ...p) { return this.add(new THREE.CylinderGeometry(a, b, h, 20, 1), c, ...p); }
    ball(r, c, ...p) { return this.add(new THREE.SphereGeometry(r, 16, 10), c, ...p); }
    ring(r, t, c, ...p) { return this.add(new THREE.TorusGeometry(r, t, 8, 28), c, ...p); }
    lathe(pts, c, ...p) { return this.add(new THREE.LatheGeometry(pts.map(a => new THREE.Vector2(...a)), 24), c, ...p); }
    bar(a, b, r, c) { // round bar between two points
      const A = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(A), len = d.length(), e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize())), m = A.addScaledVector(d, .5);
      return this.add(new THREE.CylinderGeometry(r, r, len, 12, 1), c, m.x, m.y, m.z, e.x, e.y, e.z);
    }
    done() { // -> shared buffers
      const f = a => new THREE.Float32BufferAttribute(a, 3), g = new THREE.BufferGeometry(); g.setAttribute('position', f(this.pos)); g.setAttribute('color', f(this.col)); g.computeVertexNormals(); g.computeBoundingSphere();
      const fat = new THREE.LineSegmentsGeometry(); if (this.seg[0].length) fat.setPositions(this.seg[0]);
      const thin = [1, 2].map(t => new THREE.BufferGeometry().setAttribute('position', f(this.seg[t])));
      return { mesh: g, lines: [this.seg[0].length ? fat : null, ...thin] };
    }
  }

  /* ---------- hull sections ---------- */
  const LEVELS = [0, .004, .02, .06, .13, .24, .38, .54, .7, .85, 1];
  function section(h, i) {
    const m = new Model(), s = h.secs[i], Z = z => -(z - h.L / 2), pt = (z, y, side, inset = 0) => [side * Math.max(0, h.half(z, y) - inset), y, Z(z + h.lean(z, y))];
    const n = Math.round(s.len / .25), zs = Array.from({ length: n + 1 }, (_, k) => s.z0 + s.len * k / n), ys = z => { const a = h.at(z); return [...LEVELS.map(v => a.d * (v - 1)), a.rail * .5, a.rail]; };
    const along = (tier, f) => m.line(tier, zs.map(f));
    for (const side of [-1, 1]) {
      for (let k = 0; k < n; k++) { const A = ys(zs[k]), B = ys(zs[k + 1]); for (let j = 0; j < A.length - 1; j++) { const v = [pt(zs[k], A[j], side), pt(zs[k + 1], B[j], side), pt(zs[k + 1], B[j + 1], side), pt(zs[k], A[j + 1], side)], c = j === 8 || j === 11 ? DARK : j < 5 ? '#8a5a35' : WOOD; side > 0 ? m.quad(c, ...v) : m.quad(c, v[3], v[2], v[1], v[0]); } }
      for (let j = 1; j < LEVELS.length + 1; j++) along(j === 8 ? 1 : 2, z => pt(z, ys(z)[j], side)); // planks, with a wale
      for (let q = 1; q < 6; q++) along(2, z => { const a = h.at(z); return pt(z, -a.d * (.9 - q * .16) + .05, side, .16); }); // stringers inside
      along(0, z => pt(z, h.at(z).rail, side)); along(0, z => pt(z, 0, side)); along(1, z => pt(z, h.at(z).rail, side, .16)); along(1, z => pt(z, h.at(z).rail - .1, side, -.05));
      for (let z = s.z0; z < s.z1 + .01; z += .5) { // ribs: moulded outer and inner faces
        const a = h.at(z), r = [...Array(17).keys()].map(k => -a.d + (a.d + a.rail) * Math.pow(k / 16, 1.7)), edge = Math.abs(z - s.z0) < .01 || Math.abs(z - s.z1) < .01;
        if (a.w < .3) continue; m.line(1, r.map(y => pt(z, y, side))); if (!edge || i === 0 || i === h.secs.length - 1) m.line(1, r.map(y => pt(z + .12, y, side, .14)).filter(p => Math.abs(p[0]) > .02)); m.line(2, r.map(y => pt(z, y, side, .14)));
      }
    }
    for (let z = s.z0; z < s.z1 - .01; z += .5) { const a = h.at(z); if (a.w < .5) continue; // deck beams and floor timbers
      const w = a.w - .1, f = h.half(z, -a.d * .82); m.line(1, [[-w, -.04, Z(z)], [w, -.04, Z(z)]]); m.line(2, [[-w, -.22, Z(z)], [w, -.22, Z(z)]]); m.line(1, [[-f, -a.d * .82, Z(z)], [f, -a.d * .82, Z(z)]]); for (const x of [-w * .55, w * .55]) m.line(2, [[x, -.22, Z(z)], [x, -a.d * .82, Z(z)]]); }
    for (let x = -Math.ceil(s.w); x <= s.w; x += .3) for (let k = 0; k < n; k++) if (Math.abs(x) < h.at(zs[k]).w && Math.abs(x) < h.at(zs[k + 1]).w) m.line(2, [[x, 0, Z(zs[k])], [x, 0, Z(zs[k + 1])]]); // deck planks
    for (let k = 0; k < n; k++) { const a = pt(zs[k], 0, 1), b = pt(zs[k + 1], 0, 1); m.quad(PALE, [-a[0], 0, a[2]], a, b, [-b[0], 0, b[2]]); }
    for (const x of [-.13, .13]) { along(1, z => [x, -h.at(z).d, Z(z + h.lean(z, -h.at(z).d))]); along(0, z => [x, -h.at(z).d - .3, Z(z)]); } // keel
    for (let k = 0; k < n; k++) { const a = h.at(zs[k]).d, b = h.at(zs[k + 1]).d, A = Z(zs[k]), B = Z(zs[k + 1]); for (const x of [-.13, .13]) m.quad(DARK, [x, -a, A], [x, -b, B], [x, -b - .3, B], [x, -a - .3, A]); m.quad(DARK, [-.13, -a - .3, A], [.13, -a - .3, A], [.13, -b - .3, B], [-.13, -b - .3, B]); if (k % 2 === 0) m.line(2, [[.13, -a, A], [.13, -a - .3, A], [-.13, -a - .3, A], [-.13, -a, A]]); }
    if (s.def.end === 'bow') { // stem post
      const a = h.at(h.L), ys2 = [...Array(15).keys()].map(k => -a.d - .3 + (a.d + a.rail + .55) * k / 14), f = (y, o) => Z(h.L + h.lean(h.L, y) + o);
      for (const x of [-.13, .13]) m.line(0, ys2.map(y => [x, y, f(y, .32)])).line(1, ys2.map(y => [x, y, f(y, 0)]));
      for (let k = 0; k < 14; k++) { const p = ys2[k], q = ys2[k + 1]; for (const x of [-.13, .13]) m.quad(DARK, [x, p, f(p, 0)], [x, p, f(p, .32)], [x, q, f(q, .32)], [x, q, f(q, 0)]); m.quad(DARK, [-.13, p, f(p, .32)], [.13, p, f(p, .32)], [.13, q, f(q, .32)], [-.13, q, f(q, .32)]); m.line(2, [[-.13, p, f(p, 0)], [-.13, p, f(p, .32)], [.13, p, f(p, .32)], [.13, p, f(p, 0)]]); }
      if (s.k === 'ram') { const y = -a.d * .5; m.add(new THREE.ConeGeometry(.42, 2.4, 16, 4), IRON, 0, y, Z(h.L + 1.2), -Q); for (const o of [0, .45, .9]) m.ring(.42 - o * .17, .05, IRON, 0, y, Z(h.L + o + .1)); }
    }
    if (s.def.end === 'stern') { // transom planking, windows
      const a = h.at(0), yy = ys(0), P = (x, y) => [x, y, Z(h.lean(0, y))]; m.line(0, [...yy.map(y => pt(0, y, 1)), ...yy.map(y => pt(0, y, -1)).reverse()], true);
      for (let j = 0; j < yy.length - 1; j++) m.quad(j > 9 ? DARK : WOOD, pt(0, yy[j], -1), pt(0, yy[j], 1), pt(0, yy[j + 1], 1), pt(0, yy[j + 1], -1));
      for (let y = -a.d + .3; y < a.rail; y += .25) m.line(2, [pt(0, y, -1), pt(0, y, 1)]);
      if (s.k !== 'round') { const cols = s.k === 'gallery' ? 5 : 3, y0 = s.k === 'gallery' ? .45 : -.75, hh = s.k === 'gallery' ? 1.1 : .55, span = a.w * 1.5, ww = span / cols * .72;
        for (let c = 0; c < cols; c++) { const x = (c - (cols - 1) / 2) * span / cols, q = [P(x - ww / 2, y0), P(x + ww / 2, y0), P(x + ww / 2, y0 + hh), P(x - ww / 2, y0 + hh)].map(p => [p[0], p[1], p[2] + .03]); m.quad(GLASS, ...q).line(0, q, true); for (const f of [.33, .67]) m.line(1, [P(x - ww / 2 + ww * f, y0), P(x - ww / 2 + ww * f, y0 + hh)]).line(1, [P(x - ww / 2, y0 + hh * f), P(x + ww / 2, y0 + hh * f)]); }
        if (s.k === 'gallery') { const y = .1, w = a.w * .92, z = Z(h.lean(0, y)); m.box(w * 2, .12, .8, DARK, 0, y, z + .4).box(w * 2, .08, .08, BRASS, 0, y + .75, z + .78, 0, 0, 0, 1, 1, 1, 0); for (let x = -w; x <= w + .01; x += w / 10) m.box(.05, .7, .05, PALE, x, y + .4, z + .78); for (const x of [-w, w]) m.lathe([[0, 0], [.16, .05], [.2, .4], [.1, .55], [0, .7]], BRASS, x * .98, a.rail, Z(h.lean(0, a.rail))); } }
    }
    if (s.k === 'gun') for (const side of [-1, 1]) for (const f of [.27, .73]) {
      const z = s.z0 + s.len * f, y0 = -1.1, y1 = -.4, c = [[z - .36, y0], [z + .36, y0], [z + .36, y1], [z - .36, y1]].map(([a, y]) => pt(a, y, side, -.03)); m.quad('#201a17', ...(side > 0 ? c : [...c].reverse())).line(0, c, true);
      const t = [c[3], c[2], [c[2][0] + side * .55, y1 + .28, c[2][2]], [c[3][0] + side * .55, y1 + .28, c[3][2]]]; m.quad(WOOD, ...t).line(0, t, true);
      const g = new Model(); barrel(g, 0); const w = h.half(z, -.75) - .55; for (let k = 0; k < g.pos.length; k += 3) { const [x, y, zz] = [g.pos[k], g.pos[k + 1], g.pos[k + 2]]; m.pos.push(-zz * side + w * side, y - 1.35, x * side + Z(z)); m.col.push(g.col[k], g.col[k + 1], g.col[k + 2]); } g.seg.forEach((a, tier) => { for (let k = 0; k < a.length; k += 3) m.seg[tier].push(-a[k + 2] * side + w * side, a[k + 1] - 1.35, a[k] * side + Z(z)); });
    }
    return m.done();
  }
  function barrel(m) { // gun barrel on its carriage, muzzle to -z
    m.lathe([[0, 0], [.1, .02], [.13, .1], [.09, .17], [.27, .24], [.28, .5], [.25, .52], [.25, .95], [.22, 1], [.2, 1.5], [.17, 1.95], [.21, 2.04], [.2, 2.12], [.1, 2.12], [.1, 1.5]], IRON, 0, .68, 1.05, -Q);
    m.bar([-.4, .66, 0], [.4, .66, 0], .06, IRON);
    for (const x of [-.27, .27]) m.box(.1, .3, 1.35, WOOD, x, .38, .3).box(.1, .18, .85, WOOD, x, .6, .08); m.box(.44, .1, 1.2, DARK, 0, .26, .3);
    for (const z of [-.18, .75]) { m.bar([-.44, .17, z], [.44, .17, z], .045, DARK); for (const x of [-.4, .4]) m.cyl(.17, .17, .1, DARK, x, .17, z, 0, 0, Q); }
  }

  /* ---------- raised decks: walls follow the hull ---------- */
  function deck(h, q, y0) {
    const m = new Model(), z0 = q.z - q.len / 2, n = Math.round(q.len / .25), zs = Array.from({ length: n + 1 }, (_, k) => z0 + q.len * k / n), Z = z => -(z - h.L / 2), H = q.h, W = (z, y) => Math.max(.2, h.half(z, y0 + y) - .06), rail = .95, p = (z, y, s) => [s * W(z, y), y, Z(z)];
    for (const s of [-1, 1]) {
      for (let k = 0; k < n; k++) m.quad(WOOD, p(zs[k], 0, s), p(zs[k + 1], 0, s), p(zs[k + 1], H, s), p(zs[k], H, s));
      for (let y = .25; y < H - .05; y += .25) m.line(2, zs.map(z => p(z, y, s))); m.line(0, zs.map(z => p(z, H, s))).line(1, zs.map(z => p(z, 0, s))).line(1, zs.map(z => p(z, H - .2, s)));
      m.line(0, zs.map(z => p(z, H + rail, s))).line(1, zs.map(z => p(z, H + rail - .1, s))).line(1, zs.map(z => p(z, H + .12, s)));
      for (let k = 0; k <= n; k++) { const z = zs[k]; if (k % 2 === 0) { m.line(1, [p(z, 0, s), p(z, H, s)]); m.box(.1, rail, .1, DARK, s * W(z, H), H + rail / 2, Z(z)); } else m.box(.045, rail - .1, .045, PALE, s * W(z, H), H + rail / 2, Z(z)); }
      for (let k = 0; k < n; k++) { const a = p(zs[k], H + rail, s), b = p(zs[k + 1], H + rail, s); m.quad(DARK, [a[0] - .08, a[1], a[2]], [a[0] + .08, a[1], a[2]], [b[0] + .08, b[1], b[2]], [b[0] - .08, b[1], b[2]]); }
    }
    for (let k = 0; k < n; k++) { const a = p(zs[k], H, 1), b = p(zs[k + 1], H, 1); m.quad(PALE, [-a[0], H, a[2]], a, b, [-b[0], H, b[2]]); }
    for (let x = -Math.ceil(h.beam); x < h.beam; x += .3) for (let k = 0; k < n; k++) if (Math.abs(x) < W(zs[k], H) && Math.abs(x) < W(zs[k + 1], H)) m.line(2, [[x, H, Z(zs[k])], [x, H, Z(zs[k + 1])]]);
    for (let k = 0; k <= n; k += 2) { const w = W(zs[k], H); m.line(1, [[-w, H - .04, Z(zs[k])], [w, H - .04, Z(zs[k])]]).line(2, [[-w, H - .2, Z(zs[k])], [w, H - .2, Z(zs[k])]]); }
    for (const [z, out] of [[z0, 1], [z0 + q.len, -1]]) { // bulkheads with door and windows
      const w = W(z, 0), wt = W(z, H), o = Z(z) + out * .04; m.quad(WOOD, [-w, 0, Z(z)], [w, 0, Z(z)], [wt, H, Z(z)], [-wt, H, Z(z)]).line(0, [[-w, 0, Z(z)], [w, 0, Z(z)], [wt, H, Z(z)], [-wt, H, Z(z)]], true);
      for (let x = -w + .3; x < w; x += .3) m.line(2, [[x, 0, Z(z)], [x, H, Z(z)]]);
      if (H >= 1.6 && w > 1.2) { m.box(.85, H * .8, .06, DARK, 0, H * .4, o, 0, 0, 0, 1, 1, 1, 0).box(.65, H * .32, .08, WOOD, 0, H * .58, o).box(.65, H * .22, .08, WOOD, 0, H * .22, o); for (const s of [-1, 1]) if (w > 1.7) { const x = s * (w * .3 + .45); m.box(.62, .62, .06, GLASS, x, H * .56, o, 0, 0, 0, 1, 1, 1, 0).box(.04, .62, .09, DARK, x, H * .56, o).box(.62, .04, .09, DARK, x, H * .56, o); } }
      m.line(0, [[-wt, H + rail, Z(z)], [-wt * .35, H + rail, Z(z)]]).line(0, [[wt * .35, H + rail, Z(z)], [wt, H + rail, Z(z)]]); for (let x = wt * .35; x < wt; x += .25) for (const s of [-1, 1]) m.box(.045, rail, .045, PALE, s * x, H + rail / 2, Z(z));
    }
    return m.done();
  }

  /* ---------- masts and sails ---------- */
  function mast(h, q) {
    const m = new Model(), a = h.at(q.z), H = q.h, r = .2 + H * .008, top = H * .6, at = y => r * (1 - .6 * Math.max(0, y) / H);
    m.add(new THREE.CylinderGeometry(at(H), r, H + a.d, 20, Math.round(H)), WOOD, 0, (H - a.d) / 2, 0); m.box(.9, .25, .9, DARK, 0, -a.d + .1); m.ring(r + .06, .08, DARK, 0, .05, 0, Q);
    for (let y = 1.2; y < H - .5; y += 1.4) m.cyl(at(y) + .035, at(y) + .035, .1, IRON, 0, y); m.ball(at(H) + .07, BRASS, 0, H, 0);
    m.cyl(.62, .5, .08, DARK, 0, top).ring(.62, .035, DARK, 0, top + .06, 0, Q); for (const x of [-.25, .25]) m.box(.09, .12, 1.3, DARK, x, top - .1); m.box(1.7, .08, .1, DARK, 0, H * .86);
    for (const s of [-1, 1]) { // shrouds and ratlines run to the real rail
      const feet = [-.4, .2, .8, 1.4, 2].map(o => { const z = Physics.clamp(q.z - o, .1, h.L - .1), b = h.at(z); return [s * h.half(z, b.rail), b.rail, q.z - z]; }), head = [s * .3, top - .1, 0], P = (i, t) => feet[i].map((v, k) => Physics.lerp(v, head[k], t));
      feet.forEach(f => { m.line(1, [f, head]); m.line(1, [f, [f[0], f[1] - .7, f[2]]]); }); for (let t = .05; t < .93; t += .42 / (top - 1)) m.line(2, feet.map((_, i) => P(i, t)));
      m.line(1, [[s * .3, top, 0], [s * .85, H * .86, 0], [0, H * .97, 0]]); m.line(2, [feet[4], [0, H * .97, 0]]);
    }
    return m.done();
  }
  function yard(m, w, y, z = -.35) { m.add(new THREE.CylinderGeometry(.05, .11, w / 2, 12, 4), DARK, w / 4, y, z, 0, 0, -Q).add(new THREE.CylinderGeometry(.05, .11, w / 2, 12, 4), DARK, -w / 4, y, z, 0, 0, Q); }
  function square(q, h, taper) {
    const m = new Model(), w = q.w, nx = 14, ny = 9, P = (i, j) => { const u = i / nx * 2 - 1, v = j / ny; return [u * w / 2 * Physics.lerp(1, taper, v), .15 + (h - .3) * v + .22 * (1 - v) * (1 - u * u), -.35 - w * .15 * Math.cos(u * Q * .92) * Math.sin(Physics.lerp(.35, 1, 1 - v) * Math.PI * .72)]; };
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) m.quad(CLOTH, P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1));
    for (let i = 0; i <= nx; i++) m.line(i % nx ? 2 : 0, [...Array(ny + 1).keys()].map(j => P(i, j))); for (let j = 0; j <= ny; j++) m.line(j % ny ? j === 6 ? 1 : 2 : 0, [...Array(nx + 1).keys()].map(i => P(i, j)));
    for (let i = 1; i < nx; i++) { const p = P(i, 6); m.line(1, [p, [p[0], p[1] - .3, p[2] - .03]]); } yard(m, w * taper + .5, h - .1); for (const s of [-1, 1]) m.line(1, [[s * w * taper / 2, h - .1, -.35], [0, h + .5, 0]]).line(2, [P(s > 0 ? nx : 0, 0), [s * w * taper / 2, 0, -.2]]);
    return m.done();
  }
  function tri(m, a, b, c, belly) { // triangular sail with seams
    const n = 10, P = (i, j) => { const u = i / n, v = j / n, w = 1 - u - v, k = [0, 1, 2].map(t => a[t] * w + b[t] * u + c[t] * v); k[0] += belly * 27 * u * v * w * .5 + belly * u * w; return k; };
    for (let i = 0; i < n; i++) for (let j = 0; j < n - i; j++) { m.tri(CLOTH, P(i, j), P(i + 1, j), P(i, j + 1)); if (j < n - i - 1) m.tri(CLOTH, P(i + 1, j), P(i + 1, j + 1), P(i, j + 1)); }
    for (let i = 0; i < n; i++) m.line(i ? 2 : 0, [...Array(n - i + 1).keys()].map(j => P(i, j))).line(i ? 2 : 0, [...Array(n - i + 1).keys()].map(j => P(j, i))); m.line(0, [...Array(n + 1).keys()].map(i => P(i, n - i)));
  }
  const lateen = q => { const m = new Model(), k = q.w / 7, a = [.25, .1, -3.2 * k], b = [.25, 5.6 * k, 2.6 * k]; m.bar([.25, -.2, -3.5 * k], [.25, 5.9 * k, 2.9 * k], .09, DARK); tri(m, a, [.25, .3, 3.2 * k], b, .45); m.line(1, [[.25, .3, 3.2 * k], [0, -2.4, 3.4 * k]]); return m.done(); };
  const spritEnd = (h, q) => { const a = h.at(h.L), y = a.rail + .1, z = h.L + h.lean(h.L, a.rail); return { y, z, tip: [0, y + q.len * .4, z + q.len * .9] }; };
  function sprit(h, q) {
    const m = new Model(), e = spritEnd(h, q), Z = z => -(z - h.L / 2), base = [0, e.y - .75, Z(e.z - 1.7)], tip = [0, e.tip[1], Z(e.tip[2])], keel = [0, -h.at(h.L).d * .3, Z(h.L + h.lean(h.L, -h.at(h.L).d * .3) + .3)], mid = [0, (base[1] + tip[1]) / 2 + .3, (base[2] + tip[2]) / 2 - .4];
    m.bar(base, tip, .13, WOOD); m.bar(mid, [0, mid[1] - 1.5, mid[2]], .05, DARK); m.line(1, [tip, [0, mid[1] - 1.5, mid[2]], keel]); for (const s of [-1, 1]) m.line(1, [tip, [s * h.at(h.L - 1).w, h.at(h.L - 1).rail, Z(h.L - 1)]]); m.ring(.17, .04, IRON, ...mid).ball(.14, BRASS, ...tip); return m.done();
  }
  function rudder(h) {
    const m = new Model(), a = h.at(0), z = h.L / 2, s = new THREE.Shape([[0, -a.d - .25], [1.15, -a.d - .15], [1.05, -a.d * .55], [.55, -.25], [.45, .35], [0, .35]].map(p => new THREE.Vector2(...p)));
    m.add(new THREE.ExtrudeGeometry(s, { depth: .16, bevelEnabled: false }), WOOD, .08, 0, z + .08, 0, -Q, 0, 1, 1, 1, 0); for (let k = 0; k < 4; k++) { const y = -a.d + .2 + k * (a.d - .3) / 3; m.box(.24, .1, .75, IRON, 0, y, z + .3); } for (const x of [.25, .5, .75]) m.line(1, [[.09, -a.d - .2, z + .08 + x], [.09, -a.d * .5 - x * .3, z + .08 + x]]); m.box(.12, .12, 1.6, DARK, 0, .4, z - .5); return m.done();
  }

  /* ---------- fittings ---------- */
  const make = f => q => { const m = new Model(); f(m, q); return m.done(); };
  const wheel = make(m => {
    for (const z of [-.05, .55]) m.box(.16, 1.2, .16, DARK, 0, .6, z); m.box(.7, .08, 1, DARK, 0, .04, .25).cyl(.13, .13, .75, WOOD, 0, 1.12, .25, Q).ring(.52, .05, WOOD, 0, 1.12, .72).ring(.38, .03, WOOD, 0, 1.12, .72).cyl(.12, .12, .16, BRASS, 0, 1.12, .72, Q);
    for (let i = 0; i < 8; i++) { const a = i * Q / 2; m.bar([0, 1.12, .72], [Math.cos(a) * .74, 1.12 + Math.sin(a) * .74, .72], .025, WOOD); } m.box(.45, .85, .4, WOOD, 0, .43, -.7).lathe([[0, 0], [.18, 0], [.16, .12], [0, .2]], BRASS, 0, .85, -.7);
  });
  const hatch = make((m, q) => { const w = 2, l = q.len; for (const s of [-1, 1]) m.box(.14, .32, l, DARK, s * (w / 2 - .07), .16, 0, 0, 0, 0, 1, 1, 1, 0).box(w, .32, .14, DARK, 0, .16, s * (l / 2 - .07), 0, 0, 0, 1, 1, 1, 0); for (let x = -.75; x < .8; x += .25) m.box(.07, .07, l - .28, WOOD, x, .27); for (let z = -l / 2 + .3; z < l / 2 - .2; z += .25) m.box(w - .28, .07, .07, WOOD, 0, .28, z); });
  const capstan = make(m => { m.cyl(.55, .6, .1, DARK, 0, .05).lathe([[0, .1], [.42, .1], [.3, .3], [.26, .6], [.36, .85], [.44, .9], [.44, 1.08], [.2, 1.14], [0, 1.14]], WOOD); for (let i = 0; i < 8; i++) { const a = i * Q / 2; m.bar([Math.cos(a) * .35, .99, Math.sin(a) * .35], [Math.cos(a) * 1.2, .99, Math.sin(a) * 1.2], .035, PALE); m.box(.08, .55, .08, DARK, Math.cos(a) * .36, .5, Math.sin(a) * .36, 0, -a, 0); } });
  const stairs = make((m, q) => { const H = q.h, n = Math.round(H / .22), l = 2; for (let i = 0; i < n; i++) m.box(.86, .06, .3, PALE, 0, H * (i + 1) / n - .03, l / 2 - l * (i + .5) / n); for (const x of [-.46, .46]) { m.bar([x, .05, l / 2], [x, H, -l / 2], .06, DARK).bar([x, .95, l / 2], [x, H + .9, -l / 2], .035, DARK); for (const t of [0, .33, .67, 1]) m.bar([x, H * t, l / 2 - l * t], [x, H * t + .92, l / 2 - l * t], .025, PALE); } });
  const house = make((m, q) => { const w = 3, l = q.len, H = 2; m.box(w, H, l, WOOD, 0, H / 2, 0, 0, 0, 0, 1, 1, 1, 0); for (let y = .25; y < H; y += .25) m.line(2, [[-w / 2, y, -l / 2], [w / 2, y, -l / 2], [w / 2, y, l / 2], [-w / 2, y, l / 2]], true); const n = 8, P = (i, z) => { const u = i / n * 2 - 1; return [u * (w / 2 + .18), H + .32 * (1 - u * u), z]; }; for (const z of [-l / 2 - .15, l / 2 + .15]) m.line(0, [...Array(n + 1).keys()].map(i => P(i, z))); for (let i = 0; i <= n; i++) { m.line(i % n ? 2 : 0, [P(i, -l / 2 - .15), P(i, l / 2 + .15)]); if (i < n) m.quad(DARK, P(i, l / 2 + .15), P(i + 1, l / 2 + .15), P(i + 1, -l / 2 - .15), P(i, -l / 2 - .15)); }
    m.box(.8, 1.6, .08, DARK, 0, .8, l / 2, 0, 0, 0, 1, 1, 1, 0); for (const s of [-1, 1]) for (let z = -l / 2 + .75; z < l / 2 - .4; z += 1) m.box(.08, .6, .6, GLASS, s * w / 2, 1.2, z, 0, 0, 0, 1, 1, 1, 0).box(.1, .6, .04, DARK, s * w / 2, 1.2, z).box(.1, .04, .6, DARK, s * w / 2, 1.2, z); for (const x of [-.95, .95]) m.box(.6, .6, .08, GLASS, x, 1.2, l / 2, 0, 0, 0, 1, 1, 1, 0); });
  const boat = make(m => { const n = 16, l = 4, Hw = t => .78 * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(t * 2 - .85) / 1.15, 2.6)), .7) + .01, P = (i, j, s) => { const t = i / n, v = j / 6; return [s * Hw(t) * Math.pow(v, .5), .28 + .1 * Math.pow(t * 2 - 1, 2) + v * (.6 + .2 * Math.pow(t * 2 - 1, 2)), l / 2 - l * t]; };
    for (const s of [-1, 1]) { for (let i = 0; i < n; i++) for (let j = 0; j < 6; j++) m.quad(j === 5 ? DARK : PALE, P(i, j, s), P(i + 1, j, s), P(i + 1, j + 1, s), P(i, j + 1, s)); for (let j = 0; j <= 6; j++) m.line(j === 6 || !j ? 0 : 2, [...Array(n + 1).keys()].map(i => P(i, j, s))); for (let i = 0; i <= n; i++) m.line(i ? 1 : 0, [...Array(7).keys()].map(j => P(i, j, s))); }
    for (const i of [4, 8, 12]) { const w = Math.abs(P(i, 5, 1)[0]); m.box(w * 2, .06, .28, WOOD, 0, .72, P(i, 5, 1)[2]); } for (const z of [-1.1, 1.1]) m.box(1.3, .2, .22, DARK, 0, .12, z).box(.12, .4, .22, DARK, -.55, .3, z).box(.12, .4, .22, DARK, .55, .3, z); });
  const anchor = make(m => { m.box(.2, .2, 1.8, DARK, 0, 1.15, -.3).box(.2, 1.1, .2, DARK, 0, .55, .4).line(1, [[0, 1.05, -1.05], [0, .85, -1.05]]).ring(.14, .035, IRON, 0, .75, -1.05).bar([0, .65, -1.05], [0, -.75, -1.05], .055, IRON).bar([-.55, .5, -1.05], [.55, .5, -1.05], .06, WOOD); m.add(new THREE.TorusGeometry(.5, .06, 8, 18, Math.PI), IRON, 0, -.3, -1.05, 0, 0, Math.PI); for (const s of [-1, 1]) m.add(new THREE.ConeGeometry(.14, .32, 4), IRON, s * .5, -.2, -1.05); });
  const ballast = make(m => { for (let y = 0; y < 2; y++) for (let i = 0; i < 5; i++) y ? m.box(1.9, .24, .32, IRON, 0, .4, -.8 + i * .4) : m.box(.32, .24, 1.9, IRON, -.8 + i * .4, .13); });
  const casks = make(m => { for (const [x, y] of [[-.5, .48], [.5, .48], [0, 1.33]]) { m.lathe([[0, 0], [.36, 0], [.45, .35], [.47, .65], [.45, .95], [.36, 1.3], [0, 1.3]], WOOD, x, y, .65, -Q); for (const z of [.4, 0, -.4]) m.ring(.465, .02, IRON, x, y, z); } for (const z of [-.45, .45]) m.box(2, .1, .12, DARK, 0, .04, z); });

  const PIECES = {
    quarter: { name: 'Raised deck', g: 'Decks', kind: 'deck', len: 4, h: 2, opts: { len: ['Length', 2, 9, .5], h: ['Height', 1, 2.6, .1] }, note: 'Cabin below, deck on top' },
    half:    { name: 'Half deck', g: 'Decks', kind: 'deck', len: 3, h: 1, opts: { len: ['Length', 2, 9, .5], h: ['Height', .6, 2.6, .1] }, note: 'A low step up' },
    house:   { name: 'Deckhouse', g: 'Decks', kind: 'item', w: 3, len: 3, hgt: 2.3, m: 3.2, opts: { len: ['Length', 2, 5, .5] }, build: house, note: 'Free-standing cabin' },
    stairs:  { name: 'Companionway', g: 'Decks', kind: 'item', w: 1, len: 2, h: 2, m: .3, step: true, opts: { h: ['Height', .6, 2.6, .1] }, build: stairs, note: 'Steps between decks' },
    hatch:   { name: 'Grated hatch', g: 'Decks', kind: 'item', w: 2, len: 2, m: .4, opts: { len: ['Length', 1.5, 3.5, .5] }, build: hatch, note: 'Light and air below' },
    mast:    { name: 'Mast', g: 'Masts', kind: 'mast', h: 13, opts: { h: ['Height', 7, 19, .5] }, note: 'With shrouds and ratlines' },
    sprit:   { name: 'Bowsprit', g: 'Masts', kind: 'sprit', len: 5, m: .8, opts: { len: ['Length', 3, 8, .5] }, note: 'Snaps to the bow' },
    course:  { name: 'Main course', g: 'Sails', kind: 'top', w: 7, slot: 4.4, cloth: 26, opts: { w: ['Width', 4, 10, .5] }, build: q => square(q, 4.1, .96), note: 'The big lowest sail' },
    topsail: { name: 'Topsail', g: 'Sails', kind: 'top', w: 6, slot: 3.5, cloth: 17, opts: { w: ['Width', 3, 9, .5] }, build: q => square(q, 3.2, .8), note: 'Goes above the course' },
    gallant: { name: 'Topgallant', g: 'Sails', kind: 'top', w: 4.4, slot: 2.5, cloth: 9, opts: { w: ['Width', 2.5, 7, .5] }, build: q => square(q, 2.2, .78), note: 'Small and high' },
    lateen:  { name: 'Lateen sail', g: 'Sails', kind: 'top', w: 7, slot: 6.2, cloth: 16, opts: { w: ['Size', 5, 9, .5] }, build: lateen, note: 'Triangle, sails close to wind' },
    jib:     { name: 'Jib', g: 'Sails', kind: 'jib', cloth: 10, m: .3, note: 'Needs a bowsprit and a mast' },
    cannon:  { name: 'Deck cannon', g: 'Fittings', kind: 'item', w: 1, len: 2.2, m: 2.4, fire: 1, side: true, build: make(barrel), note: 'Points at the nearest side' },
    wheel:   { name: 'Helm', g: 'Fittings', kind: 'item', w: 1.5, len: 2, m: .5, helm: true, build: wheel, note: 'Wheel and compass' },
    rudder:  { name: 'Rudder', g: 'Fittings', kind: 'rudder', m: .9, rudder: true, note: 'Snaps to the stern' },
    capstan: { name: 'Capstan', g: 'Fittings', kind: 'item', w: 2, len: 2, m: 1, build: capstan, note: 'Hauls the anchor' },
    anchor:  { name: 'Anchor and davit', g: 'Fittings', kind: 'item', w: 1, len: 1, m: 1.4, side: true, build: anchor, note: 'Hangs over the side' },
    boat:    { name: 'Longboat', g: 'Fittings', kind: 'item', w: 1.6, len: 4, m: .9, build: boat, note: 'On chocks' },
    ballast: { name: 'Iron ballast', g: 'Hold', kind: 'low', w: 2, len: 2, hgt: .55, m: 8, build: ballast, note: 'Low weight, keeps you upright' },
    casks:   { name: 'Water casks', g: 'Hold', kind: 'low', w: 2, len: 1.5, hgt: 1.8, m: 3, build: casks, note: 'Stores for the voyage' }
  };
  function jib(h, a, foot) { const m = new Model(), Z = z => -(z - h.L / 2); tri(m, [0, foot[1], Z(foot[2])], [0, h.at(Math.min(h.L - 1, a.z + 2)).rail + 1, Z(a.z + 1.2)], [0, a.h * .72, Z(a.z + .3)], .5); m.line(1, [[0, foot[1], Z(foot[2])], [0, a.h * .78, Z(a.z)]]); return m.done(); }
  const massOf = (q, h) => { const d = PIECES[q.t]; if (d.kind === 'deck') return .5 + q.len * h.at(q.z).w * 2 * (.09 + q.h * .05); if (d.kind === 'mast') return .5 + q.h * q.h * .016; if (d.kind === 'top') return .25 + d.cloth * (q.w / d.w) * .016; return d.m * (d.opts?.len && d.kind === 'item' ? q.len / d.len : 1); };
  const clothOf = q => (PIECES[q.t].cloth || 0) * (q.w && PIECES[q.t].w ? q.w / PIECES[q.t].w : 1);
  return { PIECES, section, deck, mast, sprit, spritEnd, rudder, jib, massOf, clothOf };
})();
