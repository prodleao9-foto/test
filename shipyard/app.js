/* The blueprint screen: snapping pieces together, drawing them, balance, saving. */
{
const $ = id => document.getElementById(id), P = Physics, { PIECES, massOf, clothOf } = Kit, SECS = P.SECTIONS, clamp = P.clamp, DEG = 180 / Math.PI;
const still = matchMedia('(prefers-reduced-motion:reduce)').matches, narrow = matchMedia('(max-width:900px)');
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`), clone = o => JSON.parse(JSON.stringify(o));
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } } };
let toastT; const toast = t => { $('toast').textContent = t; $('toast').classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => $('toast').classList.remove('on'), 2600); };

/* ---------- design data ----------
   hull: [{id, k: section type, len, w, d, full}] stern to bow.  parts: [{t, x: from the centre line, z: from the stern, r: quarter turns, + its slider values}] */
const SOPTS = { len: ['Length', 2, 8, .5], w: ['Width', 3, 12, .25], d: ['Depth', 1.2, 5, .1], full: ['Hull shape', .12, .75, .01] };
let uid = 1; const sec = (k, o = {}) => { const s = SECS[k]; return { id: uid++, k, len: s.len, w: s.w, d: s.d, full: s.full, ...o }; };
const part = (t, z = 0, x = 0, r = 0, o = {}) => { const d = PIECES[t], q = { t, x, z, r }; for (const k of ['len', 'h', 'w']) if (d.opts?.[k]) q[k] = d[k]; return { ...q, ...o }; };
const rig = (z, h, ...sails) => [part('mast', z, 0, 0, { h }), ...sails.map(([t, w]) => part(t, z, 0, 0, { w }))];
const PRESETS = [
  { name: 'Black Petrel', label: 'Brig', hull: () => [sec('gallery', { w: 6.5, d: 2.7 }), sec('mid', { w: 6.9, d: 2.7 }), sec('gun', { w: 7, d: 2.8 }), sec('gun', { w: 7, d: 2.8 }), sec('sharp', { w: 6.6, d: 2.6, len: 5.5 })], parts: () => [part('rudder'), part('quarter', 2.5, 0, 0, { len: 5 }), part('sprit'), ...rig(6.5, 14, ['course', 6.5], ['topsail', 5.5], ['gallant', 4]), ...rig(13, 13, ['course', 6], ['topsail', 5]), part('jib'), part('wheel', 3.5), part('stairs', 6, -2), part('hatch', 9.5), part('cannon', 8.8, -2.2, 3), part('cannon', 8.8, 2.2, 1), part('cannon', 11, -2.2, 3), part('cannon', 11, 2.2, 1), part('ballast', 6), part('ballast', 9), part('casks', 11.5)] },
  { name: 'Quick Tern', label: 'Cutter', hull: () => [sec('transom', { w: 4.6 }), sec('vee', { w: 5 }), sec('mid', { w: 5 }), sec('sharp', { w: 4.8 })], parts: () => [part('rudder'), part('sprit'), ...rig(6.5, 11, ['lateen', 8]), part('jib'), part('wheel', 1.5), part('hatch', 4), part('ballast', 5.5)] },
  { name: 'Iron Duchess', label: 'Galleon', hull: () => [sec('gallery', { w: 8, d: 3.2, len: 5 }), sec('cargo', { w: 8.6, d: 3.4 }), sec('gun', { w: 8.6, d: 3.4 }), sec('gun', { w: 8.6, d: 3.4 }), sec('gun', { w: 8.4, d: 3.3 }), sec('bluff', { w: 8, d: 3, len: 4.5 })], parts: () => [part('rudder'), part('quarter', 3.5, 0, 0, { len: 7 }), part('quarter', 2, 0, 0, { len: 4, h: 1.8 }), part('half', 19.5, 0, 0, { len: 3, h: 1.4 }), part('sprit', 0, 0, 0, { len: 6 }), ...rig(4.5, 12, ['lateen', 6]), ...rig(10, 17, ['course', 8], ['topsail', 7], ['gallant', 5]), ...rig(16, 15.5, ['course', 7.5], ['topsail', 6.5]), part('jib'), part('wheel', 5.8), part('stairs', 8, -2.5), part('hatch', 13), part('capstan', 7.9, 1.5), part('boat', 12.9, 2.2), part('cannon', 12, -3, 3), part('ballast', 7), part('ballast', 10), part('ballast', 13), part('casks', 15.5)] },
  { name: 'New ship', label: 'Empty slipway', hull: () => [], parts: () => [] }
];
const num = (v, [, a, b], d) => Number.isFinite(+v) ? clamp(+v, a, b) : d;
function clean(s) { // pasted and stored designs pass through here
  const out = { name: String(s?.name ?? 'New ship').slice(0, 28), hull: [], parts: [] };
  for (const q of (Array.isArray(s?.hull) ? s.hull : []).slice(0, 14)) if (Object.hasOwn(SECS, q?.k)) { const o = {}; for (const k in SOPTS) o[k] = num(q[k], SOPTS[k], SECS[q.k][k]); out.hull.push(sec(q.k, o)); }
  out.hull = out.hull.filter((q, i, a) => !SECS[q.k].end || SECS[q.k].end === 'stern' && i === 0 || SECS[q.k].end === 'bow' && i === a.length - 1);
  for (const q of (Array.isArray(s?.parts) ? s.parts : []).slice(0, 150)) if (Object.hasOwn(PIECES, q?.t)) { const o = {}; for (const k in PIECES[q.t].opts || {}) o[k] = num(q[k], PIECES[q.t].opts[k], PIECES[q.t][k]); out.parts.push(part(q.t, num(q.z, [0, 0, 120], 0), num(q.x, [0, -8, 8], 0), Math.round(num(q.r, [0, 0, 3], 0)), o)); }
  return out;
}
const preset = p => clean({ name: p.name, hull: p.hull(), parts: p.parts() });
let S = clean(store.get('shipyard2.current', null) || preset(PRESETS[0])), past = [], future = [], sel = null, drag = null, group = 'Hull', view = '3d', look = 'frame', sea = 'dock', tour = null; // tour: {i: step, shaped, tested} while the guide runs
let hull, plan, body, rest, framed = '', sliding = false;

/* ---------- where each piece rests ---------- */
const footprint = q => { const d = PIECES[q.t], w = q.w ?? d.w ?? 1, l = q.len ?? d.len ?? 1; return q.r % 2 ? [l, w] : [w, l]; };
const topAt = (pl, z) => pl.decks.reduce((y, d) => z > d.z0 + .01 && z < d.z1 - .01 ? Math.max(y, d.y + d.q.h) : y, 0);
const hits = (a, b) => Math.abs(a.q.x - b.q.x) < (a.w + b.w) / 2 - .12 && Math.abs(a.q.z - b.q.z) < (a.l + b.l) / 2 - .12;
function settlePiece(q, pl, h) { // -> {y,...} or {why}
  const d = PIECES[q.t], L = h.L; if (!L) return { why: 'Lay down a hull section first' };
  if (d.kind === 'rudder') return !h.stern ? { why: 'Add a stern first' } : pl.rudder ? { why: 'It already has a rudder' } : { y: 0 };
  if (d.kind === 'sprit') return !h.bow ? { why: 'Add a bow first' } : pl.sprit ? { why: 'It already has a bowsprit' } : { y: 0 };
  if (d.kind === 'deck') {
    const z0 = q.z - q.len / 2, z1 = q.z + q.len / 2; if (z0 < -.01 || z1 > L + .01) return { why: 'Longer than the hull here' };
    if (Math.min(h.at(z0 + .05).w, h.at(z1 - .05).w) < .9) return { why: 'The hull is too narrow here' };
    const under = pl.decks.filter(o => z0 < o.z1 - .01 && o.z0 < z1 - .01); if (!under.length) return { y: 0, z0, z1 };
    const top = under.reduce((a, b) => b.y > a.y ? b : a); if (z0 < top.z0 - .01 || z1 > top.z1 + .01) return { why: 'Keep it inside the deck below' };
    return top.y + top.q.h > 5 ? { why: 'That is high enough' } : { y: top.y + top.q.h, z0, z1 };
  }
  if (d.kind === 'mast') return q.z < .8 || q.z > L - .8 ? { why: 'Too close to the end' } : h.at(q.z).w < .9 ? { why: 'The hull is too narrow here' } : pl.masts.some(m => Math.abs(m.q.z - q.z) < 2) ? { why: 'Too close to another mast' } : { y: 0 };
  if (d.kind === 'top') {
    const m = pl.masts.find(m => Math.abs(m.q.z - q.z) < .1); if (!m) return { why: 'Sails go on a mast' };
    if (d.build && q.t === 'lateen' ? m.used : m.lateen) return { why: 'That mast already has a sail' };
    const y = topAt(pl, q.z) + 2.3 + m.used; if (y + d.slot > m.q.h + .3) return { why: 'No room left. Make the mast taller' }; return { y, mast: m };
  }
  if (d.kind === 'jib') return !pl.sprit ? { why: 'Add a bowsprit first' } : !pl.masts.length ? { why: 'Add a mast first' } : pl.jib ? { why: 'It already has a jib' } : { y: 0 };
  const [w, l] = footprint(q), z0 = q.z - l / 2, z1 = q.z + l / 2, me = { q, w, l }; if (z0 < .05 || z1 > L - .05) return { why: 'That is off the ship' };
  if (d.kind === 'low') {
    const y = -Math.min(...[z0, q.z, z1].map(z => h.at(z).d)) + .25; if ([z0, z1].some(z => Math.abs(q.x) + w / 2 > h.half(z, y + .45) + .2)) return { why: 'The hold is too narrow here' };
    return y + d.hgt > -.1 ? { why: 'The hull is too shallow here' } : pl.low.some(o => hits(me, o)) ? { why: 'That space is taken' } : { y, w, l };
  }
  const tops = [z0 + .15, q.z, z1 - .15].map(z => topAt(pl, z)), y = tops[1]; if (tops.some(t => Math.abs(t - y) > .01)) return { why: 'Half on, half off a raised deck' };
  if ([z0, z1].some(z => Math.abs(q.x) + w / 2 > h.half(z, y) + (d.side ? .45 : .02))) return { why: 'Too close to the edge' };
  if (pl.masts.some(m => Math.abs(q.x) < w / 2 + .2 && Math.abs(m.q.z - q.z) < l / 2 + .2)) return { why: 'A mast is in the way' };
  return pl.items.some(o => Math.abs(o.y - y) < .5 && hits(me, o)) ? { why: 'That space is taken' } : { y, w, l };
}
const ORDER = { deck: 0, mast: 1, sprit: 2, rudder: 2, top: 3, jib: 4, low: 5, item: 6 };
function plot(parts, h) {
  const pl = { decks: [], masts: [], items: [], low: [], all: [], lost: [] };
  [...parts].map((q, i) => [q, i]).sort((a, b) => ORDER[PIECES[a[0].t].kind] - ORDER[PIECES[b[0].t].kind] || a[1] - b[1]).forEach(([q]) => {
    const k = PIECES[q.t].kind, r = settlePiece(q, pl, h); if (r.why) return pl.lost.push(q); const o = { q, k, ...r };
    if (k === 'deck') pl.decks.push(o); if (k === 'mast') { o.used = 0; pl.masts.push(o); } if (k === 'top') { o.mast.used += PIECES[q.t].slot - .25; if (q.t === 'lateen') o.mast.lateen = true; } if (k === 'item') pl.items.push(o); if (k === 'low') pl.low.push(o); if (k === 'sprit' || k === 'rudder' || k === 'jib') pl[k] = o; pl.all.push(o);
  }); return pl;
}
function snap(q, x, z, pl, h) { // pull a piece to where it belongs
  const d = PIECES[q.t], half = v => Math.round(v * 2) / 2, c = d.kind; q.x = 0; z = clamp(z, 0, h.L); x = clamp(x, -h.beam / 2, h.beam / 2);
  if (c === 'deck') q.z = clamp(half(z - q.len / 2), 0, Math.max(0, h.L - q.len)) + q.len / 2;
  else if (c === 'mast') q.z = half(z);
  else if (c === 'top') { const m = [...pl.masts].sort((a, b) => Math.abs(a.q.z - z) - Math.abs(b.q.z - z))[0]; q.z = m ? m.q.z : z; }
  else if (c === 'item' || c === 'low') {
    q.z = half(z); q.x = Math.abs(x) < .3 ? 0 : half(x);
    if (d.side) { if (!drag?.turned) q.r = x < 0 ? 3 : 1; const w = footprint(q)[0]; if (q.r % 2) { const y = topAt(pl, q.z), edge = Math.floor((h.half(clamp(q.z, 0, h.L), y) + .35 - w / 2) * 4) / 4; if (Math.abs(x) > edge - 1) q.x = Math.sign(x || 1) * Math.max(0, edge); } } // run out to the rail
  }
  return q;
}
function loads(pl, h) {
  return pl.all.map(o => { const d = PIECES[o.q.t], k = o.k, e = k === 'jib' || k === 'sprit' ? h.L - 1 : k === 'rudder' ? 0 : o.q.z, y = k === 'deck' ? o.q.h * .8 : k === 'mast' ? o.q.h * .4 : k === 'top' ? d.slot * .5 : k === 'jib' ? 4 : k === 'sprit' ? 1.8 : k === 'rudder' ? -1.2 : k === 'low' ? d.hgt / 2 : .55; return { x: o.q.x, y: o.y + y, z: -(e - h.L / 2), m: massOf(o.q, h) }; });
}

/* ---------- editing ---------- */
const snapshot = () => JSON.stringify(S);
function change(fn) { past.push(snapshot()); if (past.length > 100) past.shift(); future = []; fn(); refresh(); }
function travel(a, b) { if (!a.length) return; b.push(snapshot()); S = JSON.parse(a.pop()); sel = null; refresh(); }
function refresh() {
  hull = P.makeHull(S.hull); plan = plot(S.parts, hull); const n = plan.lost.length;
  if (n) { S.parts = S.parts.filter(q => !plan.lost.includes(q)); toast(n === 1 ? `Removed ${PIECES[plan.lost[0].t].name.toLowerCase()}: it no longer fits` : `Removed ${n} pieces that no longer fit`); }
  if (sel && !S.parts.includes(sel) && !S.hull.includes(sel)) sel = null;
  const old = body; body = hull.L ? P.body(hull, loads(plan, hull)) : null; rest = body && P.settle(body);
  if (body) { if (!pose || !old || Math.abs(pose.roll) > 1.1) pose = { ...(rest.over || rest.sunk ? P.newPose(body) : rest.pose), vy: 0, vr: .01, vp: 0 }; else pose.y += body.cg.y - old.cg.y; } else pose = null;
  build(); store.set('shipyard2.current', S); ui();
  const size = [hull.L, hull.beam, plan.sprit?.q.len, ...plan.masts.map(m => m.q.h)].join(); if (framed && size !== framed && !sliding) setView(view, true); framed = size;
}
/* keep fittings on the section they stand on when the hull changes */
function rehull(next) {
  const old = P.makeHull(S.hull).secs, now = P.makeHull(next).secs;
  for (const q of S.parts) { const a = old.find(s => q.z <= s.z1 + .001) || old[old.length - 1]; if (!a) continue; const b = now.find(s => s.id === a.id); if (b) q.z = Math.round((b.z0 + (q.z - a.z0) * b.len / a.len) * 4) / 4; else if (now.length && a === old[old.length - 1]) q.z = Math.round((now[now.length - 1].z1 - (a.z1 - q.z)) * 4) / 4; }
  const decks = S.parts.filter(q => PIECES[q.t].kind === 'deck'), L = now.length ? now[now.length - 1].z1 : 0; for (const q of decks) q.z = clamp(q.z, q.len / 2, Math.max(q.len / 2, L - q.len / 2)); S.hull = next;
}
function withSection(list, s, z) { // where would this section go?
  const end = SECS[s.k].end, a = list.filter(q => !end || SECS[q.k].end !== end); if (end === 'stern') return [s, ...a]; if (end === 'bow') return [...a, s];
  let L = 0, i = 0; for (const q of a) { if (z > L + q.len / 2) i++; L += q.len; } if (SECS[a[0]?.k]?.end === 'stern') i = Math.max(1, i); if (SECS[a[a.length - 1]?.k]?.end === 'bow') i = Math.min(a.length - 1, i); return [...a.slice(0, i), s, ...a.slice(i)];
}
const isSec = q => q && 'k' in q;

/* ---------- drawing ---------- */
const renderer = new THREE.WebGLRenderer({ canvas: $('gl'), antialias: true, alpha: true }); renderer.setPixelRatio(Math.min(2, devicePixelRatio)); renderer.outputEncoding = THREE.sRGBEncoding; renderer.setClearColor(0, 0);
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(28, 1, 1, 400), controls = new THREE.OrbitControls(cam, $('gl')); Object.assign(controls, { enableDamping: true, dampingFactor: .12 });
scene.add(new THREE.HemisphereLight('#ffffff', '#6d86b8', .85)); { const l = new THREE.DirectionalLight('#fff3dc', 1); l.position.set(12, 20, -8); scene.add(l); }
const pivot = new THREE.Group(), ship = new THREE.Group(), ghost = new THREE.Group(), marks = new THREE.Group(), dims = new THREE.Group(); pivot.rotation.order = 'ZXY'; ship.add(ghost, marks); pivot.add(ship); scene.add(pivot, dims); let pose;
const glass = (c, a) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { c: { value: new THREE.Color(c).convertLinearToSRGB() }, a: { value: a } }, vertexShader: 'varying vec3 n,v;void main(){vec4 p=modelViewMatrix*vec4(position,1.);n=normalMatrix*normal;v=-p.xyz;gl_Position=projectionMatrix*p;}', fragmentShader: 'uniform vec3 c;uniform float a;varying vec3 n,v;void main(){float r=1.-abs(dot(normalize(n),normalize(v)));gl_FragColor=vec4(c,a*(.22+1.5*r*r*r));}' });
const fats = [], inkSet = (c0, c1, c2, w, o, face, fa) => { const f = new THREE.LineMaterial({ color: new THREE.Color(c0).getHex(), linewidth: w, transparent: true, opacity: o[0], depthWrite: false }); f.color.set(c0); fats.push(f); const t = (c, a) => new THREE.LineBasicMaterial({ color: c, transparent: true, opacity: a, depthWrite: false }); return { l: [f, t(c1, o[1]), t(c2, o[2])], m: glass(face, fa) }; };
const INK = {
  base: inkSet('#f4f8ff', '#c3daff', '#a9c9ff', 1.45, [.9, .5, .13], '#8fbaff', .13), hover: inkSet('#ffffff', '#ffffff', '#d8e8ff', 2.2, [1, .8, .28], '#cfe2ff', .3), sel: inkSet('#ff9a85', '#ff9a85', '#ff9a85', 2.4, [1, .8, .3], '#ff8068', .3),
  ok: inkSet('#ffffff', '#ffffff', '#ffffff', 2.2, [1, .8, .25], '#ffffff', .22), bad: inkSet('#ff8068', '#ff8068', '#ff8068', 2.2, [1, .7, .2], '#ff5038', .35), thumb: inkSet('#f4f8ff', '#c3daff', '#a9c9ff', 1.5, [.95, .6, .2], '#8fbaff', .2)
};
const solid = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: .8, flatShading: true }), solidLine = [1, .3, .1].map((o, i) => i ? new THREE.LineBasicMaterial({ color: '#1d120a', transparent: true, opacity: o }) : null);
const solidSel = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: .8, flatShading: true, emissive: '#ff5038', emissiveIntensity: .35 });

const cache = new Map();
function geo(key, make) { let g = cache.get(key); if (!g) { g = make(); } cache.delete(key); cache.set(key, g); if (cache.size > 260) { const [k, v] = cache.entries().next().value; cache.delete(k); v.mesh.dispose(); v.lines.forEach(l => l?.dispose()); } return g; }
function object(g) { const o = new THREE.Group(); o.add(new THREE.Mesh(g.mesh, INK.base.m)); g.lines.forEach((l, t) => { if (!l) return; const s = t ? new THREE.LineSegments(l, INK.base.l[t]) : new THREE.LineSegments2(l, INK.base.l[0]); s.userData.tier = t; s.renderOrder = 3 - t; o.add(s); }); return o; }
function paint(o, state) { const built = look === 'built' && !['ok', 'bad'].includes(state), s = INK[state]; for (const c of o.children) { if (c.isMesh && !c.isLineSegments2) c.material = built ? state === 'base' ? solid : solidSel : s.m; else { const t = c.userData.tier; c.visible = !built || t > 0; c.material = built ? solidLine[t] || s.l[0] : s.l[t]; } } }
const sig = h => h.secs.map(s => [s.k, s.len, s.w, s.d, s.full]).join('/');
function pieceObject(o, pl, h) {
  const q = o.q, d = PIECES[q.t], hs = sig(h), Z = -(q.z - h.L / 2); let g, at = [q.x, o.y, Z];
  if (o.k === 'deck') { g = geo(['deck', q.z, q.len, q.h, o.y, hs].join(), () => Kit.deck(h, q, o.y)); at = [0, o.y, 0]; }
  else if (o.k === 'mast') g = geo(['mast', q.z, q.h, hs].join(), () => Kit.mast(h, q));
  else if (o.k === 'sprit') { g = geo(['sprit', q.len, hs].join(), () => Kit.sprit(h, q)); at = [0, 0, 0]; }
  else if (o.k === 'rudder') { g = geo('rudder' + hs, () => Kit.rudder(h)); at = [0, 0, 0]; }
  else if (o.k === 'jib') { const m = pl.masts.reduce((a, b) => b.q.z > a.q.z ? b : a).q, e = Kit.spritEnd(h, pl.sprit.q); g = geo(['jib', m.z, m.h, e.tip, hs].join(), () => Kit.jib(h, m, e.tip)); at = [0, 0, 0]; }
  else g = geo([q.t, q.w, q.len, q.h].join(), () => d.build({ ...d, ...q }));
  const r = object(g); r.position.set(...at); r.rotation.y = -q.r * Math.PI / 2; r.userData = { ref: q, rank: { item: 0, low: 0, mast: 1, sprit: 1, rudder: 1, top: 2, jib: 2, deck: 3 }[o.k] }; r.name = d.name; return r;
}
let objs = [], hover = null;
function assemble(h, pl, into) { h.secs.forEach((s, i) => { const o = object(geo(['sec', i, sig(h)].join(), () => Kit.section(h, i))); o.userData = { ref: S.hull.find(q => q.id === s.id) || drag?.q, rank: 4 }; o.name = s.def.name; into.push(o); }); pl.all.forEach(o => into.push(pieceObject(o, pl, h))); }
function build(h = hull, pl = plan) {
  objs.forEach(o => ship.remove(o)); objs = []; assemble(h, pl, objs); objs.forEach(o => ship.add(o)); tint(); annotate(h, h === hull);
}
function tint() { objs.forEach(o => paint(o, drag?.q && o.userData.ref === drag.q ? 'ok' : o.userData.ref === sel && sel ? 'sel' : o.userData.ref === hover && hover ? 'hover' : 'base')); }

/* dimension lines, waterline, weight and balance marks */
const dimMat = new THREE.LineBasicMaterial({ color: '#dbe8ff', transparent: true, opacity: .75 }), wlMat = new THREE.LineBasicMaterial({ color: '#7ff0e6', transparent: true, opacity: .9 }), hotMat = new THREE.LineBasicMaterial({ color: '#ff8068', depthTest: false });
let tags = [];
function annotate(h, full) {
  for (const g of [dims, marks]) { g.children.forEach(c => c.geometry.dispose()); g.clear(); } tags = []; if (!h.L) return;
  const lx = view === 'top' ? h.beam / 2 + 1.6 : 0, seg = (g, pts, m, loop) => { const l = new (loop ? THREE.LineLoop : THREE.LineSegments)(new THREE.BufferGeometry().setFromPoints(pts.map(p => new THREE.Vector3(...p))), m); g.add(l); return l; }, A = h.L / 2, y = -h.depth - 1.1, w = h.beam / 2, x = w + 1.2, high = Math.max(2, ...plan.masts.map(m => m.q.h));
  seg(dims, [[lx, y, A], [lx, y, -A], [lx, y + .35, A], [lx, y - .2, A], [lx, y + .35, -A], [lx, y - .2, -A], [lx - .25, y, A], [lx + .25, y, A], [lx - .25, y, -A], [lx + .25, y, -A]], dimMat); if (view !== 'side') seg(dims, [[-w, y, A + 2.4], [w, y, A + 2.4], [-w, y + .3, A + 2.4], [-w, y - .2, A + 2.4], [w, y + .3, A + 2.4], [w, y - .2, A + 2.4]], dimMat);
  if (view !== 'top') seg(dims, [[0, -h.depth, A + 2.6], [0, high, A + 2.6], [0, -h.depth, A + 2.3], [0, -h.depth, A + 2.9], [0, high, A + 2.3], [0, high, A + 2.9]], dimMat);
  tags.push({ p: [lx, y, 0], t: `Length ${h.L.toFixed(1)} m`, only: '3d side top' }, { p: [0, y, A + 2.4], t: `Beam ${h.beam.toFixed(1)} m`, only: '3d top front' }, { p: [0, high * .55, A + 2.6], t: `Height ${(high + h.depth).toFixed(1)} m`, only: '3d side' });
  if (!full || !rest) return;
  const deckY = P.heightOf(body, rest.pose, 0, 0, 0), wl = -deckY; // sea level measured down from the deck
  if (sea === 'dock' && !rest.sunk && !rest.over && wl > -h.depth && wl < 0) { const n = 60, side = s => Array.from({ length: n + 1 }, (_, i) => { const z = h.L * i / n; return [s * h.half(z, wl), wl, -(z + h.lean(z, wl) - A)]; }).filter(p => p[0]); seg(marks, [...side(1), ...side(-1).reverse()], wlMat, true); tags.push({ p: [0, wl, -A - .4], t: 'Waterline', only: 'side front', ship: true }); }
  const c = body.cg, ring = seg(marks, Array.from({ length: 40 }, (_, i) => { const a = i / 40 * 2 * Math.PI; return [Math.cos(a) * .55, 0, -((-h.cz) + Math.sin(a) * .55)]; }), new THREE.LineBasicMaterial({ color: '#ffffff', depthTest: false }), true); ring.renderOrder = 9; ring.position.y = c.y; ring.position.z = 0;
  const link = seg(marks, [[0, c.y, h.cz], [c.x, c.y, c.z], [c.x, c.y + 1, c.z], [c.x, -h.depth - .3, c.z]], hotMat); link.renderOrder = 9;
  const dot = new THREE.Mesh(new THREE.SphereGeometry(.2, 16, 12), new THREE.MeshBasicMaterial({ color: '#ff8068', depthTest: false, transparent: true })); dot.position.set(c.x, c.y, c.z); dot.renderOrder = 10; marks.add(dot); tags.push({ p: [c.x, c.y + 1.15, c.z], t: 'Weight centre', only: '3d side top front', hot: true, ship: true });
}
const v3 = new THREE.Vector3();
function placeTags() {
  const b = $('gl').getBoundingClientRect(), box = $('labels'); while (box.children.length < tags.length) box.append(document.createElement('span'));
  [...box.children].forEach((e, i) => { const t = tags[i], on = t && t.only.includes(view) && (t.ship || sea === 'dock'); e.hidden = !on; if (!on) return; if (e.textContent !== t.t) e.textContent = t.t; e.className = t.hot ? 'hotl' : ''; v3.set(...t.p); if (t.ship) ship.localToWorld(v3); v3.project(cam); e.style.transform = `translate(${clamp((v3.x + 1) / 2 * b.width, 54, b.width - 54).toFixed(1)}px,${((1 - v3.y) / 2 * b.height).toFixed(1)}px) translate(-50%,-50%)`; });
}

/* ---------- camera ---------- */
function setView(v, keep) { // keep: hold the current angle, only re-frame
  view = v; const h = hull, ext = plan.sprit ? plan.sprit.q.len + 1 : 0, L = Math.max(12, h.L + ext), high = Math.max(6, ...plan.masts.map(m => m.q.h)), flat = v !== '3d', b = $('sheet').getBoundingClientRect(), asp = Math.max(.35, b.width / b.height), fov = flat ? 5 : 28, f = Math.tan(fov / 2 / DEG);
  const pads = clear(), free = Math.max(.4, 1 - (pads[0] + pads[1]) / b.height);
  const W = v === 'front' ? h.beam + 10 : v === 'side' ? L + 7 : v === 'top' ? L + 6 : L * .9 + 3, T = v === 'top' ? h.beam + 6 : high + h.depth + 3, dist = Math.max(T / 2 / f / free * 1.04, W / 2 / f / asp * (flat ? 1.06 : 1)) * (flat ? 1 : 1.02), my = v === 'top' ? 0 : (high - h.depth) / 2 - (flat ? 0 : .3);
  cam.fov = fov; cam.near = dist * .2; cam.far = dist * 4 + 200; const old = cam.position.clone().sub(controls.target); controls.target.set(0, my, v === 'front' ? 0 : -(ext - (flat ? 3 : 1)) / 2);
  const dir = keep && !flat && old.length() ? old.toArray() : { '3d': [.8, .42, -.62], side: [1, 0, 0], top: [.0001, 1, 0], front: [0, 0, -1] }[v]; cam.position.copy(new THREE.Vector3(...dir).normalize().multiplyScalar(dist)).add(controls.target);
  controls.minDistance = dist * .15; controls.maxDistance = dist * 2.2; controls.enableRotate = !flat; controls.mouseButtons.LEFT = flat ? THREE.MOUSE.PAN : THREE.MOUSE.ROTATE; controls.touches.ONE = flat ? THREE.TOUCH.PAN : THREE.TOUCH.ROTATE; controls.maxPolarAngle = flat ? Math.PI : 1.75; cam.updateProjectionMatrix(); controls.update(); annotate(hull, true); press('views', v);
}
const clear = () => [$('bar').offsetHeight + 22, $('block').offsetHeight + 16]; // space the bars take, top and bottom
function fit() { const b = $('sheet').getBoundingClientRect(); if (!b.width) return; $('edit').style.setProperty('--top', $('bar').offsetHeight + 28 + 'px'); $('edit').style.setProperty('--foot', $('block').offsetHeight + 'px'); renderer.setSize(b.width, b.height, false); cam.aspect = b.width / b.height; const c = clear(); cam.setViewOffset(b.width, b.height, 0, (c[1] - c[0]) / 2, b.width, b.height); fats.forEach(f => f.resolution.set(b.width, b.height)); }

/* ---------- pictures for the pieces bar ---------- */
const snapR = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }), snapS = new THREE.Scene(), snapC = new THREE.PerspectiveCamera(20, 240 / 168, .1, 500), pics = {}; snapR.outputEncoding = THREE.sRGBEncoding; snapR.setSize(480, 336, false); snapR.setClearColor(0, 0);
function picture(t) {
  if (pics[t]) return pics[t]; let g;
  if (SECS[t]) g = Kit.section(P.makeHull([sec(t)]), 0);
  else { const h = P.makeHull([sec('transom'), sec('mid'), sec('mid'), sec('sharp')]), q = part(t, 6), d = PIECES[t]; g = d.kind === 'deck' ? Kit.deck(h, q, 0) : d.kind === 'mast' ? Kit.mast(h, q) : d.kind === 'sprit' ? Kit.sprit(h, q) : d.kind === 'rudder' ? Kit.rudder(h) : d.kind === 'jib' ? Kit.jib(h, { z: 7, h: 12 }, Kit.spritEnd(h, part('sprit')).tip) : d.build({ ...d, ...q }); }
  const o = object(g); for (const c of o.children) c.material = c.userData.tier === undefined ? INK.thumb.m : INK.thumb.l[c.userData.tier]; INK.thumb.l[0].resolution.set(240, 168); INK.thumb.l[0].linewidth = 1.3;
  g.mesh.computeBoundingBox(); const s = new THREE.Box3().copy(g.mesh.boundingBox), c = s.getCenter(new THREE.Vector3()), r = s.getSize(new THREE.Vector3()).length() / 2 / Math.sin(10 / DEG) * .84; snapC.position.set(c.x + r * .72, c.y + r * .36, c.z - r * .6); snapC.lookAt(c); snapS.add(o); snapR.render(snapS, snapC); snapS.remove(o); g.mesh.dispose(); g.lines.forEach(l => l?.dispose());
  const out = document.createElement('canvas'); out.width = 480; out.height = 336; out.getContext('2d').drawImage(snapR.domElement, 0, 0); return pics[t] = out;
}

/* ---------- panels ---------- */
const press = (id, v) => $(id).querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === v));
const GROUPS = { Hull: 'M3 12h26l-4 11H8zM10 12v11M16 12v11M22 12v11', Decks: 'M3 24h26M5 24V14h10v10M5 14v-4M10 14v-4M15 14v-4M5 10h10M15 19h12v5', Masts: 'M16 3v26M10 9h12M8 17h16M16 5l9 23M16 5L7 28', Sails: 'M16 3v26M6 7h20M8 7c-2 5-2 9 0 13h16c2-4 2-8 0-13', Fittings: 'M16 9a7 7 0 1 0 .1 0M16 4v24M4 16h24M7.5 7.5l17 17M24.500 7.500l-17 17', Hold: 'M4 9h24l-3 16H7zM9 25v-6h6v6M15 25v-6h6v6M12 19v-6h7v6' };
const typesIn = g => g === 'Hull' ? Object.keys(SECS) : Object.keys(PIECES).filter(k => PIECES[k].g === g);
$('rail').innerHTML = Object.entries(GROUPS).map(([g, d]) => `<button data-g="${g}"><svg viewBox="0 0 32 32" aria-hidden="true"><path d="${d}"/></svg>${g}</button>`).join('');
let listed;
const step = () => tour && Learn.steps[tour.i];
function drawer() {
  const open = !document.body.classList.contains('folded'), st = step(), key = st ? tour.i : group; $('rail').querySelectorAll('button').forEach(b => b.setAttribute('aria-expanded', open && b.dataset.g === group)); $('gname').textContent = st ? st.t : group;
  document.body.classList.toggle('guided', !!st); $('lesson').hidden = $('steps').hidden = !st; $('fold').textContent = st ? 'Exit guide' : 'Close';
  if (listed !== key) {
    listed = key; $('list').innerHTML = st?.shape ? slider('w', SOPTS.w, hull.beam) + slider('d', SOPTS.d, hull.depth) : st?.storm ? '<button id="trystorm" class="hot">Start the storm</button>' : (st ? st.pick || [] : typesIn(group)).map(t => { const d = SECS[t] || PIECES[t]; return `<button data-t="${t}"><canvas width="480" height="336"></canvas><b>${d.name}</b><small>${d.note}</small></button>`; }).join('');
    $('list').querySelectorAll('[data-t]').forEach(b => b.firstChild.getContext('2d').drawImage(picture(b.dataset.t), 0, 0)); $('list').scrollTop = $('list').scrollLeft = 0;
    if (st) { $('say').textContent = st.say; $('prog').innerHTML = Learn.steps.map((_, i) => `<i class="${i <= tour.i ? 'on' : ''}"></i>`).join(''); $('back').disabled = !tour.i; $('next').textContent = st.end ? 'Start building' : 'Next'; }
  }
  if (st) $('next').disabled = !st.need(progress());
}
const progress = () => ({ stern: hull.stern, closed: hull.closed, mids: S.hull.filter(s => !SECS[s.k].end).length, count: t => S.parts.filter(q => q.t === t).length, has: (...t) => S.parts.some(q => t.includes(q.t)), ...tour });
function openGroup(g) { const same = g === group && !document.body.classList.contains('folded'); group = g; document.body.classList.toggle('folded', same); drawer(); }
const slider = (k, [name, a, b, step], v) => `<label for="o-${k}">${name}<output>${k === 'full' ? v < .27 ? 'Boxy' : v < .48 ? 'Round' : 'Sharp V' : (+v).toFixed(step < .5 ? step < .25 ? 1 : 2 : 1) + ' m'}</output><input type="range" id="o-${k}" data-k="${k}" min="${a}" max="${b}" step="${step}" value="${v}"></label>`;
let edited;
function editor() {
  const shaping = !!step()?.shape, key = shaping ? 'lesson' : sel || 'hull', e = shaping ? $('list') : $('edit'); $('edit').classList.toggle('idle', !sel); $('edit').hidden = shaping || !S.hull.length || !!tour && !sel; if (shaping && !sliding) { listed = null; drawer(); $('edit').innerHTML = ''; edited = key; return; }
  if (sliding && edited === key) { e.querySelectorAll('input').forEach(i => { const v = sel ? sel[i.dataset.k] : hull[i.dataset.k === 'w' ? 'beam' : 'depth'], o = document.createElement('div'); o.innerHTML = slider(i.dataset.k, SOPTS[i.dataset.k] && isSec(sel) || !sel ? SOPTS[i.dataset.k] : PIECES[sel.t].opts[i.dataset.k], v); i.previousElementSibling.textContent = o.querySelector('output').textContent; }); return; }
  edited = key; const d = sel && (isSec(sel) ? SECS[sel.k] : PIECES[sel.t]), b = (a, t) => `<button data-a="${a}">${t}</button>`;
  e.innerHTML = !sel ? `<h2>Whole hull</h2>${slider('w', SOPTS.w, hull.beam)}${slider('d', SOPTS.d, hull.depth)}<p>Click any part of the ship to change just that part.</p>`
    : isSec(sel) ? `<h2>${d.name}</h2><p>${Learn.about[sel.k]}</p>${Object.entries(SOPTS).map(([k, o]) => slider(k, o, sel[k])).join('')}<div class="row">${d.end ? '' : b('copy', 'Duplicate')}${b('del', 'Delete')}</div>`
    : `<h2>${d.name}</h2><p>${Learn.about[sel.t]} Weighs ${massOf(sel, hull).toFixed(1)} t.</p>${Object.entries(d.opts || {}).map(([k, o]) => slider(k, o, sel[k])).join('')}<div class="row">${d.kind === 'item' || d.kind === 'low' ? b('turn', 'Turn') + b('copy', 'Duplicate') + (sel.x ? b('flip', 'Mirror') : '') : ''}${b('del', 'Delete')}</div>`;
}
const side = v => v > 0 ? 'starboard' : 'port', has = k => S.parts.some(q => PIECES[q.t][k]);
function verdict() {
  if (!hull.L) return [0, 'Empty slipway', 'Add a stern, some middle sections and a bow.'];
  if (!hull.closed) return [1, 'Open hull', !hull.stern && !hull.bow ? 'Add a stern and a bow to keep the sea out.' : `Add a ${hull.stern ? 'bow' : 'stern'} to keep the sea out.`];
  const r = rest, x = body.cg.x, heel = Math.abs(r.heel);
  if (r.sunk) return [1, 'It sinks', 'Too heavy. Make the hull wider or deeper.'];
  if (r.over) return [1, 'It rolls over', Math.abs(x) > .3 ? `Too much weight to ${side(x)}.` : 'Top-heavy. Widen the hull or add ballast.'];
  if (r.freeboard < .15) return [1, 'Deck under water', heel > 6 ? `Move weight away from ${side(r.heel)}.` : 'Make the hull deeper or lighter.'];
  if (r.tip < 40) return [1, 'Top-heavy', 'Add ballast, widen the hull or lower the rig.'];
  if (heel > 2.5) return [0, `Leans to ${side(r.heel)}`, `Shift about ${Math.max(.1, Math.abs(body.m * x) / (hull.beam / 2)).toFixed(1)} t to ${side(-r.heel)}.`];
  if (Math.abs(r.trim) > 2) return [0, r.trim > 0 ? 'Nose-heavy' : 'Stern-heavy', `Move weight towards the ${r.trim > 0 ? 'stern' : 'bow'}.`];
  const miss = [['rudder', 'a rudder'], ['helm', 'a wheel'], ['cloth', 'a sail']].filter(([k]) => !has(k)).map(m => m[1]); if (miss.length) return [0, 'Floats level', `Still needs ${miss.join(', ').replace(/, ([^,]*)$/, ' and $1')}.`];
  return [0, 'Balanced', 'Floats level. Now try the storm.'];
}
function balance() {
  const [bad, a, b] = verdict(), v = $('verdict'); v.className = bad ? 'bad' : /^(Balanced|Floats)/.test(a) ? 'good' : ''; v.children[0].textContent = a; v.children[1].textContent = b; $('block').classList.toggle('none', !body); if (!body) return;
  const r = rest, c = body.cg, area = S.parts.reduce((n, q) => n + clothOf(q), 0), guns = S.parts.reduce((n, q) => n + (PIECES[q.t].fire || 0), 0) + S.hull.reduce((n, s) => n + (SECS[s.k].fire || 0), 0), sharp = S.hull.reduce((n, s) => n + s.full, 0) / S.hull.length, knots = r.sunk || r.over ? 0 : Math.min(1.34 * Math.sqrt(hull.L * 3.28) * 1.15, 2.6 * Math.sqrt(area) / Math.cbrt(body.m) * (.75 + sharp * .7) * Math.sqrt(hull.L / hull.beam / 2.4)), k = 46;
  const dx = clamp(c.x / (hull.beam / 2) * 3, -1, 1) * k, dy = clamp((c.z - hull.cz) / (hull.L / 2) * 4, -1, 1) * k, dot = r.sunk || r.over || Math.hypot(dx, dy) > 14;
  $('bubble').innerHTML = `<g fill="none" stroke="#b9cbe6"><circle r="50"/><path d="M-50 0H50M0-50V50"/><circle r="14" stroke="#1d4fb8" stroke-width="2"/></g><g fill="#51658a" font-size="14" font-family="Figtree,sans-serif" text-anchor="middle"><text y="-38" x="15">Bow</text></g><circle cx="${dx}" cy="${dy}" r="6" fill="${dot ? '#d93a1f' : '#1d4fb8'}"/>`;
  const rows = [['Weight', `${body.m.toFixed(0)} of ${body.max.toFixed(0)} t`, body.m > body.max * .8], ['Lean', r.over ? 'Capsized' : Math.abs(r.heel) < .4 ? 'Level' : `${Math.abs(r.heel).toFixed(1)}° ${side(r.heel)}`, r.over || Math.abs(r.heel) > 2.5], ['Tips over at', r.tip >= 90 ? 'Past 90°' : r.tip + '°', r.tip < 40], ['Top speed', area ? `about ${knots.toFixed(0)} knots` : 'No sails'], ['Nose', Math.abs(r.trim) < .4 ? 'Level' : `${Math.abs(r.trim).toFixed(1)}° ${r.trim > 0 ? 'down' : 'up'}`, Math.abs(r.trim) > 2], ['Sail area', area.toFixed(0) + ' m²'], ['Guns', guns]], watch = step()?.watch;
  $('figures').innerHTML = rows.map(([a, b, w]) => `<div${a === watch ? ' class="watch"' : ''}><dt>${a}</dt><dd class="${w ? 'bad' : ''}">${b}</dd></div>`).join('');
}
function ui() {
  drawer(); editor(); balance(); press('views', view); press('looks', look); press('seas', sea); $('undo').disabled = !past.length; $('redo').disabled = !future.length; if (document.activeElement !== $('shipname')) $('shipname').value = S.name;
  $('hint').textContent = tour ? '' : 'Click a piece to add it, or drag it where you want it. Drag the background to look around.';
}
function select(q) { sel = q; tint(); editor(); }

/* ---------- picking and dragging ---------- */
const ray = new THREE.Raycaster(), ptr = new THREE.Vector2(), hitAt = v3.clone();
const within = (e, id) => { const r = $(id).getBoundingClientRect(); return e.clientX > r.left && e.clientX < r.right && e.clientY > r.top && e.clientY < r.bottom; };
function aimRay(e) { const r = $('gl').getBoundingClientRect(); ptr.set((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2); ray.setFromCamera(ptr, cam); }
function pickAt(e) { // see-through: small things inside win over the hull around them
  aimRay(e); let best = null; for (const o of objs) { const h = ray.intersectObject(o.children[0], false)[0]; if (h && (!best || o.userData.rank < best.rank || o.userData.rank === best.rank && h.distance < best.d)) best = { ref: o.userData.ref, rank: o.userData.rank, d: h.distance }; } return best?.ref || null;
}
function shipPoint(e, y) { // pointer -> [x, z from the stern] on a level y, or on the centre plane in the flat views
  aimRay(e); const h = drag.base, n = view === 'side' ? [1, 0, 0] : view === 'front' ? [0, 0, 1] : [0, 1, 0]; const pl = new THREE.Plane().setFromNormalAndCoplanarPoint(new THREE.Vector3(...n), new THREE.Vector3(0, y, 0)); if (!ray.ray.intersectPlane(pl, hitAt)) return null;
  return [view === 'side' ? drag.q.x || 0 : hitAt.x, view === 'front' ? drag.q.z || h.L / 2 : h.L / 2 - hitAt.z];
}
function startDrag(q, isNew) {
  if (sea !== 'dock') setSea('dock'); const secn = isSec(q); drag.q = isNew ? q : secn ? { ...q } : { ...q }; drag.orig = isNew ? null : q; drag.sec = secn;
  drag.hull = S.hull.filter(s => s !== drag.orig); drag.parts = S.parts.filter(p => p !== drag.orig); drag.base = secn ? P.makeHull(drag.hull) : hull; drag.pl = secn ? null : plot(drag.parts, hull);
  const c = $('chip').getContext('2d'); c.clearRect(0, 0, 240, 168); c.drawImage(picture(secn ? q.k : q.t), 0, 0, 240, 168);
}
function aim(e) {
  const over = within(e, 'sheet'); drag.over = false;
  if (over) {
    if (drag.sec) { const at = shipPoint(e, -1); if (at) { drag.over = true; const next = withSection(drag.hull, drag.q, at[1]), key = next.map(s => s.id).join(); if (key !== drag.key) { drag.key = key; drag.next = next; const h = P.makeHull(next); build(h, { all: [], masts: [], decks: [] }); } } }
    else {
      let at = shipPoint(e, 0); if (at && view === '3d' && hull.L) { const y = PIECES[drag.q.t].kind === 'low' ? -hull.depth * .7 : topAt(drag.pl, at[1]); if (y) at = shipPoint(e, y); }
      if (at) { drag.over = true; const d = PIECES[drag.q.t], g = drag.grab || [0, 0]; if (view === 'side' && d.side && !drag.orig) at[0] = 9; snap(drag.q, at[0] - g[0], at[1] - g[1], drag.pl, hull); drag.spot = tryDrop(); }
    }
  }
  if (!drag.over && drag.sec && drag.key) { drag.key = null; build(P.makeHull(drag.hull), { all: [], masts: [], decks: [] }); }
  showGhost(); $('chip').hidden = drag.over; $('chip').style.left = e.clientX + 'px'; $('chip').style.top = e.clientY + 'px'; $('hint').textContent = drag.over && drag.spot?.why || (drag.over ? 'Release to place it' : 'Drop it on the drawing');
}
function tryDrop() { // the spot under the pointer, or the nearest one that works
  const q = drag.q, k = PIECES[q.t].kind, x0 = q.x, z0 = q.z, clash = () => plot([...drag.parts, q], hull).lost.some(p => drag.parts.includes(p) && !(drag.orig && PIECES[drag.orig.t].kind === 'mast' && PIECES[p.t].kind === 'top'));
  const test = () => { const r = settlePiece(q, drag.pl, hull); return !r.why && clash() ? { why: 'Something is in the way' } : r; }, first = test();
  if (!first.why || !['item', 'low', 'mast', 'deck'].includes(k)) return first;
  const side = PIECES[q.t].side && q.r % 2, xs = (k === 'item' || k === 'low') && !side ? [0, .5, -.5, 1, -1, 1.5, -1.5, 2, -2] : [0], near = []; for (const x of xs) for (let z = -5; z <= 5; z += .5) near.push([x, z]);
  for (const [x, z] of near.sort((a, b) => Math.hypot(...a) - Math.hypot(...b))) { if (side) snap(q, x0 < 0 ? -9 : 9, z0 + z, drag.pl, hull); else { q.x = x0 + x; q.z = z0 + z; } const r = test(); if (!r.why) return r; }
  q.x = x0; q.z = z0; return { why: 'No room for it here' };
}
let ghostKey;
function showGhost() {
  const on = drag?.q && !drag.sec && drag.over; ghost.visible = !!on; if (drag?.orig && !drag.sec) objs.forEach(o => o.visible = o.userData.ref !== drag.orig); if (!on) return;
  const q = drag.q, k = PIECES[q.t].kind, s = drag.spot, key = [q.t, q.x, q.z, q.r, s.why, s.y].join(); if (key === ghostKey) return; ghostKey = key; ghost.clear(); if (!hull.L) return;
  if (s.why && (['rudder', 'sprit', 'jib', 'top'].includes(k) || k === 'mast' && (q.z < .1 || q.z > hull.L - .1) || k === 'deck' && q.len > hull.L)) return;
  const o = pieceObject({ q, k, y: s.y ?? (k === 'low' ? -hull.depth + .3 : topAt(drag.pl, q.z)) }, drag.pl, hull); paint(o, s.why ? 'bad' : 'ok'); ghost.add(o);
}
function endDrag(commit) {
  const d = drag; drag = null; $('chip').hidden = true; controls.enabled = true; ghost.visible = false; ghostKey = null; ghost.clear(); if (!d?.q) return ui();
  const reset = why => { if (why) toast(why); build(); ui(); };
  if (!commit) return reset();
  if (!d.over) return d.orig ? change(() => remove(d.orig)) : reset();
  if (d.sec) { if (d.next.length > 14) return reset('14 sections is the limit'); if (d.orig && d.next.map(s => s.id).join() === S.hull.map(s => s.id).join()) return reset(); return change(() => { rehull(d.next); sel = d.q; }); }
  if (d.spot.why) return reset(d.spot.why);
  change(() => { if (d.orig) { if (PIECES[d.q.t].kind === 'mast') S.parts.forEach(q => { if (PIECES[q.t].kind === 'top' && Math.abs(q.z - d.orig.z) < .1) q.z = d.q.z; }); Object.assign(d.orig, d.q); sel = d.orig; } else { S.parts.push(d.q); sel = d.q; } });
}
function remove(q) { if (isSec(q)) rehull(S.hull.filter(s => s !== q)); else S.parts = S.parts.filter(p => p !== q); sel = null; }
const fresh = t => SECS[t] ? sec(t, S.hull.length && hull ? { w: hull.beam, d: hull.depth } : {}) : part(t, 0);

addEventListener('pointermove', e => {
  if (!drag) { if (e.target === $('gl') && !e.buttons && e.pointerType === 'mouse') { const h = pickAt(e); if (h !== hover) { hover = h; $('gl').style.cursor = h ? 'grab' : ''; tint(); } } return; }
  if (e.pointerId !== drag.id) return;
  if (!drag.q) { if (Math.hypot(e.clientX - drag.start[0], e.clientY - drag.start[1]) < 6) return; if (drag.t) startDrag(fresh(drag.t), true); else { startDrag(drag.piece, false); if (!drag.sec) { const at = shipPoint({ clientX: drag.start[0], clientY: drag.start[1] }, 0); if (at && view !== '3d') drag.grab = [at[0] - drag.q.x, at[1] - drag.q.z]; } } }
  aim(e);
});
addEventListener('pointerup', e => { if (!drag || e.pointerId !== drag.id) return; if (drag.q) { swallow = performance.now(); endDrag(true); } else { const d = drag; drag = null; controls.enabled = true; if (d.piece) select(d.piece); } });
addEventListener('pointercancel', e => { if (drag?.id === e.pointerId) endDrag(false); });
let swallow = -1e3, tap = null;
$('list').addEventListener('pointerdown', e => { const b = e.target.closest('[data-t]'); if (!b || e.button) return; drag = { id: e.pointerId, start: [e.clientX, e.clientY], t: b.dataset.t }; if (b.hasPointerCapture?.(e.pointerId)) b.releasePointerCapture(e.pointerId); });
$('list').addEventListener('click', e => { const b = e.target.closest('[data-t]'); if (!b || performance.now() - swallow < 80) return; const t = b.dataset.t; autoPlace(t); if (e.detail) $('gl').focus({ preventScroll: true }); });
$('gl').addEventListener('pointerdown', e => {
  if (e.button || drag) return; tap = [e.clientX, e.clientY]; const q = pickAt(e); if (q) { controls.enabled = false; drag = { id: e.pointerId, start: tap, piece: q }; }
}, true);
$('gl').addEventListener('pointerup', e => { if (!tap || Math.hypot(e.clientX - tap[0], e.clientY - tap[1]) > 6) return; tap = null; if (!drag && sel) select(null); });
$('gl').addEventListener('pointerleave', () => { if (drag) return; if (hover) { hover = null; tint(); } });
function autoPlace(t) { // a click: put it in the first spot that works
  if (SECS[t]) return change(() => { const q = fresh(t), n = withSection(S.hull, q, hull.L / 2); rehull(n); sel = q; });
  if (!hull.L) return toast('Start with a hull section'); const pl = plan, d = PIECES[t], from = d.kind === 'deck' ? (d.len || 2) / 2 : d.helm ? 2 : hull.L / 2; let why; for (let k = 0; k <= hull.L * 4 + 1; k++) for (const x of PIECES[t].side ? [3, -3] : [0, 1.5, -1.5]) { const q = snap(part(t), x, from + (k % 2 ? 1 : -1) * Math.ceil(k / 2) / 2, pl, hull), r = settlePiece(q, pl, hull); if (!r.why && !plot([...S.parts, q], hull).lost.length) return change(() => { S.parts.push(q); sel = q; }); why = r.why || why; } toast(why || 'No room for that');
}

/* ---------- controls ---------- */
const trySet = fn => { const q = clone(sel); fn(q); const others = S.parts.filter(p => p !== sel), r = settlePiece(q, plot(others, hull), hull); if (r.why) return toast(r.why); change(() => Object.assign(sel, q)); };
const act = {
  del: () => change(() => remove(sel)), turn: () => trySet(q => q.r = (q.r + 1) % 4),
  flip() { const q = { ...sel, x: -sel.x, r: sel.r % 2 ? 4 - sel.r : sel.r }, r = settlePiece(q, plan, hull); if (r.why) return toast(r.why); change(() => { S.parts.push(q); sel = q; }); },
  copy() { if (isSec(sel)) { if (S.hull.length > 13) return toast('14 sections is the limit'); return change(() => { const q = { ...sel, id: uid++ }, i = S.hull.indexOf(sel) + 1; rehull([...S.hull.slice(0, i), q, ...S.hull.slice(i)]); sel = q; }); } const l = footprint(sel)[1]; for (const z of [l, -l, l + .5, -l - .5, 2 * l, -2 * l]) { const q = { ...sel, z: Math.round((sel.z + z) * 2) / 2 }; if (!settlePiece(q, plan, hull).why) return change(() => { S.parts.push(q); sel = q; }); } toast('No room for a copy'); }
};
$('edit').onclick = e => { const a = e.target.dataset.a; if (a && sel) act[a](); };
let pending = 0;
const slide = e => { const k = e.target.dataset.k, v = +e.target.value; if (!k) return; if (tour) tour.shaped = true; if (!sliding) { past.push(snapshot()); future = []; sliding = true; }
  if (!sel) { const d = v - hull[k === 'w' ? 'beam' : 'depth']; S.hull.forEach(s => s[k] = clamp(s[k] + d, SOPTS[k][1], SOPTS[k][2])); hull = P.makeHull(S.hull); } else if (isSec(sel)) { const o = clone(S.hull), i = S.hull.indexOf(sel); if (k === 'len') { o[i].len = v; const live = S.hull; rehull(o); o.forEach((s, j) => Object.assign(live[j], s)); S.hull = live; } else sel[k] = v; } else { const z0 = sel.z - (sel.len || 0) / 2; sel[k] = v; if (k === 'len' && PIECES[sel.t].kind === 'deck') sel.z = clamp(z0 + v / 2, v / 2, Math.max(v / 2, hull.L - v / 2)); }
  cancelAnimationFrame(pending); pending = requestAnimationFrame(refresh); };
const slid = () => { if (!sliding) return; sliding = false; framed += ' '; cancelAnimationFrame(pending); pending = requestAnimationFrame(refresh); };
for (const id of ['edit', 'list']) { $(id).addEventListener('input', slide); $(id).addEventListener('change', slid); }
$('rail').onclick = e => { const b = e.target.closest('button'); if (b) openGroup(b.dataset.g); }; $('fold').onclick = () => { if (tour) return endTour(); document.body.classList.add('folded'); drawer(); };
$('views').onclick = e => { if (e.target.dataset.v) setView(e.target.dataset.v); }; $('looks').onclick = e => { if (e.target.dataset.v) { look = e.target.dataset.v; press('looks', look); tint(); } };
$('undo').onclick = () => travel(past, future); $('redo').onclick = () => travel(future, past); $('more').onclick = () => { const on = $('more').getAttribute('aria-expanded') !== 'true'; $('more').setAttribute('aria-expanded', on); $('more').textContent = on ? 'Less' : 'More'; $('block').classList.toggle('all', on); };
$('shipname').onchange = e => change(() => S.name = e.target.value.trim().slice(0, 28) || 'New ship');
addEventListener('keydown', e => {
  if (e.target.matches('input:not([type=range]),textarea') || document.querySelector('dialog[open]')) return; const k = e.key.toLowerCase(), c = e.ctrlKey || e.metaKey;
  if (c && (k === 'z' || k === 'y')) { e.preventDefault(); return k === 'y' || e.shiftKey ? travel(future, past) : travel(past, future); } if (c) return;
  if (k === 'escape') { if (drag) endDrag(false); sel = null; build(); return ui(); } if (k === 'r' && drag?.q && !drag.sec) { drag.turned = true; drag.q.r = (drag.q.r + 1) % 4; return; } if (!sel || drag || e.target.matches('input')) return;
  if (k === 'delete' || k === 'backspace') { e.preventDefault(); act.del(); } else if (k === 'r' && !isSec(sel)) act.turn(); else if (k === 'd') act.copy();
  else if (k.startsWith('arrow') && !isSec(sel) && !e.target.closest('#list,#rail')) { e.preventDefault(); const d = PIECES[sel.t].kind, [x, z] = { arrowup: [-.5, 0], arrowdown: [.5, 0], arrowleft: [0, -.5], arrowright: [0, .5] }[k]; if (['deck', 'mast', 'item', 'low'].includes(d)) { const oz = sel.z, m = sel; trySet(q => { q.z += z; if (d === 'item' || d === 'low') q.x += x; }); if (d === 'mast' && m.z !== oz) { /* its sails come along */ } } }
});

/* ---------- water ---------- */
const seaN = 64, seaW = 70, seaGeo = new THREE.PlaneGeometry(seaW, seaW, seaN, seaN).rotateX(-Math.PI / 2), seaIdx = []; for (let j = 0; j <= seaN; j++) for (let i = 0; i <= seaN; i++) { const a = j * (seaN + 1) + i; if (i < seaN) seaIdx.push(a, a + 1); if (j < seaN) seaIdx.push(a, a + seaN + 1); }
const seaLines = new THREE.BufferGeometry(); seaLines.setAttribute('position', seaGeo.attributes.position); seaLines.setIndex(seaIdx);
const water = new THREE.Group(); water.add(new THREE.Mesh(seaGeo, new THREE.MeshBasicMaterial({ color: '#2fc4c9', transparent: true, opacity: .16, side: THREE.DoubleSide, depthWrite: false })), new THREE.LineSegments(seaLines, new THREE.LineBasicMaterial({ color: '#8ff3ea', transparent: true, opacity: .2, depthWrite: false }))); water.visible = false; scene.add(water);
let trial = null, amp = 0, phase = 0;
function setSea(s) { sea = s; trial = s === 'storm' && body ? { t: 0 } : null; $('trial').hidden = !trial; water.visible = s !== 'dock'; if (body) pose = { ...(rest.over || rest.sunk ? P.newPose(body) : rest.pose), vy: 0, vr: .02, vp: 0 }; amp = 0; dims.visible = s === 'dock'; annotate(hull, true); press('seas', s); }
$('seas').onclick = e => { if (e.target.dataset.v) setSea(e.target.dataset.v); };
function simulate(dt) {
  const [a, rate] = P.SEAS[sea === 'storm' ? 'storm' : 'calm']; amp += ((still && sea === 'calm' ? 0 : a) - amp) * Math.min(1, dt * .8); phase += dt * rate; P.step(body, pose, dt, (x, z) => P.waveHeight(x, z, phase, amp, 1));
  if (!hull.closed) pose.y -= dt * .25; // an open hull fills up
  if (trial && !trial.done) { trial.t += dt; const over = Math.abs(pose.roll) > 1.35, down = P.heightOf(body, pose, 0, 0, 0) < -2; trial.done = over || down ? `${down && !over ? 'Sank' : 'Capsized'} after ${trial.t.toFixed(0)} s` : trial.t > 25 ? 'Survived the storm' : ''; $('trial').textContent = trial.done || `Storm test: ${Math.ceil(25 - trial.t)} s to go`; if (trial.done && tour) { tour.tested = true; drawer(); } }
}
let last = 0;
function loop(t) {
  requestAnimationFrame(loop); let dt = Math.min(.1, (t - last) / 1000 || 0); last = t;
  if (sea !== 'dock' && pose) { while (dt > 0) { simulate(Math.min(dt, 1 / 50)); dt -= 1 / 50; } pivot.position.y = pose.y; pivot.rotation.set(pose.pitch, 0, pose.roll); ship.position.set(-body.cg.x, -body.cg.y, -body.cg.z);
    const a = seaGeo.attributes.position; for (let i = 0; i < a.count; i++) a.setY(i, P.waveHeight(a.getX(i), a.getZ(i), phase, amp, 1)); a.needsUpdate = true;
  } else { pivot.position.y = 0; pivot.rotation.set(0, 0, 0); ship.position.set(0, 0, 0); }
  controls.update(); renderer.render(scene, cam); placeTags();
}

/* ---------- the guide ---------- */
const TOUR = 'shipyard2.guide';
function goTo(i) { tour.i = i; sel = null; if (sea !== 'dock') setSea('dock'); build(); ui(); }
function startTour() { // the ship on the sheet is kept in the saved list first
  if (S.hull.length && !PRESETS.some(p => encode(preset(p)).length === encode(S).length)) { const f = store.get(KEY, []); if (!f.some(s => JSON.stringify(s.parts) === JSON.stringify(S.parts) && s.name === S.name)) { f.unshift(clone(S)); store.set(KEY, f.slice(0, 40)); toast(`${S.name} is saved under Ships`); } }
  tour = { i: 0 }; document.body.classList.remove('folded'); load({ name: 'My first ship', hull: [], parts: [] }); past = []; future = []; ui();
}
function endTour() { store.set(TOUR, 1); tour = null; group = 'Hull'; document.body.classList.remove('folded'); if (sea !== 'dock') setSea('dock'); build(); ui(); }
$('back').onclick = () => goTo(tour.i - 1); $('next').onclick = () => tour.i < Learn.steps.length - 1 ? goTo(tour.i + 1) : endTour();
$('list').addEventListener('click', e => { if (e.target.id === 'trystorm') setSea('storm'); });
$('guide').onclick = startTour; $('guided').onclick = () => { $('hello').close(); startTour(); }; $('free').onclick = () => $('hello').close(); $('hello').onclose = () => store.set(TOUR, 1);

/* ---------- saving and sharing ---------- */
const load = s => { const n = clean(s); change(() => { S = n; sel = null; }); setSea('dock'); setView(view); };
const encode = s => { const b = new TextEncoder().encode(JSON.stringify(s)); let t = ''; for (const c of b) t += String.fromCharCode(c); return 'SHIP2.' + btoa(t); };
const decode = t => { const s = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(t.trim().replace(/^SHIP2\./, '').replace(/\s/g, '')), c => c.charCodeAt(0)))); if (!Array.isArray(s.hull)) throw 0; return s; };
const say = t => $('fleetmsg').textContent = t, KEY = 'shipyard2.fleet';
function fleet() { $('saved').innerHTML = store.get(KEY, []).map((s, i) => `<div class="ship"><button data-i="${i}">${esc(s.name)}</button><button data-x="${i}" aria-label="Delete ${esc(s.name)}">Delete</button></div>`).join('') || '<p>No saved ships yet.</p>'; }
$('openfleet').onclick = () => { say(''); fleet(); $('code').value = encode(S); $('fleet').showModal(); };
$('presets').innerHTML = PRESETS.map((s, i) => `<button data-i="${i}">${s.label}</button>`).join(''); $('presets').onclick = e => { const i = e.target.dataset.i; if (i) { if (tour) endTour(); load(preset(PRESETS[i])); $('fleet').close(); } };
$('saveship').onclick = () => { const f = store.get(KEY, []), i = f.findIndex(s => s.name === S.name); i < 0 ? f.unshift(S) : f[i] = S; say(store.set(KEY, f.slice(0, 40)) ? `Saved ${S.name}.` : 'This browser would not save it. Copy the code instead.'); fleet(); };
$('saved').onclick = e => { const f = store.get(KEY, []), { i, x } = e.target.dataset; if (i) { if (tour) endTour(); load(f[i]); $('fleet').close(); } if (x) { f.splice(x, 1); store.set(KEY, f); fleet(); } };
$('copycode').onclick = async () => { $('code').value = encode(S); try { await navigator.clipboard.writeText($('code').value); say('Copied.'); } catch { $('code').select(); say('Select the code above and copy it.'); } };
$('loadcode').onclick = () => { try { const d = decode($('code').value); if (tour) endTour(); load(d); $('fleet').close(); } catch { say('That code does not look right. Copy the whole thing.'); } };
/* claude.ai saves .zip but not .glb, so the model goes out in a plain (uncompressed) zip */
function zip(name, buf) {
  const d = new Uint8Array(buf), n = new TextEncoder().encode(name), le = (v, b) => Array.from({ length: b }, (_, i) => v >>> 8 * i & 255);
  let c = -1; for (const b of d) { c ^= b; for (let k = 0; k < 8; k++) c = c >>> 1 ^ (c & 1 ? 0xEDB88320 : 0); }
  const meta = [20, 0, 0, 0, 0, 0, 0, 0, 33, 0, ...le(~c, 4), ...le(d.length, 4), ...le(d.length, 4), ...le(n.length, 2), 0, 0], head = [80, 75, 3, 4, ...meta, ...n], dir = [80, 75, 1, 2, 20, 0, ...meta, ...Array(14).fill(0), ...n];
  return new Blob([new Uint8Array(head), d, new Uint8Array([...dir, 80, 75, 5, 6, 0, 0, 0, 0, 1, 0, 1, 0, ...le(dir.length, 4), ...le(head.length + d.length, 4), 0, 0])], { type: 'application/zip' });
}
function makeGLB() { const g = new THREE.Group(); g.name = S.name; for (const o of objs) { const m = new THREE.Mesh(o.children[0].geometry, solid); m.name = o.name; m.position.copy(o.position); m.rotation.copy(o.rotation); g.add(m); } return new Promise((ok, no) => new THREE.GLTFExporter().parse(g, ok, no, { binary: true })); }
(async () => {
  const dl = window.claude ? await window.claude.use?.('downloads') : { async save({ filename, data }) { const a = document.createElement('a'); a.href = URL.createObjectURL(data); a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 9e3); } }; // opened as a local file
  if (!dl) return; $('exports').hidden = false; const file = () => S.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'ship';
  const save = async (ext, data) => { try { await dl.save({ filename: `${file()}.${ext}`, data }); say('Saved.'); } catch (e) { say(e?.code === 'declined' ? 'Not saved.' : 'This view cannot save files. Try it in a browser on a computer.'); } };
  $('json').onclick = () => save('json', new Blob([JSON.stringify(S, null, 1)], { type: 'application/json' })); $('glb').onclick = async () => { let g; try { g = await makeGLB(); } catch { return say('The model could not be made.'); } save('zip', zip(file() + '.glb', g)); };
})();
window.shipyard = { get state() { return S; }, get rest() { return rest; }, get body() { return body; }, get plan() { return plan; }, get sel() { return sel; }, get tour() { return tour; }, encode: () => encode(S), load }; // for the console

/* ---------- start ---------- */
if (narrow.matches) document.body.classList.add('folded');
let wasW = 0, wasH = 0; new ResizeObserver(() => { fit(); const { clientWidth: w, clientHeight: h } = $('sheet'); if (hull && !drag && (Math.abs(w - wasW) > 60 || Math.abs(h - wasH) > 30)) setView(view, true); wasW = w; wasH = h; }).observe($('sheet'));
const start = d => { if (d?.S) { S = clean(d.S); past = d.past || []; tour = d.tour || null; } refresh(); fit(); setView('3d'); wasW = $('sheet').clientWidth; $('loading').remove(); requestAnimationFrame(loop); if (!d?.S && !store.get(TOUR, 0)) $('hello').showModal(); };
window.claude?.hot?.snapshot?.(() => ({ S, past: past.slice(-15), tour })); window.claude?.hot?.ready ? window.claude.hot.ready(start) : start(window.claude?.hot?.data);
}
