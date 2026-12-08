'use strict';
const $ = id => document.getElementById(id);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const STYLE = 'https://tiles.openfreemap.org/styles/liberty';
const SIM = /[?&]sim=1/.test(location.search);

// ---------- state ----------
const KEY = 'tournav.v1';
let S = load();
function load() {
  try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && s.stops) return Object.assign(def(), s); } catch (e) {}
  return def();
}
function def() { return { stops: [], settings: { mode: 'car', radius: 40 }, active: null, nextId: 1 }; }
function save() { localStorage.setItem(KEY, JSON.stringify(S)); }

// ---------- helpers ----------
function toast(t, ms) { const el = $('toast'); el.textContent = t; el.classList.remove('hidden'); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.add('hidden'), ms || 2600); }
function busy(t) { if (t) { $('busyText').textContent = t; $('busy').classList.remove('hidden'); } else $('busy').classList.add('hidden'); }
const sleep = ms => new Promise(r => setTimeout(r, ms));
const R = 6371000, rad = d => d * Math.PI / 180, deg = r => r * 180 / Math.PI;
function hav(a, b) {
  const dLat = rad(b[1] - a[1]), dLon = rad(b[0] - a[0]);
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[1])) * Math.cos(rad(b[1])) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}
function bearing(a, b) {
  const y = Math.sin(rad(b[0] - a[0])) * Math.cos(rad(b[1]));
  const x = Math.cos(rad(a[1])) * Math.sin(rad(b[1])) - Math.sin(rad(a[1])) * Math.cos(rad(b[1])) * Math.cos(rad(b[0] - a[0]));
  return (deg(Math.atan2(y, x)) + 360) % 360;
}
function fmtDist(m) {
  if (m >= 10000) return Math.round(m / 1000) + ' km';
  if (m >= 1000) return (m / 1000).toFixed(1) + ' km';
  if (m >= 300) return Math.round(m / 50) * 50 + ' m';
  return Math.max(0, Math.round(m / 10) * 10) + ' m';
}
function fmtTime(s) {
  const m = Math.round(s / 60);
  if (m < 60) return m + ' min';
  return Math.floor(m / 60) + ' h ' + (m % 60) + ' min';
}
function clock(sec) { const d = new Date(Date.now() + sec * 1000); return d.getHours() + ':' + String(d.getMinutes()).padStart(2, '0'); }
const hasCoord = s => typeof s.lat === 'number' && typeof s.lon === 'number';
const ll = s => [s.lon, s.lat];

// ---------- location ----------
let pos = null, posListeners = [];
window.onNativeLocation = (lat, lon, acc, heading, speed) => {
  pos = { lat, lon, acc, heading, speed, t: Date.now() };
  posListeners.forEach(f => f(pos));
};
window.onNativeLocationError = msg => toast(msg, 5000);
let watchId = null;
function startLocation() {
  if (window.Android) return Android.startLocation();
  if (SIM || watchId != null || !navigator.geolocation) return;
  watchId = navigator.geolocation.watchPosition(p => onNativeLocation(p.coords.latitude, p.coords.longitude, p.coords.accuracy, p.coords.heading, p.coords.speed),
    e => onNativeLocationError(e.message), { enableHighAccuracy: true, maximumAge: 1000 });
}
function stopLocation() {
  if (window.Android) return Android.stopLocation();
  if (watchId != null) { navigator.geolocation.clearWatch(watchId); watchId = null; }
}
function getPosition(timeout) {
  startLocation();
  if (pos && Date.now() - pos.t < 60000) return Promise.resolve(pos);
  return new Promise(res => {
    const f = p => { done(p); };
    const done = p => { posListeners = posListeners.filter(x => x !== f); clearTimeout(t); res(p); };
    const t = setTimeout(() => done(pos), timeout || 12000);
    posListeners.push(f);
  });
}
function vibrate(ms) { if (window.Android) Android.vibrate(ms); else if (navigator.vibrate) navigator.vibrate(ms); }

// ---------- geocoding ----------
async function geocode(q) {
  const m = q.trim().match(/^(-?\d{1,2}\.\d+)\s*[, ]\s*(-?\d{1,3}\.\d+)$/);
  if (m) return { lat: +m[1], lon: +m[2], label: 'Coordinates' };
  let bias = '';
  if (pos) bias = '&lat=' + pos.lat + '&lon=' + pos.lon;
  else { const c = S.stops.find(hasCoord); if (c) bias = '&lat=' + c.lat + '&lon=' + c.lon; }
  try {
    const r = await fetch('https://photon.komoot.io/api/?limit=1&q=' + encodeURIComponent(q) + bias);
    const j = await r.json();
    const f = j.features && j.features[0];
    if (f) {
      const p = f.properties;
      const street = [p.street || (p.type === 'street' ? p.name : ''), p.housenumber].filter(Boolean).join(' ');
      const label = [p.name && p.name !== p.street ? p.name : '', street, [p.postcode, p.city || p.town || p.village].filter(Boolean).join(' ')].filter(Boolean).join(', ');
      return { lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0], label: label || q };
    }
  } catch (e) {}
  try {
    await sleep(1100);
    const r = await fetch('https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&q=' + encodeURIComponent(q));
    const j = await r.json();
    if (j[0]) return { lat: +j[0].lat, lon: +j[0].lon, label: j[0].display_name.split(',').slice(0, 4).join(',') };
  } catch (e) {}
  return null;
}
async function geocodeMissing() {
  const todo = S.stops.filter(s => !hasCoord(s) && !s.failed);
  for (let i = 0; i < todo.length; i++) {
    busy('Finding addresses… ' + (i + 1) + ' / ' + todo.length);
    const s = todo[i], g = await geocode(s.address);
    if (g) { s.lat = g.lat; s.lon = g.lon; s.found = g.label; s.failed = false; } else s.failed = true;
    save();
  }
  busy(false);
  renderPlanner();
  const bad = S.stops.filter(s => !hasCoord(s)).length;
  if (bad) toast(bad + ' address(es) not found. Tap Edit → Set on map.', 4500);
}

// ---------- routing ----------
function servers(kind) {
  const m = S.settings.mode;
  const list = [];
  if (m === 'car') list.push('https://router.project-osrm.org/' + kind + '/v1/driving/');
  list.push('https://routing.openstreetmap.de/routed-' + (m === 'bike' ? 'bike' : m === 'foot' ? 'foot' : 'car') + '/' + kind + '/v1/driving/');
  return list;
}
async function osrm(kind, coords, params) {
  const path = coords.map(c => c[0].toFixed(6) + ',' + c[1].toFixed(6)).join(';');
  let err;
  for (const base of servers(kind)) {
    try {
      const r = await fetch(base + path + '?' + params);
      const j = await r.json();
      if (j.code === 'Ok') return j;
      err = new Error(j.message || j.code);
    } catch (e) { err = e; }
  }
  throw err;
}

// ---------- optimisation ----------
async function optimize() {
  const pend = S.stops.filter(s => s.status !== 'done' && s.status !== 'skipped');
  const okStops = pend.filter(hasCoord);
  if (okStops.length < 2) return toast('Add at least 2 stops with a location.');
  busy('Getting your location…');
  const p = await getPosition(10000);
  const start = p ? [p.lon, p.lat] : ll(okStops[0]);
  const pts = [start].concat(okStops.map(ll));
  const n = pts.length;
  let M = null;
  if (n <= 100) {
    busy('Calculating driving times between ' + okStops.length + ' stops…');
    try {
      const j = await osrm('table', pts, 'annotations=duration');
      M = j.durations;
      for (let i = 0; i < n; i++) for (let k = 0; k < n; k++) if (M[i][k] == null) M[i][k] = hav(pts[i], pts[k]) / 8;
    } catch (e) { M = null; }
  }
  if (!M) { M = pts.map(a => pts.map(b => hav(a, b))); }
  const D = M.map((r, i) => r.map((v, k) => (v + M[k][i]) / 2));
  // nearest neighbour from start
  const left = new Set(); for (let i = 1; i < n; i++) left.add(i);
  const path = [0];
  while (left.size) {
    const last = path[path.length - 1]; let best = -1, bd = Infinity;
    for (const i of left) if (D[last][i] < bd) { bd = D[last][i]; best = i; }
    path.push(best); left.delete(best);
  }
  // 2-opt, open path, fixed start
  let improved = true, guard = 0;
  while (improved && guard++ < 200) {
    improved = false;
    for (let i = 1; i < n - 1; i++) for (let k = i + 1; k < n; k++) {
      const a = path[i - 1], b = path[i], c = path[k], d = k + 1 < n ? path[k + 1] : -1;
      const delta = D[a][c] - D[a][b] + (d >= 0 ? D[b][d] - D[c][d] : 0);
      if (delta < -0.01) { path.splice(i, k - i + 1, ...path.slice(i, k + 1).reverse()); improved = true; }
    }
  }
  let total = 0; for (let i = 1; i < n; i++) total += M[path[i - 1]][path[i]];
  const ordered = path.slice(1).map(i => okStops[i - 1]);
  const done = S.stops.filter(s => s.status === 'done' || s.status === 'skipped');
  const noLoc = pend.filter(s => !hasCoord(s));
  S.stops = done.concat(ordered, noLoc);
  S.estimate = M === null ? null : total;
  save(); busy(false); renderPlanner();
  toast('Sorted ' + ordered.length + ' stops: nearest first' + (p ? ' from your location' : '') + '.');
}

// ---------- planner UI ----------
let planMap = null, planMarkers = [];
function renderPlanner() {
  const ul = $('stops'); ul.innerHTML = '';
  $('empty').classList.toggle('hidden', S.stops.length > 0);
  S.stops.forEach((s, i) => {
    const li = document.createElement('li');
    li.className = 'stop ' + (s.status || '') + (!hasCoord(s) ? ' bad' : '');
    const found = hasCoord(s) ? '<div class="sfound">' + esc(s.found || '') + (s.status === 'done' ? ' · done' : s.status === 'skipped' ? ' · skipped' : '') + '</div>'
      : s.failed ? '<div class="sfound warn">Not found – tap Edit → Set on map</div>' : '<div class="sfound">Location will be looked up</div>';
    li.innerHTML = '<div class="num">' + (i + 1) + '</div><div class="sbody"><div class="saddr">' + esc(s.address) + '</div>' + found +
      (s.note ? '<div class="snote" dir="auto">' + esc(s.note) + '</div>' : '') + '</div>' +
      '<div class="sbtns"><button data-a="edit">Edit</button><button data-a="up">&#9650;</button><button data-a="down">&#9660;</button></div>';
    li.querySelectorAll('button').forEach(b => b.onclick = () => stopAction(b.dataset.a, i));
    ul.appendChild(li);
  });
  const pend = S.stops.filter(s => s.status !== 'done' && s.status !== 'skipped').length;
  $('tourName').textContent = S.tourName || ''; $('tourName').classList.toggle('hidden', !S.tourName || !S.stops.length);
  $('summary').textContent = S.stops.length ? S.stops.length + ' stops · ' + pend + ' to go' + (S.estimate ? ' · approx. ' + fmtTime(S.estimate) + ' driving' : '') : '';
  const a = S.active != null && S.stops[S.active] && pend > 0;
  $('resume').classList.toggle('hidden', !a);
  if (a) $('resumeInfo').textContent = 'Next: stop ' + (S.active + 1) + ' – ' + S.stops[S.active].address;
  $('btnStart').textContent = a ? 'Restart from first open stop' : 'Start tour';
  if (planMap) drawPlanMap();
}
function stopAction(a, i) {
  if (a === 'up' && i > 0) { [S.stops[i - 1], S.stops[i]] = [S.stops[i], S.stops[i - 1]]; S.estimate = null; save(); renderPlanner(); }
  if (a === 'down' && i < S.stops.length - 1) { [S.stops[i + 1], S.stops[i]] = [S.stops[i], S.stops[i + 1]]; S.estimate = null; save(); renderPlanner(); }
  if (a === 'edit') editStop(i);
}
function dialog(title, html, buttons) {
  $('dlgTitle').textContent = title; $('dlgBody').innerHTML = html;
  const bb = $('dlgBtns'); bb.innerHTML = '';
  buttons.forEach(b => { const el = document.createElement('button'); el.textContent = b.t; if (b.c) el.className = b.c; el.onclick = () => { if (b.f && b.f() === false) return; closeDialog(); }; bb.appendChild(el); });
  $('dlg').classList.remove('hidden');
}
function closeDialog() { $('dlg').classList.add('hidden'); }
function editStop(i) {
  const isNew = i == null;
  const s = isNew ? { address: '', note: '' } : S.stops[i];
  dialog(isNew ? 'Add stop' : 'Stop ' + (i + 1),
    '<label>Address</label><input id="fAddr" placeholder="Street 1, 12345 City" value="' + esc(s.address) + '">' +
    '<label>Note</label><textarea id="fNote" placeholder="e.g. Ring at the back door, gate code 1234">' + esc(s.note) + '</textarea>' +
    (isNew ? '' : '<div class="hint">' + (hasCoord(s) ? 'Location: ' + esc(s.found || '') : 'No location yet.') + '</div>' +
      '<div class="dlgbtns" style="justify-content:flex-start"><button id="fPick">Set on map</button>' + (hasCoord(s) ? '<button id="fGo">Navigate here now</button>' : '') +
      (s.status ? '<button id="fOpen">Mark as not done</button>' : '') + '</div>'),
    [].concat(isNew ? [] : [{ t: 'Delete', c: 'danger', f: () => { if (!confirm('Delete this stop?')) return false; S.stops.splice(i, 1); if (S.active != null && S.active >= S.stops.length) S.active = null; save(); renderPlanner(); } }],
      [{ t: 'Cancel' }, { t: 'Save', c: 'primary', f: () => {
        const addr = $('fAddr').value.trim(); if (!addr) { toast('Enter an address'); return false; }
        const note = $('fNote').value.trim();
        if (isNew) { S.stops.push({ id: S.nextId++, address: addr, note }); }
        else { if (addr !== s.address) { delete s.lat; delete s.lon; s.failed = false; } s.address = addr; s.note = note; }
        S.estimate = null; save(); renderPlanner(); geocodeMissing();
      } }]));
  if (!isNew) {
    $('fPick').onclick = () => { closeDialog(); pickOnMap(i); };
    if ($('fGo')) $('fGo').onclick = () => { closeDialog(); S.stops[i].status = undefined; startNav(i); };
    if ($('fOpen')) $('fOpen').onclick = () => { s.status = undefined; save(); closeDialog(); renderPlanner(); };
  }
  setTimeout(() => $('fAddr').focus(), 50);
}
function pasteList() {
  dialog('Paste list',
    '<textarea id="fList" style="min-height:220px" placeholder="Hauptstraße 5, 10115 Berlin | Ring twice&#10;Bahnhofstraße 12, Potsdam | Parcel for neighbour"></textarea>' +
    '<div class="hint">One stop per line. Put the note after a <b>|</b> sign.<br>Example: <i>Hauptstraße 5, Berlin | Ring twice</i></div>',
    [{ t: 'Cancel' }, { t: 'Add stops', c: 'primary', f: () => {
      const lines = $('fList').value.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
      lines.forEach(l => { const k = l.indexOf('|'); const address = (k >= 0 ? l.slice(0, k) : l).trim(); const note = k >= 0 ? l.slice(k + 1).trim() : ''; if (address) S.stops.push({ id: S.nextId++, address, note }); });
      S.estimate = null; save(); renderPlanner(); geocodeMissing();
    } }]);
}
function settingsDlg() {
  const st = S.settings;
  dialog('Settings',
    '<label>Travel mode</label><select id="fMode"><option value="car">Car</option><option value="bike">Bicycle</option><option value="foot">Walking</option></select>' +
    '<label>"Arrived" when closer than (metres)</label><input id="fRad" type="number" min="10" max="300" value="' + st.radius + '">' +
    '<div class="dlgbtns" style="justify-content:flex-start"><button id="fReset">Mark all stops as not done</button><button id="fClear" class="danger">Delete all stops</button></div>' +
    '<div class="hint">Maps &copy; OpenStreetMap contributors, OpenFreeMap. Routes by OSRM. Addresses by Photon/Nominatim.</div>',
    [{ t: 'Close' }, { t: 'Save', c: 'primary', f: () => { st.mode = $('fMode').value; st.radius = Math.max(10, Math.min(300, +$('fRad').value || 40)); S.estimate = null; save(); renderPlanner(); } }]);
  $('fMode').value = st.mode;
  $('fReset').onclick = () => { S.stops.forEach(s => s.status = s.schedule && !activeToday(s.schedule) ? 'skipped' : undefined); S.active = null; save(); closeDialog(); renderPlanner(); };
  $('fClear').onclick = () => { if (confirm('Delete ALL stops?')) { S.stops = []; S.active = null; S.tourName = ''; save(); closeDialog(); renderPlanner(); } };
}
function pinEl(n, cls) { const e = document.createElement('div'); e.className = 'pin ' + (cls || ''); e.textContent = n; return e; }
function newMap(el, opts) {
  const m = new maplibregl.Map(Object.assign({ container: el, style: STYLE, center: [10.45, 51.16], zoom: 5, attributionControl: { compact: true } }, opts));
  return m;
}
function drawPlanMap() {
  planMarkers.forEach(m => m.remove()); planMarkers = [];
  const coords = [];
  S.stops.forEach((s, i) => {
    if (!hasCoord(s)) return;
    coords.push(ll(s));
    planMarkers.push(new maplibregl.Marker({ element: pinEl(i + 1, s.status) }).setLngLat(ll(s)).addTo(planMap));
  });
  const set = () => {
    const src = planMap.getSource('order');
    const data = { type: 'Feature', geometry: { type: 'LineString', coordinates: coords } };
    if (src) src.setData(data);
    else { planMap.addSource('order', { type: 'geojson', data }); planMap.addLayer({ id: 'order', type: 'line', source: 'order', paint: { 'line-color': '#1565c0', 'line-width': 3, 'line-dasharray': [2, 1.5] } }); }
  };
  if (planMap.isStyleLoaded()) set(); else planMap.once('load', set);
  if (coords.length) {
    const b = coords.reduce((b, c) => b.extend(c), new maplibregl.LngLatBounds(coords[0], coords[0]));
    planMap.fitBounds(b, { padding: 40, maxZoom: 15, duration: 0 });
  }
}
function toggleMap() {
  const el = $('planMap');
  el.classList.toggle('hidden');
  if (!el.classList.contains('hidden')) {
    if (!planMap) { planMap = newMap(el); }
    planMap.resize(); drawPlanMap();
  }
}
let pickMap = null, pickMarker = null, pickIdx = null, pickLL = null;
function pickOnMap(i) {
  pickIdx = i; pickLL = null;
  $('picker').classList.remove('hidden');
  $('pickInfo').textContent = 'Tap the map where stop ' + (i + 1) + ' is';
  const s = S.stops[i];
  if (!pickMap) {
    pickMap = newMap($('pickMap'));
    pickMap.on('click', e => { pickLL = [e.lngLat.lng, e.lngLat.lat]; if (!pickMarker) pickMarker = new maplibregl.Marker({ color: '#d32f2f' }); pickMarker.setLngLat(pickLL).addTo(pickMap); $('pickInfo').textContent = 'Location set. Tap Save.'; });
  }
  pickMap.resize();
  if (pickMarker) pickMarker.remove();
  const c = hasCoord(s) ? ll(s) : pos ? [pos.lon, pos.lat] : (S.stops.find(hasCoord) ? ll(S.stops.find(hasCoord)) : null);
  if (c) pickMap.jumpTo({ center: c, zoom: 16 });
  if (hasCoord(s)) { pickMarker = pickMarker || new maplibregl.Marker({ color: '#d32f2f' }); pickMarker.setLngLat(c).addTo(pickMap); }
}
$('pickCancel').onclick = () => $('picker').classList.add('hidden');
$('pickOk').onclick = () => {
  if (!pickLL) return toast('Tap the map first');
  const s = S.stops[pickIdx]; s.lon = pickLL[0]; s.lat = pickLL[1]; s.found = 'Set on map'; s.failed = false; S.estimate = null;
  save(); $('picker').classList.add('hidden'); renderPlanner();
};

// ---------- navigation ----------
let navMap = null, me = null, stopMarkers = [], nav = null, follow = true;
const ARROW = { 'uturn': 180, 'sharp right': 135, 'right': 90, 'slight right': 45, 'straight': 0, 'slight left': -45, 'left': -90, 'sharp left': -135 };
function arrowSvg(step) {
  const m = step.maneuver;
  if (m.type === 'arrive') return '<svg viewBox="0 0 24 24"><path fill="#fff" d="M14.4 6 14 4H5v17h2v-7h5.6l.4 2h7V6z"/></svg>';
  if (/roundabout|rotary/.test(m.type)) return '<svg viewBox="0 0 24 24"><circle cx="12" cy="10" r="5" fill="none" stroke="#fff" stroke-width="2.5"/><path d="M12 15v7" stroke="#fff" stroke-width="2.5"/><path fill="#fff" d="m17 3 3 4-5 1z"/></svg>';
  const a = ARROW[m.modifier] || 0;
  if (a === 180) return '<svg viewBox="0 0 24 24"><path fill="none" stroke="#fff" stroke-width="2.8" d="M16 21V10a4 4 0 0 0-8 0v5"/><path fill="#fff" d="m4 14 4 5 4-5z"/></svg>';
  return '<svg viewBox="0 0 24 24" style="transform:rotate(' + a + 'deg)"><path fill="#fff" d="M12 2 5 10h4.5v12h5V10H19z"/></svg>';
}
const ORD = n => n + (n % 10 === 1 && n % 100 !== 11 ? 'st' : n % 10 === 2 && n % 100 !== 12 ? 'nd' : n % 10 === 3 && n % 100 !== 13 ? 'rd' : 'th');
function instr(step) {
  const m = step.maneuver, mod = m.modifier || 'straight';
  const road = step.name || step.ref || '';
  const onto = road ? ' onto ' + road : '';
  const dir = { 'uturn': 'Make a U-turn', 'sharp right': 'Turn sharp right', 'right': 'Turn right', 'slight right': 'Bear right', 'straight': 'Go straight', 'slight left': 'Bear left', 'left': 'Turn left', 'sharp left': 'Turn sharp left' }[mod] || 'Continue';
  switch (m.type) {
    case 'depart': return 'Head ' + compass(m.bearing_after) + (road ? ' on ' + road : '');
    case 'arrive': return 'Arrive at the stop' + (mod === 'left' ? ' (on the left)' : mod === 'right' ? ' (on the right)' : '');
    case 'roundabout': case 'rotary': case 'roundabout turn':
      return m.exit ? 'At the roundabout, take the ' + ORD(m.exit) + ' exit' + onto : 'Enter the roundabout';
    case 'exit roundabout': case 'exit rotary': return 'Exit the roundabout' + onto;
    case 'merge': return 'Merge' + (mod.includes('left') ? ' left' : mod.includes('right') ? ' right' : '') + onto;
    case 'on ramp': return 'Take the ramp' + (mod.includes('left') ? ' on the left' : mod.includes('right') ? ' on the right' : '') + onto;
    case 'off ramp': return 'Take the exit' + (step.destinations ? ' towards ' + step.destinations : onto);
    case 'fork': return 'Keep ' + (mod.includes('left') ? 'left' : 'right') + ' at the fork' + onto;
    case 'end of road': return dir + ' at the end of the road' + onto;
    case 'continue': case 'new name': return (mod === 'straight' ? 'Continue' : dir) + onto;
    default: return dir + onto;
  }
}
function compass(b) { return ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'][Math.round(((b || 0) % 360) / 45) % 8]; }
function meSvg() { return '<svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="17" fill="#fff"/><circle cx="20" cy="20" r="14" fill="#1a73e8"/><path fill="#fff" d="M20 8 28 29 20 24 12 29z"/></svg>'; }

function nextOpen(from) {
  for (let i = from; i < S.stops.length; i++) if (!S.stops[i].status && hasCoord(S.stops[i])) return i;
  return -1;
}
async function startTour(resume) {
  if (!S.stops.length) return toast('Add stops first');
  if (S.stops.some(s => !hasCoord(s) && !s.failed)) await geocodeMissing();
  const i = resume && S.active != null && !S.stops[S.active].status ? S.active : nextOpen(0);
  if (i < 0) return toast(S.stops.some(s => !s.status) ? 'Open stops have no location. Edit them first.' : 'All stops are done!');
  startNav(i);
}
function showScreen(id) { document.querySelectorAll('.screen').forEach(s => s.classList.toggle('active', s.id === id)); }
function startNav(i) {
  S.active = i; save();
  showScreen('nav');
  if (!navMap) {
    navMap = newMap($('navMap'), { pitch: 55, zoom: 16, maxPitch: 70 });
    navMap.on('dragstart', () => setFollow(false));
    navMap.on('load', () => {
      navMap.addSource('route', { type: 'geojson', data: emptyLine() });
      navMap.addLayer({ id: 'route-case', type: 'line', source: 'route', layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': '#0b57d0', 'line-width': 12 } });
      navMap.addLayer({ id: 'route', type: 'line', source: 'route', layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': '#4285f4', 'line-width': 8 } });
      if (nav && nav.route) setRouteLine();
    });
    const el = document.createElement('div'); el.className = 'me'; el.innerHTML = meSvg();
    me = new maplibregl.Marker({ element: el, rotationAlignment: 'map', pitchAlignment: 'map' });
  }
  navMap.resize();
  stopMarkers.forEach(m => m.remove()); stopMarkers = [];
  S.stops.forEach((s, k) => { if (hasCoord(s)) stopMarkers.push(new maplibregl.Marker({ element: pinEl(k + 1, k === i ? 'cur' : s.status) }).setLngLat(ll(s)).addTo(navMap)); });
  const s = S.stops[i];
  const total = S.stops.length;
  $('ncStop').textContent = 'Stop ' + (i + 1) + ' of ' + total;
  $('ncAddr').textContent = s.address;
  $('ncNote').textContent = s.note || '';
  $('ncMeta').innerHTML = '';
  $('arrive').classList.add('hidden');
  $('bArrow').innerHTML = ''; $('bDist').textContent = ''; $('bInstr').textContent = 'Getting your location…'; $('bThen').classList.add('hidden');
  nav = { idx: i, route: null, off: 0, lastReroute: 0, seg: 0, arrived: false, heading: 0, routing: false };
  setFollow(true);
  if (!pos) navMap.jumpTo({ center: ll(s), zoom: 15 });
  startLocation();
  if (pos) onPos(pos);
  if (SIM) simStart();
}
function emptyLine() { return { type: 'Feature', geometry: { type: 'LineString', coordinates: [] } }; }
function setFollow(f) { follow = f; $('btnRecenter').classList.toggle('hidden', f); if (f && nav && nav.last) camera(nav.last, nav.heading, 0); }
async function fetchRoute(p) {
  if (!nav || nav.routing) return;
  nav.routing = true; nav.lastReroute = Date.now();
  const target = S.stops[nav.idx], myIdx = nav.idx;
  try {
    const bearingParam = p.heading != null && p.speed > 2 ? '&bearings=' + Math.round(p.heading) + ',60;' : '';
    const j = await osrm('route', [[p.lon, p.lat], ll(target)], 'overview=full&geometries=geojson&steps=true' + bearingParam);
    if (!nav || nav.idx !== myIdx) return;
    const r = j.routes[0];
    const pts = r.geometry.coordinates, cum = [0];
    for (let k = 1; k < pts.length; k++) cum.push(cum[k - 1] + hav(pts[k - 1], pts[k]));
    const glen = cum[cum.length - 1] || 1;
    const steps = []; let acc = 0;
    r.legs[0].steps.forEach(st => { steps.push({ st, at: acc }); acc += st.distance; });
    const scale = glen / (acc || 1);
    steps.forEach(x => x.at *= scale);
    nav.route = { pts, cum, steps, len: glen, dur: r.duration };
    nav.seg = 0; nav.off = 0;
    setRouteLine();
    onPos(p, true);
  } catch (e) {
    $('bInstr').textContent = 'No route found (check internet). Retrying…';
  } finally { if (nav) nav.routing = false; }
}
function setRouteLine(fromAlong) {
  const src = navMap && navMap.getSource('route');
  if (!src || !nav || !nav.route) return;
  const R2 = nav.route;
  let coords = R2.pts;
  if (fromAlong != null) {
    const k = nav.seg;
    coords = [fromAlong].concat(R2.pts.slice(k + 1));
  }
  src.setData({ type: 'Feature', geometry: { type: 'LineString', coordinates: coords } });
}
function snap(p) {
  const R2 = nav.route, pts = R2.pts;
  const lat0 = rad(p.lat), kx = 111320 * Math.cos(lat0), ky = 110540;
  const X = c => [(c[0] - p.lon) * kx, (c[1] - p.lat) * ky];
  let best = { d: Infinity };
  const test = (a, b) => {
    for (let k = a; k < b; k++) {
      const A = X(pts[k]), B = X(pts[k + 1]);
      const dx = B[0] - A[0], dy = B[1] - A[1], L2 = dx * dx + dy * dy;
      let t = L2 ? -(A[0] * dx + A[1] * dy) / L2 : 0; t = Math.max(0, Math.min(1, t));
      const px = A[0] + t * dx, py = A[1] + t * dy, d = Math.hypot(px, py);
      if (d < best.d) best = { d, k, t };
    }
  };
  test(Math.max(0, nav.seg - 3), Math.min(pts.length - 1, nav.seg + 80));
  if (best.d > 40) test(0, pts.length - 1);
  const k = best.k, a = pts[k], b = pts[k + 1];
  const point = [a[0] + (b[0] - a[0]) * best.t, a[1] + (b[1] - a[1]) * best.t];
  const along = R2.cum[k] + (R2.cum[k + 1] - R2.cum[k]) * best.t;
  return { d: best.d, k, point, along, segBearing: bearing(a, b) };
}
function camera(c, heading, dur) {
  if (!follow) return;
  const h = navMap.getContainer().clientHeight;
  navMap.easeTo({ center: c, bearing: heading, pitch: 55, zoom: S.settings.mode === 'foot' ? 18 : 17, duration: dur == null ? 900 : dur, easing: t => t, offset: [0, h * 0.22] });
}
function onPos(p, fresh) {
  if (!nav || $('nav').classList.contains('active') === false) return;
  const target = S.stops[nav.idx];
  let c = [p.lon, p.lat], heading = nav.heading;
  if (p.heading != null && p.speed != null && p.speed > 1.5) heading = p.heading;
  const straight = hav(c, ll(target));
  if (!nav.route) {
    if (!nav.routing) fetchRoute(p);
    me.setLngLat(c).setRotation(heading).addTo(navMap);
    nav.last = c;
    camera(c, heading);
    return;
  }
  const sn = snap(p);
  const onRoute = sn.d < Math.max(30, Math.min(80, (p.acc || 10) * 1.5));
  if (onRoute) {
    nav.off = 0; nav.seg = sn.k; c = sn.point;
    if (!(p.speed > 1.5 && p.heading != null)) heading = sn.segBearing;
  } else if (!fresh) {
    nav.off++;
    if (nav.off >= 3 && Date.now() - nav.lastReroute > 6000) fetchRoute(p);
  }
  nav.heading = heading; nav.last = c;
  me.setLngLat(c).setRotation(heading).addTo(navMap);
  camera(c, heading);
  if (onRoute) setRouteLine(c);
  const R2 = nav.route, along = onRoute ? sn.along : R2.cum[nav.seg];
  // upcoming maneuver
  let si = R2.steps.findIndex(x => x.at > along + 3);
  if (si < 0) si = R2.steps.length - 1;
  const step = R2.steps[si];
  const toTurn = Math.max(0, step.at - along);
  $('bArrow').innerHTML = arrowSvg(step.st);
  $('bDist').textContent = fmtDist(toTurn);
  $('bInstr').textContent = onRoute ? instr(step.st) : 'Rerouting…';
  const nx = R2.steps[si + 1];
  if (nx && nx.at - step.at < 150 && step.st.maneuver.type !== 'arrive') { $('bThen').innerHTML = 'Then ' + arrowSvg(nx.st); $('bThen').classList.remove('hidden'); }
  else $('bThen').classList.add('hidden');
  const remain = Math.max(0, R2.len - along), secs = R2.dur * remain / R2.len;
  $('ncMeta').innerHTML = '<div class="eta"><b>' + fmtTime(secs) + '</b><span>' + fmtDist(remain) + ' · arrive ' + clock(secs) + '</span></div>';
  if (!nav.arrived && (straight < S.settings.radius || (remain < 20 && straight < 80))) arrived();
}
posListeners.push(p => onPos(p));
function arrived() {
  nav.arrived = true;
  vibrate(400);
  const s = S.stops[nav.idx];
  $('arStop').textContent = 'Stop ' + (nav.idx + 1) + ' of ' + S.stops.length;
  $('arAddr').textContent = s.address;
  $('arNote').textContent = s.note || '';
  const nxt = nextOpen(nav.idx + 1) >= 0 || S.stops.some((x, k) => k < nav.idx && !x.status && hasCoord(x));
  $('btnNext').innerHTML = nxt ? 'Next stop &#9654;' : 'Finish tour &#10003;';
  $('arrive').classList.remove('hidden');
}
function goNext(status) {
  if (!nav) return;
  S.stops[nav.idx].status = status || 'done';
  let n = nextOpen(nav.idx + 1);
  if (n < 0) n = nextOpen(0);
  save();
  if (n < 0) { endNav(); S.active = null; save(); renderPlanner(); dialog('Tour finished', '<p>All stops are done. Well done!</p>', [{ t: 'OK', c: 'primary' }]); return; }
  startNav(n);
}
function endNav() {
  nav = null; stopLocation(); simStop();
  if (me) me.remove();
  showScreen('planner'); renderPlanner();
}
$('btnNext').onclick = () => goNext('done');
$('btnStay').onclick = () => $('arrive').classList.add('hidden');
$('btnHere').onclick = () => { if (nav) arrived(); };
$('btnSkip').onclick = () => { if (confirm('Skip this stop?')) goNext('skipped'); };
$('btnEnd').onclick = () => { if (confirm('Stop navigation? Your progress is saved.')) endNav(); };
$('btnRecenter').onclick = () => setFollow(true);

// simulation (testing only: index.html?sim=1)
let simT = null;
function simStart() {
  simStop();
  let along = 0;
  if (!pos) { const s = S.stops[nav.idx]; onNativeLocation(s.lat + 0.01, s.lon + 0.01, 5, null, 0); }
  simT = setInterval(() => {
    if (!nav || !nav.route || nav.arrived) return;
    along = Math.min(nav.route.len, (nav.simAlong || 0) + 15); nav.simAlong = along;
    const cum = nav.route.cum, pts = nav.route.pts;
    let k = cum.findIndex(v => v >= along); if (k <= 0) k = 1;
    const t = (along - cum[k - 1]) / ((cum[k] - cum[k - 1]) || 1);
    const c = [pts[k - 1][0] + (pts[k][0] - pts[k - 1][0]) * t, pts[k - 1][1] + (pts[k][1] - pts[k - 1][1]) * t];
    onNativeLocation(c[1], c[0], 5, bearing(pts[k - 1], pts[k]), 15);
  }, 1000);
}
function simStop() { clearInterval(simT); simT = null; }

// ---------- import ----------
function activeToday(sc, d) {
  if (!sc || (!sc.from && !sc.to)) return true;
  d = d || new Date();
  const pad = n => String(n).padStart(2, '0');
  const md = pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const ymd = d.getFullYear() + '-' + md;
  const f = sc.from || '', t = sc.to || '';
  if (f.length === 10 || t.length === 10) return (!f || ymd >= f) && (!t || ymd <= t);
  if (f && t && f > t) return md >= f || md <= t;
  return (!f || md >= f) && (!t || md <= t);
}
function hm(min) { return Math.floor(min / 60) + ':' + String(min % 60).padStart(2, '0'); }
function smarttourStops(t) {
  return t.stops.slice().sort((a, b) => (a.position || 0) - (b.position || 0)).map(s => {
    const addr = [[s.street, s.houseNo].filter(Boolean).join(' '), [s.postal || t.defaultPostal, s.city || t.defaultCity].filter(Boolean).join(' ')].filter(Boolean).join(', ');
    const lines = [];
    if (s.workArea || s.description) lines.push(s.workArea || s.description);
    if (s.measure) lines.push(s.measure + ' ' + (s.unit === 'm2' ? 'm²' : s.unit || ''));
    if (s.notes) lines.push('⚠ ' + s.notes);
    const st = { id: S.nextId++, address: addr, note: lines.join('\n') };
    if (typeof s.lat === 'number' && typeof s.lon === 'number') { st.lat = s.lat; st.lon = s.lon; st.found = 'From tour file'; }
    if (s.schedule) {
      st.schedule = s.schedule;
      if (!activeToday(s.schedule)) { st.status = 'skipped'; st.note = 'NOT ACTIVE TODAY\n' + st.note; }
    }
    return st;
  });
}
function applyImport(stops, name, info) {
  S.stops = stops; S.active = null; S.estimate = null; S.tourName = name || ''; S.tourInfo = info || '';
  save(); renderPlanner();
  const off = stops.filter(s => s.status === 'skipped').length;
  toast('Loaded ' + stops.length + ' stops' + (off ? ' (' + off + ' not active today)' : ''), 4000);
  if (stops.some(s => !hasCoord(s))) geocodeMissing();
}
function importText(text) {
  text = (text || '').replace(/^\uFEFF/, '').trim();
  if (!text) return;
  let d = null;
  try { d = JSON.parse(text); } catch (e) {}
  const go = (stops, name, info) => {
    if (S.stops.length && !confirm('Replace your current ' + S.stops.length + ' stops with "' + (name || 'imported list') + '"?')) return;
    applyImport(stops, name, info);
  };
  if (d && Array.isArray(d.tours)) {
    const tours = d.tours.filter(t => t.stops && t.stops.length);
    if (!tours.length) return toast('No stops in this file');
    if (tours.length === 1) return go(smarttourStops(tours[0]), tours[0].name, tours[0].instructions);
    dialog('Choose tour', '<div class="hint">This file has ' + tours.length + ' tours.</div>',
      tours.map(t => ({ t: (t.name || 'Tour ' + t.routeNumber) + ' (' + t.stops.length + ')', c: 'primary', f: () => { setTimeout(() => go(smarttourStops(t), t.name, t.instructions), 0); } })).concat([{ t: 'Cancel' }]));
    return;
  }
  if (d) return toast('Unknown file format');
  const stops = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean).map(l => { const k = l.indexOf('|'); return { id: S.nextId++, address: (k >= 0 ? l.slice(0, k) : l).trim(), note: k >= 0 ? l.slice(k + 1).trim() : '' }; }).filter(s => s.address);
  if (stops.length) go(stops, 'Imported list');
}
window.importText = importText;
$('btnImport').onclick = () => { $('fileIn').value = ''; $('fileIn').click(); };
$('fileIn').onchange = e => { const f = e.target.files[0]; if (!f) return; const r = new FileReader(); r.onload = () => importText(r.result); r.readAsText(f); };
$('btnBundled').onclick = async () => { try { importText(await (await fetch('tours/tour2-rendsburg.smarttour')).text()); } catch (e) { toast('Could not load tour'); } };

// ---------- wiring ----------
$('btnAdd').onclick = () => editStop(null);
$('btnPaste').onclick = pasteList;
$('btnMapToggle').onclick = toggleMap;
$('btnSettings').onclick = settingsDlg;
$('btnOptimize').onclick = optimize;
$('btnStart').onclick = () => startTour(false);
$('btnResume').onclick = () => startTour(true);
window.onBack = () => {
  if (!$('dlg').classList.contains('hidden')) { closeDialog(); return true; }
  if (!$('picker').classList.contains('hidden')) { $('picker').classList.add('hidden'); return true; }
  if ($('nav').classList.contains('active')) { if (!$('arrive').classList.contains('hidden')) { $('arrive').classList.add('hidden'); return true; } if (confirm('Stop navigation? Your progress is saved.')) endNav(); return true; }
  return false;
};
renderPlanner();
if (window.Android && Android.takeImport) { const t = Android.takeImport(); if (t) setTimeout(() => importText(t), 300); }
if (S.stops.some(s => !hasCoord(s) && !s.failed)) geocodeMissing();
