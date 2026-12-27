const tight = k => matchMedia('(max-width: 720px), (max-height: 520px)').matches ? k : 1;
// CS2 lineups: pick a map and a side, tap the spot where you stand, see where it goes, where to aim and how to throw.
const luEl = $('#lineups'), luMap = $('#lu-map'), luSide = $('#lu-side'), luPanel = $('#lu-panel');
const KIND = { smoke: 'Smoke', flash: 'Flash', molotov: 'Molotov', he: 'HE' };
const lu = { data: null, photos: new Set(), videos: new Set(), map: null, kind: 'all', side: localStorage.luSide === 'CT' ? 'CT' : 'T', group: null, one: null, big: false, gz: 1, ga: 0, mode: 'from', place: null, tap: null, spawn: null };
const stars = new Set(JSON.parse(localStorage.luStars || '[]'));
window.lineupsOpen = () => !luEl.hidden;
const el = (tag, cls, text) => { const x = document.createElement(tag); if (cls) x.className = cls; if (text !== undefined) x.textContent = text; return x; };
const icon = id => { const s = el('span', 'ic'); s.innerHTML = `<svg aria-hidden="true"><use href="#${id}"/></svg>`; return s; };
const kindIcon = k => { const s = el('span', 'ic'), i = el('img'); i.src = `nades/${k}.png`; i.alt = ''; s.append(i); return s; };
const MOVE = { step: 'Small step', walk: 'Walk', run: 'Run', w: 'Hold W' };
const walks = l => /\b(walk|run|step)[^.]*\b(until|to the|reach)/i.test(l.t);
function throwWords(l) {
  const w = [l.c === 'left' ? 'Left click' : l.c === 'right' ? 'Right click' : 'Left + right click'];
  if (l.m && l.j) w.push(MOVE[l.m]);
  w.push(l.j ? 'Jump throw' : l.m ? { step: 'Small step, then throw', walk: 'Throw while walking', run: 'Throw while running', w: 'Hold W and throw' }[l.m] : 'Stand still');
  return w;
}

async function lineups(on) {
  if (!on) { cinema.stop(); sky.drop(); luEl.classList.remove('on'); luEl.inert = true; setTimeout(() => { if (!luEl.classList.contains('on')) luEl.hidden = true; }, 300); return; }
  luFind.value = ''; luSearch(); luEl.hidden = false; luEl.inert = false; luEl.offsetWidth; luEl.classList.add('on');
  try {
    const got = await (await fetch('lineups.json')).json(), old = lu.photos.size + lu.videos.size;
    lu.photos = new Set(got.photos || []); lu.videos = new Set(got.videos || []); delete got.photos; delete got.videos;
    if (!lu.data || old !== lu.photos.size + lu.videos.size) { lu.data = got; drawMaps(); if (lu.map) drawLineups(); }
  } catch { luPanel.replaceChildren(el('p', 'lu-hint', 'The lineups did not load. Close this and try again.')); }
  if (!lu.map) screenOf('maps');
}
let leaving = 0;
function screenOf(name) { clearTimeout(leaving); leaving = 0; luEl.classList.remove('leaving'); luEl.dataset.screen = name; if (name === 'maps' && lu.data) countMine(); }
// Back to the maps: this map sinks away first.
function leaveMap() { if (leaving) return; luEl.classList.add('leaving'); leaving = setTimeout(() => screenOf('maps'), calm.matches ? 0 : 170); }
function drawMaps() {
  $('#lu-maps').replaceChildren(...Object.entries(lu.data).map(([id, m], i) => {
    const b = el('button', 'lu-pick glass'), pic = el('div', 'lu-thumb'), img = el('img');
    b.style.setProperty('--i', i); img.src = `maps/${id}.png`; img.alt = ''; crop(img, m); pic.append(img);
    b.append(pic, el('b', '', m.name), el('small', '', `${m.list.length} lineups`));
    b.onclick = () => openMap(id, pic);
    // The same map with only your favourites on it.
    const both = el('div', 'lu-pickbox'), my = el('button', 'lu-my'); my.dataset.map = id; my.append(icon('i-star'), el('span')); my.onclick = () => openMap(id, pic, true);
    both.append(b, my); return both;
  }));
  countMine();
}
const mine = id => lu.data[id].list.filter(l => stars.has(l.id));
function countMine() { for (const b of $('#lu-maps').querySelectorAll('.lu-my')) { const my = mine(b.dataset.map), n = my.length, t = my.filter(l => l.side === 'T').length; b.hidden = !n; b.setAttribute('aria-label', `Only my favourites, ${n}`); b.lastChild.textContent = t && t < n ? `${t} T · ${n - t} CT` : `${n} on ${t ? 'T' : 'CT'}`; } }
function crop(img, m) { const [x, y, w] = m.box; img.style.width = img.style.height = 100 / w + '%'; img.style.left = -x / w * 100 + '%'; img.style.top = -y / w * 100 + '%'; img.style.setProperty('--look', m.look); }
function openMap(id, from, onlyMine) {
  const r0 = from?.getBoundingClientRect();
  lu.map = id; lu.group = lu.one = lu.place = lu.tap = lu.spawn = null; lu.gz = 1; lu.ga = 0; mapZoom.reset(); for (const k of Object.values(luKeep)) k.clear(); $('#lu-pins').replaceChildren(); $('#lu-lines').replaceChildren(); drawAreas(); drawnSide = '';
  const m = lu.data[id], img = $('#lu-radar'); img.src = `maps/${id}.png`; crop(img, m);
  $('#lu-glow').style.backgroundImage = `url("maps/${id}.png")`;
  if (onlyMine) { const my = mine(id); lu.kind = 'star'; lu.mode = 'from'; if (!my.some(l => l.side === lu.side)) lu.side = localStorage.luSide = my[0].side; } else if (lu.kind === 'star') lu.kind = 'all';
  if (!m.list.some(l => l.side === lu.side && (l.k === lu.kind || lu.kind === 'star' && stars.has(l.id)))) lu.kind = 'all';
  screenOf('map'); drawLineups(); if (lu.mode === 'insta') { toSpawns(); drawPins(); }
  if (!r0) return;
  // The small map from the button grows into the big one.
  const clip = luMap.querySelector('.lu-clip'), r1 = clip.getBoundingClientRect();
  anim(clip, [{ transformOrigin: '0 0', transform: `translate(${r0.x - r1.x}px,${r0.y - r1.y}px) scale(${r0.width / r1.width})` }, { transformOrigin: '0 0', transform: 'none' }], 520);
  anim($('#lu-lines'), [{ opacity: 0 }, { opacity: 0, offset: .55 }, { opacity: 1 }], 720);
  anim($('#lu-pins'), [{ opacity: 0 }, { opacity: 0, offset: .4 }, { opacity: 1 }], 520);
}
// Three ways to look at a map: where you stand, where it should land, or straight from your spawn.
const kindOk = l => lu.kind === 'all' || (lu.kind === 'star' ? stars.has(l.id) : l.k === lu.kind);
const sameSide = () => lu.data[lu.map].list.filter(l => l.side === lu.side);
const lands = l => l.p.includes(lu.place) || !!lu.tap && Math.hypot(l.b[0] - lu.tap[0], l.b[1] - lu.tap[1]) < .045;
function inView() {
  const L = sameSide();
  if (lu.mode === 'to' && lu.tap) return L.filter(lands);
  if (lu.mode === 'insta') return L.filter(l => lu.spawn ? l.i === lu.spawn || l.w?.includes(lu.spawn) : l.i || l.w);
  return L;
}
const atRoot = () => lu.mode === 'to' ? !lu.tap : lu.mode === 'insta' && !lu.spawn;
const shown = () => atRoot() ? [] : inView().filter(kindOk);
const mySpawns = () => lu.data[lu.map].spawns.filter(x => x.side === lu.side);
const spawnName = id => id.replace(/^(T|CT)(\d+)$/, '$1 spawn $2');
const inPlace = (i, L) => L.filter(l => l.p.includes(i)).length;

// Lineups of one kind that are thrown from the same place share a bubble. Bubbles that would overlap are pushed apart.
function groups() {
  const size = (luMap.clientWidth || 700) * lu.gz, near = 30 * tight(.76) / size, out = [];
  for (const l of shown()) {
    let g = out.find(g => g.k === l.k && Math.hypot(g.x - l.a[0], g.y - l.a[1]) < near);
    if (!g) out.push(g = { k: l.k, x: l.a[0], y: l.a[1], list: [] });
    g.list.push(l); g.x = g.list.reduce((s, q) => s + q.a[0], 0) / g.list.length; g.y = g.list.reduce((s, q) => s + q.a[1], 0) / g.list.length;
  }
  return spread(out, 47 * tight(.76) / size, 24 * tight(.76) / size);
}
function spread(out, gap, edge) {
  for (let n = 0; n < 80; n++) for (let i = 0; i < out.length; i++) for (let j = i + 1; j < out.length; j++) {
    const a = out[i], b = out[j]; let dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
    if (d >= gap) continue;
    if (d < 1e-4) { dx = Math.cos(i + j); dy = Math.sin(i + j); d = 1; }
    const p = (gap - Math.min(d, gap)) / 2 + 1e-4; a.x -= dx / d * p; a.y -= dy / d * p; b.x += dx / d * p; b.y += dy / d * p;
  }
  for (const g of out) { g.x = Math.max(edge, Math.min(1 - edge, g.x)); g.y = Math.max(edge, Math.min(1 - edge, g.y)); }
  return out;
}
const at = (x, p) => { x.style.left = p[0] * 100 + '%'; x.style.top = p[1] * 100 + '%'; return x; };
const svg = (tag, set) => { const x = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const k in set) x.setAttribute(k, set[k]); return x; };
// A thin curve from the bubble to where the grenade lands, with a dot at the end.
function flight(out, g, l) {
  const [bx, by] = l.b, dx = bx - g.x, dy = by - g.y, f = v => (v * 1000).toFixed(1);
  if (!out.firstChild) out.append(svg('path', { pathLength: 1 }), svg('circle', { r: 6 }));
  const set = (x, o) => { for (const k in o) x.setAttribute(k, o[k]); };
  set(out.firstChild, { d: `M${f(g.x)} ${f(g.y)}Q${f((g.x + bx) / 2 + dy * .1)} ${f((g.y + by) / 2 - dx * .1)} ${f(bx)} ${f(by)}` });
  set(out.lastChild, { cx: f(bx), cy: f(by) });
}
function drawLineups() {
  const m = lu.data[lu.map], list = shown();
  $('#lu-title').textContent = m.name;
  for (const b of luEl.querySelectorAll('[data-side]')) b.setAttribute('aria-pressed', b.dataset.side === lu.side);
  for (const b of luEl.querySelectorAll('[data-kind]')) {
    const k = b.dataset.kind, n = inView().filter(l => k === 'all' || (k === 'star' ? stars.has(l.id) : l.k === k)).length;
    b.setAttribute('aria-pressed', lu.kind === k); b.disabled = !n && lu.kind !== k; b.querySelector('small').textContent = n;
  }
  for (const b of luSide.querySelectorAll('[data-mode]')) b.setAttribute('aria-pressed', b.dataset.mode === lu.mode);
  luSide.classList.toggle('one', !!lu.one); luEl.dataset.mode = lu.mode; slideTo($('#lu-mode')); slideTo($('#lu-side-pick')); slideTo($('#lu-kinds'));
  drawPins(); sky.follow(); drawSide(list); cinema.follow();
  if (lu.one) mapZoom.see([[lu.group ? lu.group.x : lu.one.a[0], lu.group ? lu.group.y : lu.one.a[1]], lu.one.b]);
  else if (lu.group) mapZoom.see([[lu.group.x, lu.group.y], ...lu.group.list.map(l => l.b)]);
}
// What is on the map stays the same element from one drawing to the next, so it can glide, grow and fade.
const luKeep = { name: new Map(), spawn: new Map(), pin: new Map(), line: new Map(), to: new Map(), dot: new Map() };
function keeper(map, parent) {
  const seen = new Set();
  return {
    get(key, make) { seen.add(key); let x = map.get(key); if (!x) { map.set(key, x = make()); parent.append(x); } return x; },
    done() { for (const [k, x] of map) if (!seen.has(k)) { map.delete(k); x.classList.add('bye'); setTimeout(() => x.remove(), 240); } },
  };
}
function drawPins() {
  const box = $('#lu-pins'), pins = keeper(luKeep.pin, box), lines = keeper(luKeep.line, $('#lu-lines')), tos = keeper(luKeep.to, box), dots = keeper(luKeep.dot, box);
  const all = groups(); lu.spots = all;
  const mine = lu.group && all.find(g => g.k === lu.group.k && (lu.one ? g.list.includes(lu.one) : g.list.some(l => lu.group.list.includes(l))));
  if (mine) lu.group = mine;
  luMap.classList.toggle('chosen', !!mine);
  let fresh = 0;
  all.forEach(g => {
    const b = g.pin = at(pins.get(g.list[0].id, () => {
      const x = el('button', `lu-pin new ${g.k}`); x.style.setProperty('--i', Math.min(fresh++, 40)); x.append(kindIcon(g.k), el('small'));
      x.addEventListener('animationend', () => x.classList.remove('new'), { once: true }); return x;
    }), [g.x, g.y]);
    b.lastChild.textContent = g.list.length; b.lastChild.hidden = g.list.length < 2;
    b.setAttribute('aria-label', `${KIND[g.k]} from here to ${[...new Set(g.list.map(l => l.n))].join(', ')}`);
    b.classList.toggle('on', g === mine);
    b.onclick = () => { lu.group = g; lu.one = g.list.length === 1 ? g.list[0] : null; drawLineups(); };
    g.list.forEach((l, n) => {
      const on = !lu.one || lu.one === l, f = lines.get(l.id, () => svg('g', { class: l.k })), was = f.classList.contains('strong');
      flight(f, g, l);
      f.classList.toggle('off', !!mine && g !== mine); f.classList.toggle('strong', g === mine && on); f.classList.toggle('faint', g === mine && !on);
      if (g !== mine) return;
      // The chosen throw is drawn from your hand to where it lands.
      if (on && !was) anim(f.firstChild, [{ strokeDasharray: '1 1', strokeDashoffset: 1 }, { strokeDasharray: '1 1', strokeDashoffset: 0 }], 480);
      const t = at(tos.get(l.id, () => { const x = el('button', `lu-to ${l.k}`); x.append(el('span')); x.setAttribute('aria-label', `Lands at ${l.n}`); return x; }), l.b);
      t.classList.toggle('dim', !on); t.classList.toggle('on', lu.one === l);
      t.firstChild.textContent = n + 1; t.firstChild.hidden = g.list.length < 2;
      t.onclick = () => { lu.one = l; drawLineups(); };
      // The bubble may have been pushed aside a little: then a dot marks the exact spot.
      if (on && Math.hypot(g.x - l.a[0], g.y - l.a[1]) * luMap.clientWidth * lu.gz > 24) at(dots.get(l.id, () => el('i', 'lu-dot')), l.a);
    });
  });
  for (const k of [pins, lines, tos, dots]) k.done();
  drawNames(box); drawSpawns(box);
}
// The named parts of the map, from the game itself.
function drawAreas() {
  $('#lu-areas').replaceChildren(...lu.data[lu.map].places.map(p => { const g = svg('g', {}); for (const h of p.h) { let d = ''; for (let i = 0; i < h.length; i += 2) d += (i ? 'L' : 'M') + (h[i] * 1000).toFixed(0) + ' ' + (h[i + 1] * 1000).toFixed(0); g.append(svg('path', { d: d + 'Z' })); } return g; }));
}
// Where a name may go when its own place is taken, nearest first: [half widths sideways, heights down].
const SHIFT = [0, .5, .8, 1, 1.2, 1.5, 1.8].flatMap(x => [0, 1, 2, 3].flatMap(y => [[x, y], [-x, y], [x, -y], [-x, -y]])).sort((a, b) => Math.hypot(a[0], a[1]) - Math.hypot(b[0], b[1]));
// Big areas give way to real callouts like Heaven or Camera.
const wide = p => /spawn|^mid$|outside|upper|lower|street|alley|water|canal/i.test(p.n) ? 1 : /site$/i.test(p.n) ? -1 : 0;
function drawNames(box) {
  const names = keeper(luKeep.name, box), places = lu.data[lu.map].places, size = (luMap.clientWidth || 700) * lu.gz, on = lu.mode === 'to';
  const L = on ? sameSide().filter(kindOk) : [], put = [], turned = (p, a) => { const x = p[0] - .5, y = p[1] - .5, c = Math.cos(a), s = Math.sin(a); return [.5 + x * c - y * s, .5 + x * s + y * c]; };
    // On a turned map a name may use the whole picture, but does not leave it. Zoomed in, the rest is a drag away.
    const f = $('#lu-frame'), ox = lu.ga ? lu.gz > 1.05 ? .2 : Math.max(0, f.clientWidth / size - 1) / 2 : 0, oy = lu.ga ? lu.gz > 1.05 ? .2 : Math.max(0, f.clientHeight / size - 1) / 2 : 0;
  [...$('#lu-areas').children].forEach((g, i) => { g.classList.toggle('some', on && inPlace(i, L) > 0); g.classList.toggle('on', on && lu.place === i); });
  luMap.classList.toggle('naming', on && !lu.tap);
  if (on) places.map((p, i) => ({ p, i, n: inPlace(i, L) })).filter(x => !lu.tap || x.i === lu.place).sort((a, b) => !!b.n - !!a.n || wide(a.p) - wide(b.p) || b.n - a.n).forEach(({ p, i, n }) => {
    // Names that would cover a more useful one wait until you zoom in.
    const w = (p.n.length * (lu.ga ? 8 : 7.6) + (n ? 46 : 22) + (lu.ga ? 6 : 0)) * tight(.82) / size / 2, h = 17 * tight(.82) / size, free = ([x, y]) => !put.some(q => Math.abs(q.x - x) < q.w + w && Math.abs(q.y - y) < q.h + h);
    // Names with throws may move a little to fit.
    const home = turned(p.l, lu.ga), spot = SHIFT.slice(0, n ? 99 : 1).map(([a, b]) => [Math.max(w - ox, Math.min(1 - w + ox, home[0] + a * w)), Math.max(h - oy, Math.min(1 - h + oy, home[1] + b * h * 1.05))]).find(free);
    if (!spot) return;
    const [x, y] = spot;
    put.push({ x, y, w, h });
    const b = at(names.get(i, () => { const e = el('button', 'lu-name'); e.append(el('span', '', p.n), el('small')); return e; }), turned([x, y], -lu.ga));
    b.lastChild.textContent = n; b.lastChild.hidden = !n; b.classList.toggle('none', !n); b.classList.toggle('on', lu.place === i);
    b.onclick = () => pickPlace(i, p.l);
  });
  names.done();
}
function drawSpawns(box) {
  const keep = keeper(luKeep.spawn, box);
  if (lu.mode === 'insta') {
    const size = (luMap.clientWidth || 700) * lu.gz, L = sameSide(), all = spread(mySpawns().map(s => ({ s, x: s.a[0], y: s.a[1] })), 45 * tight(.76) / size, 23 * tight(.76) / size);
    for (const { s, x, y } of all) {
      if (lu.spawn && lu.spawn !== s.id) continue;
      const b = at(keep.get(s.id, () => { const e = el('button', 'lu-spawn'); e.append(el('span', '', s.id.replace(/\D/g, ''))); return e; }), [x, y]);
      b.setAttribute('aria-label', spawnName(s.id)); b.classList.toggle('none', !L.some(l => l.i === s.id)); b.classList.toggle('on', lu.spawn === s.id); b.onclick = () => pickSpawn(s.id);
    }
  }
  keep.done();
}
function pickPlace(i, tap) { lu.place = i; lu.tap = tap; lu.group = lu.one = null; drawLineups(); if (shown().length) mapZoom.see(shown().flatMap(l => [l.a, l.b])); }
// Any spot will do: the smallest named part under your finger, or just what lands close to it.
function tapPlace(x, y) {
  const hit = (h, x, y) => { let c = false; for (let i = 0, j = h.length - 2; i < h.length; j = i, i += 2) if ((h[i + 1] > y) !== (h[j + 1] > y) && x < (h[j] - h[i]) * (y - h[i + 1]) / (h[j + 1] - h[i + 1]) + h[i]) c = !c; return c; };
  const size = h => { let a = 0; for (let i = 0, j = h.length - 2; i < h.length; j = i, i += 2) a += h[j] * h[i + 1] - h[i] * h[j + 1]; return Math.abs(a); };
  const L = sameSide().filter(kindOk), found = lu.data[lu.map].places.map((p, i) => { const h = p.h.filter(h => hit(h, x, y)); return h.length && { i, some: inPlace(i, L) > 0, size: Math.min(...h.map(size)) }; }).filter(Boolean).sort((a, b) => b.some - a.some || a.size - b.size);
  pickPlace(found.length ? found[0].i : null, [x, y]);
}
function toSpawns() { const s = mySpawns(); if (s.length) mapZoom.show(s.map(x => x.a)); }
function pickSpawn(id) { lu.spawn = id; lu.group = lu.one = null; mapZoom.home(); drawLineups(); }
function luView(m) { if (m === lu.mode) return; lu.mode = m; lu.group = lu.one = lu.place = lu.tap = lu.spawn = null; if (m === 'insta') toSpawns(); else mapZoom.home(); drawLineups(); }
function row(l, group) {
  const b = el('button', 'lu-row'), t = el('span', 'lu-t'); t.append(el('b', '', l.n), el('small', '', throwWords(l).join(' · ')));
  if (l.i && lu.mode !== 'insta') t.lastChild.textContent += ` · ${spawnName(l.i)}`;
  b.append(group ? el('span', 'lu-no', group.list.indexOf(l) + 1) : kindIcon(l.k), t); if (stars.has(l.id)) b.append(icon('i-star')); b.classList.add(l.k);
  b.onclick = () => { lu.group = group || lu.spots.find(g => g.list.includes(l)); lu.one = l; drawLineups(); };
  return b;
}
let drawnSide = '', sideDepth = 0;
// New content comes in from the right when you go deeper, from the left when you go back.
function sideMoved() {
  const key = [lu.map, lu.side, lu.kind, lu.mode, lu.place, lu.tap && lu.place === null && lu.tap.join('/'), lu.spawn, lu.group && lu.group.list[0].id, lu.one?.id].join(), depth = lu.one ? 3 : lu.group ? 2 : lu.tap || lu.spawn ? 1 : 0, first = !drawnSide;
  if (key === drawnSide) return;
  const from = depth < sideDepth ? -26 : 26; drawnSide = key; sideDepth = depth; luSide.scrollTop = 0;
  if (first) return;
  const parts = [...luPanel.children].flatMap(x => /lu-(list|cards)/.test(x.className) ? [...x.children].slice(0, 14) : [x]);
  parts.forEach((x, i) => anim(x, [{ opacity: 0, transform: `translateX(${from}px)` }, { opacity: 1, transform: 'none' }], 360, { delay: i * 18, fill: 'backwards' }));
}
function drawSide(list) { fillSide(list); sideMoved(); }
const rows = (box, list) => { const r = el('div', 'lu-list'); list.forEach(x => r.append(row(x))); box.append(r); };
function sideTo(box, list) {
  const places = lu.data[lu.map].places, L = sameSide().filter(kindOk);
  if (!lu.tap) {
    box.append(el('h3', '', 'Tap where it should land'), el('p', 'lu-hint', 'Anywhere on the map works. The number is how many throws go there.'));
    const r = el('div', 'lu-list');
    places.map((p, i) => ({ p, i, n: inPlace(i, L) })).filter(x => x.n).sort((a, b) => b.n - a.n || a.p.n.localeCompare(b.p.n)).forEach(({ p, i, n }) => { const b = el('button', 'lu-row slim'), t = el('span', 'lu-t'); t.append(el('b', '', p.n)); b.append(t, el('span', 'lu-no', n)); b.onclick = () => pickPlace(i, p.l); r.append(b); });
    box.append(r); return;
  }
  box.append(el('h3', '', lu.place === null ? 'Near this spot' : places[lu.place].n));
  const other = lu.side === 'T' ? 'CT' : 'T', n = lu.data[lu.map].list.filter(l => l.side === other && kindOk(l) && lands(l)).length;
  box.append(el('p', 'lu-hint', list.length ? `${list.length} ${list.length === 1 ? 'throw lands' : 'throws land'} here. Pick one, or tap beside it to see every name again.` : `No ${lu.side} throw lands here yet.${n ? ` ${other} side has ${n}.` : ''}`));
  rows(box, list);
}
function sideInsta(box, list) {
  const L = sameSide().filter(kindOk);
  if (!lu.spawn) {
    box.append(el('h3', '', 'Which spawn do you have?'), el('p', 'lu-hint', L.some(l => l.i) ? 'Pick the picture that matches what you see when you spawn.' : `There are no instant ${lu.side} throws on ${lu.data[lu.map].name} yet.`));
    const r = el('div', 'lu-cards');
    for (const s of mySpawns()) {
      const n = L.filter(l => l.i === s.id).length, w = L.filter(l => l.w?.includes(s.id)).length, b = el('button', 'lu-card' + (n || w ? '' : ' none'));
      b.append(ground(s.id), el('span', 'lu-no', s.id.replace(/\D/g, '')), el('small', '', n ? `${n} instant` : w ? `${w} close by` : 'None yet')); b.setAttribute('aria-label', `${spawnName(s.id)}, ${n} instant throws`); b.onclick = () => pickSpawn(s.id); r.append(b);
    }
    box.append(r); return;
  }
  const now = list.filter(l => l.i === lu.spawn), near = list.filter(l => l.i !== lu.spawn), top = el('div', 'lu-ground'); top.append(ground(lu.spawn), el('b', '', spawnName(lu.spawn)));
  box.append(top, el('h3', '', now.length ? 'Throw right away' : 'No instant throw here yet')); if (now.length) rows(box, now);
  if (near.length) { box.append(el('h3', '', 'A few steps away')); rows(box, near); }
}
// What you see when you spawn there, before you move the mouse.
function ground(id) {
  const key = `spawn-${lu.map}-${id}`, s = el('span', 'lu-pic');
  if (lu.photos.has(key)) { const i = el('img'); i.src = `photo/${key}.jpg`; i.alt = ''; s.append(i); } else s.append(icon('i-shot'));
  return s;
}
function fillSide(list) {
  const box = document.createDocumentFragment(), l = lu.one;
  if (!l && !lu.group && lu.mode === 'to') { sideTo(box, list); luPanel.replaceChildren(box); return; }
  if (!l && !lu.group && lu.mode === 'insta') { sideInsta(box, list); luPanel.replaceChildren(box); return; }
  if (!l) {
    const g = lu.group;
    box.append(el('h3', '', g ? 'Where should it go?' : 'Tap where you stand'));
    if (!g && !list.length && lu.kind === 'star') { box.replaceChildren(el('h3', '', 'No favourites here'), el('p', 'lu-hint', 'Open a lineup and tap its star, or switch between T and CT.')); luPanel.replaceChildren(box); return; }
    if (!g) box.append(el('p', 'lu-hint', 'The line shows where it lands. A number means more throws from that spot. Pinch the map to zoom in.'));
    const r = el('div', 'lu-list'); (g ? g.list : list).forEach(x => r.append(row(x, g))); box.append(r);
    luPanel.replaceChildren(box); return;
  }
  const head = el('div', 'lu-head ' + l.k), t = el('div', 'lu-t'); t.append(el('b', '', l.n), el('small', '', `${KIND[l.k]} · ${l.side} side`));
  const star = el('button', 'lu-star round'); star.append(icon('i-star')); star.setAttribute('aria-label', 'Favourite'); star.setAttribute('aria-pressed', stars.has(l.id));
  star.onclick = () => { stars.has(l.id) ? stars.delete(l.id) : stars.add(l.id); localStorage.luStars = JSON.stringify([...stars]); drawLineups(); };
  head.append(kindIcon(l.k), t, star);
  const thrown = lu.photos.has(l.id + '-throw'), top = lu.photos.has(l.id + '-top'), shots = el('div', 'lu-shots'), no = n => String(n + top);
  if (top) shots.append(shotTop(l));
  shots.append(shot(l.id, thrown || top ? no(1) : '', !top && (thrown || walks(l)) ? 'Start here' : 'Aim here')); if (thrown) shots.append(shot(l.id + '-throw', no(2), 'Throw now'));
  const chips = el('div', 'lu-chips'); throwWords(l).forEach(w => chips.append(el('span', 'glass', w)));
  const dl = el('dl');
  dl.append(el('dt', '', 'Stand'), el('dd', '', l.i ? `${walks(l) ? 'Start on' : 'Right on'} ${spawnName(l.i)}.${l.s ? ' ' + l.s : ''}` : l.s || 'On the white dot on the map.'), el('dt', '', 'Aim'), el('dd', '', l.t || (lu.photos.has(l.id) ? 'Put your crosshair where the photo shows it.' : 'The photo will show it.')));
  const tips = [walks(l) && (thrown ? `Keep your mouse still while you walk from picture ${no(1)} to picture ${no(2)}.` : 'The picture shows the start. Keep your mouse still while you walk.'), l.m === 'step' && l.j && 'Small step: tap W and jump throw right after.', l.u && 'The original leaves out how to jump. The lineups next to it use a small step, so try that first.'].filter(Boolean);
  if (tips.length) dl.append(el('dt', '', 'Tip'), el('dd', '', tips.join(' ')));
  const above = el('button', 'lu-above to-sky'); above.append(icon('i-find'), sky.on ? 'Back to the map' : 'See it from above'); above.onclick = () => { if (sky.on) sky.close(); else sky.open(); drawLineups(); };
  box.append(head); if (lu.videos.has(l.id)) { const v = el('button', 'lu-above'); v.append(icon('i-play'), 'Watch it again'); v.onclick = () => cinema.play(l.id); box.append(v); }
  if (sky.can()) box.append(above); box.append(shots, chips, dl);
  if (lu.group?.list.length > 1) {
    const n = lu.group.list, i = n.indexOf(l), nav = el('div', 'lu-nav');
    for (const [d, id, text] of [[-1, 'i-left', 'Previous throw'], [1, 'i-right', 'Next throw']]) { const b = el('button', 'round glass'); b.append(icon(id)); b.setAttribute('aria-label', text); b.onclick = () => { lu.one = n[(i + d + n.length) % n.length]; drawLineups(); }; nav.append(b); }
    nav.insertBefore(el('span', '', `${i + 1} of ${n.length} from here`), nav.lastChild); box.append(nav);
  }
  luPanel.replaceChildren(box);
}
// One picture, close to the crosshair so the spot is easy to see, with the whole screen small in the corner.
function shot(id, n, label) {
  const b = el('button', 'lu-photo');
  if (!lu.photos.has(id)) { b.disabled = true; b.append(icon('i-shot'), el('span', '', 'No photo yet')); return b; }
  const img = el('img', 'near'), all = el('span', 'lu-all'), small = el('img'), tag = el('span', 'lu-tag'); img.src = small.src = `photo/${id}.jpg`; img.alt = label; small.alt = '';
  all.append(small); if (n) tag.append(el('b', '', n)); tag.append(label); b.append(img, el('i'), all, tag); b.setAttribute('aria-label', `${label}, show the whole photo`); b.onclick = () => bigPhoto(id, b); return b;
}
// The same spot from straight above: it is exactly in the middle, north is up like on the map, and the arrow points where you throw.
function shotTop(l) {
  const id = l.id + '-top', b = el('button', 'lu-photo top'), img = el('img', 'near'), tag = el('span', 'lu-tag'), way = () => { const w = el('span', 'lu-way'); w.style.rotate = `calc(var(--turn, 0rad) + ${90 - (l.y ?? Math.atan2(l.a[1] - l.b[1], l.b[0] - l.a[0]) * 180 / Math.PI)}deg)`; return w; };
  img.src = `photo/${id}.jpg`; img.alt = 'From above'; tag.append(el('b', '', '1'), walks(l) ? 'Start here' : 'Stand here'); b.append(img, way(), el('i'), tag); b.setAttribute('aria-label', 'The spot seen from above, show it bigger'); b.onclick = () => bigPhoto(id, b, way()); return b;
}
// A round magnifier in the corner: the crosshair is tiny on a photo of the whole screen.
function lens(id) { const z = el('span', 'lens'); z.style.backgroundImage = `url(photo/${id}.jpg)`; return z; }
// The photo grows out of the small one and goes back into it.
let bigFrom = null;
function bigPhoto(l, from, way) {
  if (from) bigFrom = from;
  const b = $('#lu-big'), img = b.querySelector('img'), small = bigFrom?.isConnected ? bigFrom : luSide.querySelector('.lu-photo');
  if (!l && !lu.big) return;
  lu.big = !!l; if (l) { img.src = `photo/${l}.jpg`; b.querySelectorAll('.lens, .lu-way').forEach(x => x.remove()); b.append(way || lens(l)); b.classList.toggle('top', !!way); b.hidden = false; }
  const W = b.clientWidth, H = b.clientHeight, w = Math.min(W, H * 16 / 9), r = small?.getBoundingClientRect(), o = luEl.getBoundingClientRect();
  // Not in one transform: a picture from above can be turned, and that would turn its way across the screen too.
  const away = r ? { translate: `${r.x + r.width / 2 - o.x - W / 2}px ${r.y + r.height / 2 - o.y - H / 2}px`, scale: r.width / w } : { translate: '0px 0px', scale: .7 }, here = { translate: '0px 0px', scale: 1 };
  const dir = l ? [away, here] : [here, away], fade = l ? [0, 1] : [1, 0], ms = l ? 420 : 300;
  for (const x of b.getAnimations({ subtree: true })) x.cancel();
  anim(img, dir, ms); anim(b, { backgroundColor: fade.map(v => `rgb(0 0 0 / ${v})`) }, ms);
  for (const x of b.querySelectorAll('i, .lens, .lu-way')) anim(x, { opacity: l ? [0, 0, 1] : [1, 0, 0] }, ms);
  if (l) return;
  setTimeout(() => { if (!lu.big) b.hidden = true; }, calm.matches ? 0 : ms - 20);
}
$('#lu-big').onclick = () => bigPhoto(null);
function luBack() {
  if (cinema.on) return cinema.stop();
  if (lu.big) return bigPhoto(null);
  if (sky.on) { sky.close(); return drawLineups(); }
  if (luEl.dataset.screen === 'maps') return;
  if (lu.one && lu.group?.list.length > 1) lu.one = null; else if (lu.group) lu.group = lu.one = null; else if (lu.tap) { lu.tap = lu.place = null; mapZoom.home(); } else if (lu.spawn) { lu.spawn = null; toSpawns(); } else { lu.map = null; return leaveMap(); }
  drawLineups();
}
$('#lu-back').onclick = luBack;
$('#lu-kinds').onclick = e => { const k = e.target.closest('[data-kind]')?.dataset.kind; if (!k) return; lu.kind = k; lu.group = lu.one = null; drawLineups(); };
$('#lu-side-pick').onclick = e => { const s = e.target.closest('[data-side]')?.dataset.side; if (!s) return; if (s === lu.side) return; lu.side = localStorage.luSide = s; lu.group = lu.one = lu.spawn = null; if (lu.mode === 'insta') toSpawns(); drawLineups(); };
$('#lu-mode').onclick = e => { const m = e.target.closest('[data-mode]')?.dataset.mode; if (m) luView(m); };
luMap.onclick = e => {
  if (e.target.closest('button')) return;
  // Where it lands: a tap beside what you chose brings back every name.
  if (lu.mode === 'to' && lu.tap) { lu.tap = lu.place = lu.group = lu.one = null; mapZoom.home(); return drawLineups(); }
  if (lu.mode === 'to') { return tapPlace(...mapZoom.spot(e.clientX, e.clientY)); }
  if (lu.group) { lu.group = lu.one = null; drawLineups(); } };
function lineupsKey(e) {
  if (luEl.hidden) return false;
  if (e.key === 'Escape') { e.preventDefault(); if (luFind.value || document.activeElement === luFind) { luFind.value = ''; luFind.blur(); luSearch(); } else luBack(); }
  else if (e.key === '/' && document.activeElement !== luFind) { e.preventDefault(); luFind.focus(); }
  else if (e.key === 'Enter' && document.activeElement === luFind) $('#lu-found button')?.click();
  return true;
}
/* ---------- search ---------- */
// Every map at once, the open one first. All words have to fit: the name, the place, the kind, the side or the map.
const luFind = $('#lu-find'), luFound = $('#lu-found');
const MORE = { smoke: 'smoke smokes', flash: 'flash flashes flashbang popflash', molotov: 'molotov molly molo incendiary fire', he: 'he nade grenade frag' };
const plain = t => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
let hay = null;
function haystack() {
  if (hay?.data === lu.data) return hay; hay = []; hay.data = lu.data;
  for (const [map, m] of Object.entries(lu.data)) {
    m.places.forEach((p, i) => { const n = m.list.filter(l => l.p.includes(i)).length; if (n) hay.push({ map, place: i, n, name: plain(p.n), words: plain(`${p.n} ${m.name}`).split(' ') }); });
    for (const l of m.list) hay.push({ map, l, name: plain(l.n), words: plain([l.n, MORE[l.k], l.side, m.name, m.name.replace(/ /g, ''), ...l.p.map(i => m.places[i].n), l.i ? `insta instant ${spawnName(l.i)}` : ''].join(' ')).split(' ') });
  }
  return hay;
}
function search(text) {
  const want = plain(text).split(' ').filter(Boolean); if (!want.length || !lu.data) return [];
  const q = want.join(' '), fits = (x, w) => w === 't' || w === 'ct' ? x.words.includes(w) : x.words.some(y => y.startsWith(w));
  return haystack().filter(x => want.every(w => fits(x, w))).map(x => ({ x, s: (x.map === lu.map ? 0 : 10) + (x.name === q ? 0 : x.name.startsWith(q) ? 1 : x.name.includes(want[0]) ? 2 : 4) - (x.l ? 0 : 1.5) })).sort((a, b) => a.s - b.s).map(o => o.x);
}
function luSearch() {
  const text = luFind.value.trim(), on = !!text && !!lu.data; luEl.classList.toggle('finding', on); luFound.inert = !on; $('#lu-clear').hidden = !luFind.value; if (!on) return;
  const all = search(text), box = document.createDocumentFragment(), order = [...new Set(all.map(x => x.map))]; let last = null;
  all.length = Math.min(all.length, 60); all.sort((a, b) => order.indexOf(a.map) - order.indexOf(b.map));
  for (const x of all) {
    if (x.map !== last) { last = x.map; box.append(el('h4', '', lu.data[x.map].name)); }
    const b = el('button', 'lu-row ' + (x.l ? x.l.k : 'slim')), t = el('span', 'lu-t');
    if (x.l) { t.append(el('b', '', x.l.n), el('small', '', `${x.l.side} side · ${x.l.i ? spawnName(x.l.i) : throwWords(x.l).join(' · ')}`)); b.append(kindIcon(x.l.k), t); }
    else { t.append(el('b', '', lu.data[x.map].places[x.place].n), el('small', '', 'All throws that land here')); b.append(t, el('span', 'lu-no', x.n)); }
    b.onclick = () => goTo(x); box.append(b);
  }
  if (!all.length) box.append(el('p', 'lu-hint', 'Nothing found. Try a place, like Window, or a grenade.'));
  luFound.replaceChildren(box); luFound.scrollTop = 0;
}
function goTo(x) {
  luFind.value = ''; luFind.blur(); luSearch(); lu.kind = 'all'; const m = lu.data[x.map];
  if (x.l) { lu.mode = 'from'; lu.side = localStorage.luSide = x.l.side; } else { lu.mode = 'to'; const n = s => m.list.filter(l => l.side === s && l.p.includes(x.place)).length; if (!n(lu.side)) lu.side = localStorage.luSide = lu.side === 'T' ? 'CT' : 'T'; }
  openMap(x.map);
  if (x.l) { lu.group = lu.spots.find(g => g.list.includes(x.l)) || null; lu.one = x.l; drawLineups(); } else pickPlace(x.place, m.places[x.place].l);
}
luFind.oninput = luSearch; $('#lu-clear').onclick = () => { luFind.value = ''; luSearch(); luFind.focus(); };
luEl.addEventListener('pointerdown', e => { if (luEl.classList.contains('finding') && !e.target.closest('#lu-search, #lu-found')) { luFind.value = ''; luFind.blur(); luSearch(); } });

addEventListener('resize', () => { if (!luEl.hidden && lu.map) { mapZoom.fit(); drawLineups(); } });
luEl.addEventListener('contextmenu', e => e.preventDefault());
// A mouse would pick up a picture instead of moving the map.
luEl.addEventListener('dragstart', e => e.preventDefault());

/* ---------- the video of a lineup ---------- */
// It starts the moment you choose a lineup and goes away by itself after the throw. A tap closes it sooner.
// What your hands do, written big on the video.
const bigWords = l => { const c = { left: 'Left click', right: 'Right click', middle: 'Middle click' }[l.c] || 'Left click', m = l.r && MOVE[l.m]; return `${m ? m + ' + ' : ''}${m ? c.toLowerCase() : c}${l.j ? ' + jump throw' : ', no jump'}`; };
const cinema = (() => {
  let box = null, seen = null;
  function stop() { const b = box; if (!b) return; box = null; b.classList.add('bye'); b.querySelector('video').pause(); setTimeout(() => b.remove(), calm.matches ? 0 : 260); }
  function play(id) {
    stop(); const b = box = el('button', 'lu-cinema'), v = el('video'); b.setAttribute('aria-label', 'Close the video');
    v.muted = v.autoplay = v.playsInline = true; v.preload = 'auto'; v.src = `video/${id}.mp4`;
    // The last picture stays for a moment, so you see the throw end.
    v.onended = () => setTimeout(() => { if (box === b) stop(); }, 350); v.onerror = () => { if (box === b) stop(); };
    const born = performance.now();
    // The second tap of a double tap is not meant for the video.
    b.onclick = e => { e.stopPropagation(); if (performance.now() - born > 350) stop(); }; b.append(v);
    const l = lu.one?.id === id ? lu.one : lu.data[lu.map].list.find(x => x.id === id); if (l) { const t = el('span', 'lu-say'); t.append(el('small', '', l.c === 'middle' ? `${l.n} · left and right click together` : l.n), el('b', '', bigWords(l))); b.append(t); }
    luEl.append(b); v.play().catch(() => {});
  }
  // Only a newly chosen lineup starts by itself, not every redraw.
  function follow() { const id = lu.one?.id || null; if (id === seen) return; seen = id; if (id && lu.videos.has(id) && !sky.on) play(id); else stop(); }
  return { get on() { return !!box; }, play, stop, follow };
})();

/* ---------- the spot from above, in 3D ---------- */
// nextmap.gg draws the real map in 3D. It is their page in a frame: only the part after # changes, so the map stays loaded from one lineup to the next.
const sky = (() => {
  const box = $('#lu-sky'), HIGH = [70, 110, 160, 230, 330, 480, 700, 1000];
  // The Mac app only lets this page in once it says so (window.pcSky). A normal browser always does.
  const can = () => !window.webkit?.messageHandlers?.pcwindows || !!window.pcSky;
  let frame = null, map = null, high = 3, flip = 0, ready = false;
  // The map's angle right now: lu.ga waits while a lineup is open.
  const turned = () => mapZoom.goal.a;
  // Their 3D picture does not fill the page, so its middle depends on how wide the page is. Measured 2026-12-27.
  function middle() { const w = box.clientWidth; box.style.setProperty('--mid', `${w < 768 ? 269 : w < 1024 ? 381 : 389}px`); }
  addEventListener('resize', () => { if (!box.hidden) middle(); });
  const url = l => {
    const h = HIGH[high] + (flip ^= 1), yaw = 90 + turned() * 180 / Math.PI, y = Math.round(((yaw + 180) % 360 + 360) % 360 - 180), r = y * Math.PI / 180, back = h * .0175;   // 89 degrees is not quite straight down
    return `https://nextmap.gg/maps/${lu.map.replace('_', '-')}#cam=${Math.round(l.o[0] - Math.cos(r) * back)},${Math.round(l.o[1] - Math.sin(r) * back)},${l.o[2] + h},${y},89`;
  };
  function mark(on) { box.classList.toggle('away', !on); }
  function aim() { const l = lu.one; if (!l) return; frame.src = url(l); box.querySelector('.lu-way').style.rotate = `calc(var(--turn, 0rad) + ${90 - l.y}deg)`; $('#sky-up').disabled = high === HIGH.length - 1; $('#sky-down').disabled = !high; mark(ready); }
  function open() {
    if (!frame || map !== lu.map) {
      frame?.remove(); frame = el('iframe'); map = lu.map; ready = false; box.classList.add('fresh');
      frame.title = 'The map in 3D'; frame.referrerPolicy = 'no-referrer'; frame.setAttribute('scrolling', 'no'); frame.allow = 'fullscreen'; frame.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-pointer-lock'); box.prepend(frame);
    }
    box.style.setProperty('--turn', `${turned()}rad`); box.hidden = false; middle(); box.classList.add('on'); aim();
  }
  function close() { if (box.hidden) return; box.classList.remove('on'); setTimeout(() => { if (!box.classList.contains('on')) box.hidden = true; }, 220); }
  // A touch inside the frame may move the camera, and then the ring would point at the wrong place.
  addEventListener('blur', () => setTimeout(() => { if (frame && document.activeElement === frame) mark(false); }));
  const step = d => { high = Math.max(0, Math.min(HIGH.length - 1, high + d)); spot(); };
  function spot() { ready = true; box.classList.remove('fresh'); document.activeElement?.blur(); aim(); }
  $('#sky-spot').onclick = spot; $('#sky-up').onclick = () => step(1); $('#sky-down').onclick = () => step(-1); $('#sky-close').onclick = () => { close(); drawLineups(); };
  for (const t of ['pointerdown', 'click', 'wheel']) box.addEventListener(t, e => e.stopPropagation());
  return { can, get on() { return box.classList.contains('on'); }, open, close, follow() { if (!this.on) return; if (lu.one) open(); else close(); }, drop() { close(); frame?.remove(); frame = map = null; } };
})();

/* ---------- zoom the map ---------- */
// Two fingers (pinch and turn), the trackpad, a double tap or the buttons. The picture follows a goal a tiny bit behind, which hides uneven touch reports.
const mapZoom = (() => {
  const frame = $('#lu-frame'), view = { x: 0, y: 0, z: 1, a: 0 }, goal = { x: 0, y: 0, z: 1, a: 0 }, MOST = 5, SLACK = .14, north = $('#lu-north'), fingers = new Map();
  let running = 0, last = 0, lag = 110, pinching = null, dragged = false, vx = 0, vy = 0, movedAt = 0, down = null, tapped = { at: 0 }, wheelTimer;
  function paint() {
    luMap.style.transform = view.z === 1 && !view.x && !view.y && !view.a ? '' : `translate(${view.x.toFixed(2)}px,${view.y.toFixed(2)}px) rotate(${view.a.toFixed(4)}rad) scale(${view.z.toFixed(4)})`;
    luMap.style.setProperty('--z', view.z.toFixed(4)); luMap.style.setProperty('--a', `${(-view.a).toFixed(4)}rad`);
    // The pictures from above turn with the map, and grow just enough to have no empty corners.
    for (const x of [$('#lu-side'), $('#lu-big')]) { x.style.setProperty('--turn', `${view.a.toFixed(4)}rad`); x.style.setProperty('--fit', Math.max(1.5, Math.abs(Math.cos(view.a)) + 2 * Math.abs(Math.sin(view.a))).toFixed(3)); } frame.classList.toggle('zoomed', view.z > 1.01 || Math.abs(view.a) > .01);
    north.classList.toggle('on', Math.abs(goal.a) > .01); north.inert = Math.abs(goal.a) <= .01; north.firstElementChild.style.transform = `rotate(${view.a.toFixed(4)}rad)`;
    $('#lu-less').disabled = goal.z <= 1.01; $('#lu-more').disabled = goal.z >= MOST - .01;
  }
  function tick(now) {
    const k = calm.matches ? 1 : 1 - Math.exp(-Math.min(50, Math.max(1, now - last)) / lag); last = now;
    for (const p of ['x', 'y', 'z', 'a']) view[p] += (goal[p] - view[p]) * k;
    const still = Math.max(Math.abs(goal.x - view.x), Math.abs(goal.y - view.y), Math.abs(goal.z - view.z) * 400, Math.abs(goal.a - view.a) * 400) < .25;
    if (still) Object.assign(view, goal);
    paint();
    if (!still) { running = requestAnimationFrame(tick); return; }
    running = 0; if (!fingers.size) settled();
  }
  function go(slow) { lag = slow; if (!running) { last = performance.now(); running = requestAnimationFrame(tick); } }
  // Zoomed in there is more room, so bubbles that shared a place come apart.
  function settled() { if (lu.map && !lu.group && (Math.abs(Math.log(goal.z / lu.gz)) > .12 || Math.abs(goal.a - lu.ga) > .05 || !goal.a && lu.ga)) { lu.gz = goal.z; lu.ga = goal.a; drawPins(); } }
  const room = () => { const s = luMap.offsetWidth * goal.z * (Math.abs(Math.cos(goal.a)) + Math.abs(Math.sin(goal.a))); return [Math.max(0, (s - frame.clientWidth) / 2), Math.max(0, (s - frame.clientHeight) / 2)]; };
  function clamp() { const [mx, my] = room(); goal.x = Math.max(-mx, Math.min(mx, goal.x)); goal.y = Math.max(-my, Math.min(my, goal.y)); }
  // Zoom and turn around one point on the screen, which stays where it is.
  function setZ(z, cx, cy, a = goal.a) {
    const r = z / goal.z, c = Math.cos(a - goal.a) * r, s = Math.sin(a - goal.a) * r, x = goal.x - cx, y = goal.y - cy;
    goal.x = cx + x * c - y * s; goal.y = cy + x * s + y * c; goal.z = z; goal.a = a;
  }
  // A pinch always turns a little by accident, so turning only starts after about 8 degrees.
  const turn = (p, by) => { p.turned = by; if (!p.free && Math.abs(by) > SLACK) p.free = Math.sign(by) * SLACK; return p.free ? p.a + by - p.free : p.a; };
  const round = a => Math.atan2(Math.sin(a), Math.cos(a));
  // Almost straight means straight. The angle is kept within half a turn, so the way back is always the short one.
  function straighten(cx, cy) { const a = round(goal.a); view.a += a - goal.a; goal.a = a; if (a && Math.abs(a) < .12) setZ(goal.z, cx, cy, 0); }
  const spin = ([x, y], a = goal.a) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
  const inside = (x, y) => { const r = frame.getBoundingClientRect(); return [x - r.x - r.width / 2, y - r.y - r.height / 2]; };
  const soft = z => z < 1 ? 1 - (1 - z) * .35 : z > MOST ? MOST + (z - MOST) * .2 : z;
  const limit = z => Math.max(1, Math.min(MOST, z));
  function zoomAt(z, x, y, slow = 130) { setZ(limit(z), ...inside(x, y)); clamp(); go(slow); }
  // Pulling past the edge gives way only a little.
  function pan(dx, dy) { const [mx, my] = room(); goal.x += Math.abs(goal.x) > mx && goal.x * dx > 0 ? dx * .3 : dx; goal.y += Math.abs(goal.y) > my && goal.y * dy > 0 ? dy * .3 : dy; }
  const two = () => { const [a, b] = [...fingers.values()]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)), t: Math.atan2(b.y - a.y, b.x - a.x) }; };
  const pinch = () => { const m = two(); return { d: m.d, z: goal.z, x: m.x, y: m.y, t: m.t, a: goal.a, turned: 0, free: 0 }; };
  function press(id, x, y) {
    if (g) return;
    if (!fingers.size) { dragged = false; vx = vy = 0; down = { x, y, at: performance.now() }; }
    fingers.set(id, { x, y });
    if (fingers.size === 2) { pinching = pinch(); dragged = true; }
  }
  function moveTo(id, x, y) {
    const p = fingers.get(id); if (!p) return;
    const dx = x - p.x, dy = y - p.y, now = performance.now();
    if (fingers.size >= 2) {
      p.x = x; p.y = y; const m = two();
      goal.x += m.x - pinching.x; goal.y += m.y - pinching.y; pinching.x = m.x; pinching.y = m.y;
      const by = pinching.turned + round(m.t - pinching.t); pinching.t = m.t;
      setZ(soft(pinching.z * m.d / pinching.d), ...inside(m.x, m.y), turn(pinching, by)); return go(45);
    }
    if (!dragged) { if (Math.hypot(x - down.x, y - down.y) < 9) return; dragged = true; p.x = x; p.y = y; movedAt = now; return; }
    p.x = x; p.y = y; pan(dx, dy);
    const dt = Math.max(4, now - movedAt), k = Math.min(1, dt / 50); vx += (dx / dt - vx) * k; vy += (dy / dt - vy) * k; movedAt = now; go(45);
  }
  function lift(id, target, cancelled) {
    const p = fingers.get(id); if (!p) return; fingers.delete(id);
    if (fingers.size) { const c = pinching; pinching = fingers.size === 2 ? pinch() : null; if (c && !pinching) { straighten(...inside(c.x, c.y)); go(130); } vx = vy = 0; return; }
    if (dragged) {
      if (goal.z < 1 || goal.z > MOST) { const c = pinching || { x: p.x, y: p.y }; setZ(limit(goal.z), ...inside(c.x, c.y)); }
      else if ((goal.z > 1.01 || goal.a) && performance.now() - movedAt < 70) { goal.x += vx * 190; goal.y += vy * 190; }
      if (goal.z < 1.04) goal.z = 1;
      pinching = null; clamp(); return go(130);
    }
    if (cancelled || target?.closest?.('button')) { tapped.at = 0; return; }
    const now = performance.now();
    if (now - tapped.at < 330 && Math.hypot(p.x - tapped.x, p.y - tapped.y) < 40) { tapped.at = 0; zoomAt(goal.z > 1.3 ? 1 : 2.5, p.x, p.y, 120); }
    else tapped = { at: now, x: p.x, y: p.y };
  }
  frame.addEventListener('pointerdown', e => { if (e.button) return; if (e.isPrimary) fingers.clear(); press(e.pointerId, e.clientX, e.clientY); });
  frame.addEventListener('pointermove', e => {
    const was = dragged; moveTo(e.pointerId, e.clientX, e.clientY);
    if (dragged && !was) for (const id of fingers.keys()) try { frame.setPointerCapture(id); } catch {}
  });
  for (const type of ['pointerup', 'pointercancel']) addEventListener(type, e => lift(e.pointerId, e.target, type === 'pointercancel'));
  // A drag that began on a bubble is not a tap on it.
  frame.addEventListener('click', e => { if (dragged && e.detail && !e.target.closest('#lu-sky')) { e.stopPropagation(); e.preventDefault(); } }, true);
  frame.addEventListener('wheel', e => {
    e.preventDefault();
    if (e.ctrlKey) zoomAt(goal.z * Math.exp(-e.deltaY * .01), e.clientX, e.clientY, 50);
    else if (goal.z > 1 || goal.a) { goal.x -= e.deltaX; goal.y -= e.deltaY; clamp(); go(50); }
  }, { passive: false });
  // Safari reports a trackpad pinch as gesture events. Fingers on the screen are handled above.
  // On the Mac one finger of a pinch also arrives as a mouse press, so that press is let go when the pinch begins.
  let g = null;
  frame.addEventListener('gesturestart', e => { e.preventDefault(); fingers.clear(); pinching = null; dragged = true; tapped.at = 0; g = { z: goal.z, x: e.clientX, y: e.clientY, a: goal.a, turned: 0, free: 0 }; });
  frame.addEventListener('gesturechange', e => {
    e.preventDefault(); if (!g) return;
    goal.x += e.clientX - g.x; goal.y += e.clientY - g.y; g.x = e.clientX; g.y = e.clientY;
    setZ(soft(g.z * e.scale), ...inside(e.clientX, e.clientY), turn(g, (e.rotation || 0) * Math.PI / 180)); go(45);
  });
  frame.addEventListener('gestureend', e => {
    e.preventDefault(); if (!g) return;
    setZ(limit(goal.z), ...inside(g.x, g.y)); straighten(...inside(g.x, g.y)); if (goal.z < 1.04) goal.z = 1; g = null; clamp(); go(130);
  });
  const by = k => { const r = frame.getBoundingClientRect(); zoomAt(goal.z * k < 1.15 ? 1 : goal.z * k, r.x + r.width / 2, r.y + r.height / 2); };
  north.onclick = () => { straighten(0, 0); setZ(goal.z, 0, 0, 0); clamp(); go(150); };
  $('#lu-more').onclick = () => by(1.7); $('#lu-less').onclick = () => by(1 / 1.7);
  return {
    view, goal,
    // Where on the map (0 to 1) a point on the screen is.
    spot(x, y) { const [a, b] = inside(x, y), s = luMap.offsetWidth * view.z, p = spin([a - view.x, b - view.y], -view.a); return [p[0] / s + .5, p[1] / s + .5]; },
    reset() { cancelAnimationFrame(running); running = 0; fingers.clear(); pinching = null; Object.assign(goal, { x: 0, y: 0, z: 1, a: 0 }); Object.assign(view, goal); paint(); },
    fit() { clamp(); go(60); },
    home() { if (goal.z === 1 && !goal.x && !goal.y) return; Object.assign(goal, { x: 0, y: 0, z: 1 }); lu.gz = 1; go(150); },
    // Come close enough that these spots fill the picture.
    show(list) {
      const s = luMap.offsetWidth, q = list.map(p => spin([(p[0] - .5) * s, (p[1] - .5) * s])), xs = q.map(p => p[0]), ys = q.map(p => p[1]), a = Math.min(...xs), b = Math.max(...xs), c = Math.min(...ys), d = Math.max(...ys);
      goal.z = limit(Math.min((frame.clientWidth - 150) / Math.max(1, b - a), (frame.clientHeight - 150) / Math.max(1, d - c))); goal.x = -(a + b) / 2 * goal.z; goal.y = -(c + d) / 2 * goal.z; clamp(); lu.gz = goal.z; go(170);
    },
    // Zoomed in, a chosen throw may lie outside the picture: slide (and zoom out if needed) until all of it shows.
    see(list) {
      if (goal.z < 1.01) return;
      const s = luMap.offsetWidth, W = frame.clientWidth / 2 - 56, H = frame.clientHeight / 2 - 56, q = list.map(p => spin([(p[0] - .5) * s, (p[1] - .5) * s]));
      if (q.every(([x, y]) => Math.abs(goal.x + x * goal.z) < W && Math.abs(goal.y + y * goal.z) < H)) return;
      const xs = q.map(p => p[0]), ys = q.map(p => p[1]), a = Math.min(...xs), b = Math.max(...xs), c = Math.min(...ys), d = Math.max(...ys);
      goal.z = limit(Math.min(goal.z, 2 * W / Math.max(1, b - a), 2 * H / Math.max(1, d - c))); goal.x = -(a + b) / 2 * goal.z; goal.y = -(c + d) / 2 * goal.z; clamp(); go(150);
    },
    // The Mac app reports a held finger itself and keeps the finger's own events from then on.
    hold(what, x, y) {
      if (luEl.hidden) { fingers.delete('mac'); return false; }
      if (what === 'down') {
        const r = frame.getBoundingClientRect();
        if (!lu.map || lu.big || x < r.x || x > r.right || y < r.y || y > r.bottom) return false;
        if (sky.on || cinema.on) return true;
        const was = dragged; fingers.clear(); pinching = null; press('mac', x, y); dragged = was; movedAt = performance.now(); return true;
      }
      if (!fingers.has('mac')) return false;
      if (what === 'move') moveTo('mac', x, y); else lift('mac', luMap.querySelector('button'), what === 'cancel');
      return true;
    },
  };
})();
