/* Ship rules and buoyancy. No drawing code, so this file can be ported to the game engine as is.
   Units: metres and tonnes. Ship space: x = starboard, y = up (0 = deck), z = towards the stern.
   Along the ship, designs use distance from the stern; ship space puts z = 0 at the middle. */
const Physics = (() => {
  const G = 9.81, RHO = 1.025;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t;

  /* Hull sections, joined stern to bow. len/w/d are metres; full: 0.15 = boxy bottom, 0.7 = sharp V. */
  const SECTIONS = {
    transom: { name: 'Transom stern', end: 'stern', len: 3, w: 6, d: 2.2, full: .36, rail: 1.3, note: 'Flat, simple back' },
    round:   { name: 'Round stern', end: 'stern', len: 3, w: 6, d: 2.2, full: .4, rail: 1.2, note: 'Tapers in, less drag' },
    gallery: { name: 'Gallery stern', end: 'stern', len: 4, w: 7.5, d: 3, full: .3, rail: 2.1, note: 'Tall, with cabin windows' },
    mid:     { name: 'Midship frame', len: 3, w: 6, d: 2.2, full: .33, rail: 1, note: 'The standard section' },
    gun:     { name: 'Gun section', len: 3, w: 7, d: 2.8, full: .28, rail: 1.1, extra: 5, fire: 4, note: 'Two gun ports a side' },
    cargo:   { name: 'Cargo section', len: 3, w: 7.5, d: 3.2, full: .18, rail: 1, note: 'Boxy, floats the most' },
    vee:     { name: 'Racing section', len: 3, w: 5, d: 2.4, full: .62, rail: .8, note: 'Sharp V, fast but tender' },
    sharp:   { name: 'Clipper bow', end: 'bow', len: 4.5, w: 6, d: 2.2, full: .42, rail: 1.5, note: 'Long and raked' },
    bluff:   { name: 'Bluff bow', end: 'bow', len: 3.5, w: 7, d: 2.8, full: .33, rail: 1.7, note: 'Round and roomy' },
    ram:     { name: 'Ram bow', end: 'bow', len: 4.5, w: 6, d: 2.4, full: .4, rail: 1.4, extra: 2.5, note: 'Iron beak at the waterline' }
  };
  const TAPER = {
    transom: u => lerp(.8, 1, Math.sin(u * Math.PI / 2)), gallery: u => lerp(.84, 1, Math.sin(u * Math.PI / 2)),
    round: u => lerp(.3, 1, Math.pow(1 - Math.pow(1 - u, 2.4), .6)),
    sharp: u => Math.pow(1 - Math.pow(u, 1.9), .95), bluff: u => Math.pow(1 - Math.pow(u, 3), .6), ram: u => Math.pow(1 - Math.pow(u, 2.1), .9)
  };
  const RISE = { transom: .3, gallery: .25, round: .35, sharp: .55, bluff: .35, ram: .12 }, RAKE = { sharp: 1.5, bluff: .6, ram: -.3, gallery: -1, transom: -.35, round: -.2 };

  /* sections: [{k, len, w, d, full}] from stern to bow -> smooth hull */
  function makeHull(sections) {
    const secs = []; let L = 0;
    for (const s of sections) { secs.push({ ...s, def: SECTIONS[s.k], z0: L, z1: L + s.len }); L += s.len; }
    const mix = (get, z) => { // each section holds its own size at its middle and eases into its neighbours
      if (!secs.length) return 0; const mids = secs.map(s => [(s.z0 + s.z1) / 2, get(s)]);
      if (z <= mids[0][0]) return mids[0][1];
      for (let i = 1; i < mids.length; i++) if (z <= mids[i][0]) { const t = (z - mids[i - 1][0]) / (mids[i][0] - mids[i - 1][0]); return lerp(mids[i - 1][1], mids[i][1], (1 - Math.cos(t * Math.PI)) / 2); }
      return mids[mids.length - 1][1];
    };
    const first = secs[0], last = secs[secs.length - 1], H = { secs, L, stern: first?.def.end === 'stern', bow: last?.def.end === 'bow' };
    H.closed = H.stern && H.bow;
    const uS = z => H.stern && z < first.z1 ? clamp(z / first.len, 0, 1) : 1, uB = z => H.bow && z > last.z0 ? clamp((z - last.z0) / last.len, 0, 1) : 0;
    const memo = new Map();
    H.at = z => { // half width at the deck, keel depth, fullness, rail height
      const key = Math.round(z * 1000); let r = memo.get(key); if (r) return r;
      const s = uS(z), b = uB(z); let w = mix(q => q.w, z) / 2, d = mix(q => q.d, z);
      if (s < 1) { w *= TAPER[first.k](s); d *= 1 - RISE[first.k] * Math.pow(1 - s, 2); }
      if (b > 0) { w = Math.max(.07, w * TAPER[last.k](b)); d *= 1 - RISE[last.k] * Math.pow(b, 2.2); }
      r = { w, d, p: mix(q => q.full, z), rail: mix(q => q.def.rail, z) + .3 * b * b + .15 * (1 - s) }; memo.set(key, r); return r;
    };
    H.half = (z, y) => { const a = H.at(z); return y >= 0 ? a.w * (1 - .045 * y) : y <= -a.d ? 0 : a.w * Math.pow((y + a.d) / a.d, a.p); };
    /* the stem and stern lean: how far a point is pushed along the ship */
    H.lean = (z, y) => { const a = H.at(z), v = clamp((y + a.d) / (a.d + a.rail), 0, 1.3), s = uS(z), b = uB(z); return (b > 0 ? RAKE[last.k] * b * b * v : 0) + (s < 1 ? RAKE[first.k] * (1 - s) * (1 - s) * v : 0); };
    H.beam = Math.max(0, ...secs.map(s => s.w)); H.depth = Math.max(0, ...secs.map(s => s.d));
    H.mass = 0; let my = 0, vox = null;
    for (const s of secs) { const m = s.len * (s.w + 2 * s.d) * .17 + (s.def.extra || 0); H.mass += m; my -= m * s.d * .5; }
    H.cy = H.mass ? my / H.mass : 0;
    H.voxels = () => {
      if (vox) return vox; const s = .5, out = []; let v = 0, zs = 0;
      for (let z = s / 2; z < L; z += s) { const a = H.at(z), n = 6, sy = a.d / n; for (let j = 0; j < n; j++) { const y = -a.d + sy * (j + .5), hw = H.half(z, y); for (let x = s / 2; x < hw + s; x += s) { const c = clamp((hw - x) / s + .5, 0, 1) * s * s * sy; if (c > 0) { out.push(x, y, -(z - L / 2), c, -x, y, -(z - L / 2), c); v += 2 * c; zs -= 2 * c * (z - L / 2); } } } }
      H.cz = v ? zs / v : 0; H.vol = v; return vox = out;
    };
    H.voxels(); return H;
  }

  /* loads: [{x,y,z,m}] centre and weight of each piece, in ship space */
  function body(h, loads) {
    let m = h.mass, x = 0, y = m * h.cy, z = m * h.cz;
    for (const p of loads) { m += p.m; x += p.m * p.x; y += p.m * p.y; z += p.m * p.z; }
    const cg = { x: x / m, y: y / m, z: z / m };
    let ir = h.mass * h.beam * h.beam / 9, ip = h.mass * h.L * h.L / 14;
    for (const p of [{ x: 0, y: h.cy, z: h.cz, m: h.mass }, ...loads]) {
      const dx = p.x - cg.x, dy = p.y - cg.y, dz = p.z - cg.z;
      ir += p.m * (dx * dx + dy * dy); ip += p.m * (dz * dz + dy * dy);
    }
    return { h, m, cg, ir: ir * 1.3, ip: ip * 1.3, vox: h.voxels(), max: h.vol * RHO };
  }

  /* pose: {y (height of the weight centre above the sea), roll, pitch, vy, vr, vp}. Positive roll lifts starboard. */
  function forces(b, pose, wave) {
    const cr = Math.cos(pose.roll), sr = Math.sin(pose.roll), cp = Math.cos(pose.pitch), sp = Math.sin(pose.pitch), v = b.vox, cg = b.cg;
    let F = 0, R = 0, P = 0;
    for (let i = 0; i < v.length; i += 4) {
      const x = v[i] - cg.x, y0 = v[i + 1] - cg.y, z0 = v[i + 2] - cg.z;
      const y1 = y0 * cp - z0 * sp, wz = y0 * sp + z0 * cp, wx = x * cr - y1 * sr, wy = x * sr + y1 * cr + pose.y;
      const sub = ((wave ? wave(wx, wz) : 0) - wy) * 2 + .5;
      if (sub <= 0) continue;
      const f = (sub >= 1 ? 1 : sub) * v[i + 3] * RHO * G;
      F += f; R += wx * f; P -= wz * f * cr;
    }
    return { F, R, P };
  }
  function step(b, pose, dt, wave, damp) {
    const f = forces(b, pose, wave), d = damp || 0;
    pose.vy = (pose.vy + (f.F / b.m - G) / 1.3 * dt) * Math.exp(-(1.4 + d) * dt);
    pose.vr = (pose.vr + f.R / b.ir * dt) * Math.exp(-(.7 + d) * dt);
    pose.vp = (pose.vp + f.P / b.ip * dt) * Math.exp(-(.8 + d) * dt);
    pose.y += pose.vy * dt; pose.roll += pose.vr * dt; pose.pitch = clamp(pose.pitch + pose.vp * dt, -1.4, 1.4);
    if (pose.y < -14) { pose.y = -14; pose.vy = 0; }
  }
  const newPose = b => ({ y: b.cg.y + b.h.depth * .5, roll: 0, pitch: 0, vy: 0, vr: 0, vp: 0 });
  /* height above the sea of a ship-space point */
  function heightOf(b, pose, x, y, z) {
    const y0 = y - b.cg.y, z0 = z - b.cg.z, y1 = y0 * Math.cos(pose.pitch) - z0 * Math.sin(pose.pitch);
    return (x - b.cg.x) * Math.sin(pose.roll) + y1 * Math.cos(pose.roll) + pose.y;
  }

  /* Let the ship come to rest on flat water and measure it. */
  function settle(b) {
    const pose = newPose(b); pose.roll = .01;
    for (let i = 0; i < 700; i++) {
      step(b, pose, 1 / 40, null, 1.6);
      if (i > 60 && Math.abs(pose.vy) + Math.abs(pose.vr) + Math.abs(pose.vp) < .0008) break;
    }
    const h = b.h; let freeboard = 99;
    for (let i = 0; i <= 8; i++) for (const s of [-1, 1]) { const z = h.L * i / 8; freeboard = Math.min(freeboard, heightOf(b, pose, s * h.at(z).w, 0, -(z - h.L / 2))); }
    const sunk = b.m >= b.max * .995, over = Math.abs(pose.roll) > 1.05;
    return { pose, heel: -pose.roll * 180 / Math.PI, trim: -pose.pitch * 180 / Math.PI, freeboard, sunk, over, tip: sunk || over ? 0 : tipAngle(b, pose) };
  }
  /* Push the ship over by hand, towards its weak side: at what lean does it stop pushing back? */
  function tipAngle(b, rest) {
    const dir = rest.roll > 0 ? 1 : -1;
    for (let deg = Math.ceil(Math.abs(rest.roll) * 57.3 / 4) * 4 + 4; deg <= 90; deg += 4) {
      const pose = { roll: dir * deg / 57.3, pitch: rest.pitch, y: 0 };
      let lo = -8, hi = 14;
      for (let i = 0; i < 12; i++) { pose.y = (lo + hi) / 2; forces(b, pose).F > b.m * G ? lo = pose.y : hi = pose.y; }
      if (forces(b, pose).R * dir >= 0) return deg;
    }
    return 90;
  }

  const SEAS = { calm: [.06, 1], storm: [.96, 1.2] };
  function waveHeight(x, z, t, amp, rate) {
    const q = t * rate;
    return amp * (.62 * Math.sin(x * .33 + z * .12 + q * 1.35) + .3 * Math.sin(-x * .16 + z * .36 + q * 1.8 + 1) + .14 * Math.sin(x * .7 - z * .5 + q * 2.6));
  }
  return { SECTIONS, SEAS, clamp, lerp, makeHull, body, step, settle, newPose, heightOf, waveHeight };
})();
if (typeof module !== 'undefined') module.exports = Physics;
