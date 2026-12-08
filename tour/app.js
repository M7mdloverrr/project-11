'use strict';
const $ = id => document.getElementById(id);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const STYLE = 'https://tiles.openfreemap.org/styles/liberty';
const SAT_TILES = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
const SIM = /[?&]sim=1/.test(location.search);
const IS_ANDROID = !!window.Android;

// ---------- state ----------
const KEY = 'tournav.v2';
let D = load();
function def() { return { users: [], tours: [], progress: {}, settings: { mode: 'car', radius: 40, sat: false }, nextId: 1 }; }
function load() {
  let d = null;
  try { d = JSON.parse(localStorage.getItem(KEY)); } catch (e) {}
  if (!d) {
    d = def();
    try {
      const o = JSON.parse(localStorage.getItem('tournav.v1'));
      if (o && o.stops && o.stops.length) {
        const t = { id: 'T' + d.nextId++, name: o.tourName || 'My tour', info: o.tourInfo || '', stops: o.stops.map(s => Object.assign({}, s, { id: d.nextId++, status: undefined })), created: Date.now() };
        d.tours.push(t);
      }
    } catch (e) {}
  }
  d = Object.assign(def(), d); d.settings = Object.assign(def().settings, d.settings);
  return d;
}
function save() { if (window.markChanges) markChanges(); if (window.syncSoon) syncSoon(); try { localStorage.setItem(KEY, JSON.stringify(D)); } catch (e) { toast('Storage full – could not save!', 5000); } }
let _lastId = 0;
const newId = () => { let n = Date.now() * 1000 + Math.floor(Math.random() * 1000); if (n <= _lastId) n = _lastId + 1; _lastId = n; return n; };
function resetProg(t) { D.progress[t.id] = { day: today(), status: {}, active: null, rs: Date.now() }; }
let T = null; // current tour
let ME = null; // logged-in user
const isAdmin = () => ME && ME.role === 'admin';
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

// ---------- helpers ----------
function toast(t, ms) { const el = $('toast'); el.textContent = t; el.classList.remove('hidden'); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.add('hidden'), ms || 2600); }
window.toast = toast;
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
const fmtDist = m => '\u2066' + fmtDist0(m) + '\u2069';
const bidi = x => String(x || '').replace(/\d[\d.,]*\s?(?:km|qm|m²|m2|m|cm|kg|l)(?![a-zA-Zäöü])/g, w => '\u2066' + w + '\u2069');
function fmtDist0(m) {
  if (m >= 10000) return Math.round(m / 1000) + ' km';
  if (m >= 1000) return (m / 1000).toFixed(1) + ' km';
  if (m >= 300) return Math.round(m / 50) * 50 + ' m';
  return Math.max(0, Math.round(m / 10) * 10) + ' m';
}
function fmtTime(s) { const m = Math.round(s / 60); return m < 60 ? m + ' min' : Math.floor(m / 60) + ' h ' + (m % 60) + ' min'; }
const pad = n => String(n).padStart(2, '0');
function clock(sec) { const d = new Date(Date.now() + sec * 1000); return d.getHours() + ':' + pad(d.getMinutes()); }
const hasCoord = s => typeof s.lat === 'number' && typeof s.lon === 'number';
const ll = s => [s.lon, s.lat];
const ymd = d => (d = d || new Date(), d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()));
const today = () => ymd();
const fmtDay = s => { const p = s.split('-'); return p.length === 3 ? p[2] + '.' + p[1] + '.' + p[0] : p.length === 2 ? p[1] + '.' + p[0] + '.' : s; };
const fmtDT = ts => { const d = new Date(ts); return pad(d.getDate()) + '.' + pad(d.getMonth() + 1) + '.' + d.getFullYear() + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()); };
const hm = min => Math.floor(min / 60) + ':' + pad(min % 60);
const toMin = v => { const m = /^(\d{1,2}):(\d{2})$/.exec(v || ''); return m ? (+m[1]) * 60 + (+m[2]) : null; };
const minToInput = m => m == null ? '' : pad(Math.floor(m / 60)) + ':' + pad(m % 60);
function vibrate(ms) { if (IS_ANDROID) Android.vibrate(ms); else if (navigator.vibrate) navigator.vibrate(ms); }
function showScreen(id) { document.querySelectorAll('.screen').forEach(s => s.classList.toggle('active', s.id === id)); }
const curScreen = () => (document.querySelector('.screen.active') || {}).id;
function loadScript(src) {
  return new Promise((res, rej) => { if (document.querySelector('script[src="' + src + '"]')) return res(); const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('Could not load ' + src)); document.head.appendChild(s); });
}

// ---------- dialogs ----------
function dialog(title, html, buttons) {
  $('dlgTitle').textContent = title; $('dlgBody').innerHTML = html;
  const bb = $('dlgBtns'); bb.innerHTML = '';
  buttons.forEach(b => { const el = document.createElement('button'); el.textContent = b.t; if (b.c) el.className = b.c; el.onclick = async () => { if (b.f && (await b.f()) === false) return; if (!b.keep) closeDialog(); }; bb.appendChild(el); });
  $('dlg').classList.remove('hidden');
}
function closeDialog() { $('dlg').classList.add('hidden'); }
function menu(title, items) {
  dialog(title, '<div class="menu">' + items.map((it, k) => '<button data-k="' + k + '" class="' + (it.c || '') + '">' + esc(it.t) + '</button>').join('') + '</div>', [{ t: 'Close' }]);
  $('dlgBody').querySelectorAll('button').forEach(b => b.onclick = () => { closeDialog(); items[+b.dataset.k].f(); });
}

// ---------- schedule ----------
// schedule: { from, to: 'YYYY-MM-DD' or yearly 'MM-DD', startMin, endMin, days:[0..6] }
function activeOn(sc, d) {
  if (!sc) return true;
  d = d || new Date();
  if (sc.days && sc.days.length && !sc.days.includes(d.getDay())) return false;
  if (!sc.from && !sc.to) return true;
  const md = pad(d.getMonth() + 1) + '-' + pad(d.getDate()), full = d.getFullYear() + '-' + md;
  const f = sc.from || '', t = sc.to || '';
  if (f.length === 10 || t.length === 10) return (!f || full >= f) && (!t || full <= t);
  if (f && t && f > t) return md >= f || md <= t;
  return (!f || md >= f) && (!t || md <= t);
}
function schedText(sc) {
  if (!sc) return '';
  const p = [];
  if (sc.from && sc.from === sc.to) p.push('Only ' + fmtDay(sc.from));
  else if (sc.from || sc.to) p.push((sc.from ? fmtDay(sc.from) : '…') + ' – ' + (sc.to ? fmtDay(sc.to) : '…') + (((sc.from || sc.to || '').length === 5) ? ' every year' : ''));
  if (sc.days && sc.days.length && sc.days.length < 7) p.push(sc.days.map(x => 'Sun Mon Tue Wed Thu Fri Sat'.split(' ')[x]).join(', '));
  return p.join(' · ');
}
function timeText(sc) {
  if (!sc) return '';
  if (sc.startMin != null && sc.endMin != null) return sc.startMin === sc.endMin ? 'At ' + hm(sc.startMin) : hm(sc.startMin) + ' – ' + hm(sc.endMin);
  if (sc.startMin != null) return 'Not before ' + hm(sc.startMin);
  if (sc.endMin != null) return 'Ready by ' + hm(sc.endMin);
  return '';
}
function timeWarn(sc) {
  if (!sc) return '';
  const n = new Date(), m = n.getHours() * 60 + n.getMinutes();
  if (sc.startMin != null && m < sc.startMin) return 'Too early – not before ' + hm(sc.startMin);
  if (sc.endMin != null && m > sc.endMin) return 'Late – should be ready by ' + hm(sc.endMin);
  return '';
}

// ---------- local database (photos + history) ----------
let dbp = null;
function db() {
  return dbp || (dbp = new Promise((res, rej) => {
    const r = indexedDB.open('tournav', 1);
    r.onupgradeneeded = () => { const d = r.result; d.createObjectStore('photos', { keyPath: 'id' }); d.createObjectStore('blobs'); d.createObjectStore('visits', { keyPath: 'id' }); };
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  }));
}
async function idb(store, mode, fn) {
  const d = await db();
  return new Promise((res, rej) => {
    const tx = d.transaction(store, mode), r = fn(tx.objectStore(store));
    tx.oncomplete = () => res(r && r.result); tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error);
  });
}
const idbAll = store => idb(store, 'readonly', s => s.getAll());
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
function logVisit(stop, status) {
  if (!T) return;
  return idb('visits', 'readwrite', s => s.put({ id: uid(), ts: Date.now(), day: today(), tourId: T.id, tourName: T.name, stopId: stop.id, address: stop.address, user: ME ? ME.name : '', status })).then(() => window.syncSoon && syncSoon()).catch(() => {});
}
function loadImg(file) {
  return new Promise((res, rej) => { const u = URL.createObjectURL(file), im = new Image(); im.onload = () => { res(im); setTimeout(() => URL.revokeObjectURL(u), 1000); }; im.onerror = () => rej(new Error('Not an image')); im.src = u; });
}
function scaled(im, max, q, asUrl) {
  const k = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight));
  const c = document.createElement('canvas'); c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k);
  c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
  if (asUrl) return Promise.resolve(c.toDataURL('image/jpeg', q));
  return new Promise(r => c.toBlob(r, 'image/jpeg', q));
}
async function addPhotos(stop, files) {
  let n = 0;
  for (const f of files) {
    try {
      busy('Saving photo ' + (n + 1) + ' / ' + files.length + '…');
      const im = await loadImg(f);
      const blob = await scaled(im, 1600, 0.82), thumb = await scaled(im, 260, 0.7, true);
      const id = uid();
      await idb('blobs', 'readwrite', s => s.put(blob, id));
      await idb('photos', 'readwrite', s => s.put({ id, ts: Date.now(), day: today(), tourId: T.id, tourName: T.name, stopId: stop.id, address: stop.address, user: ME ? ME.name : '', thumb }));
      n++;
    } catch (e) { toast('Could not save a photo: ' + e.message, 4000); }
  }
  busy(false);
  if (n && window.syncSoon) syncSoon(500);
  if (n) toast(n + ' photo' + (n > 1 ? 's' : '') + ' saved');
  return n;
}
let photoTarget = null;
function pickPhotos(stop, after) { photoTarget = { stop, after }; $('photoIn').value = ''; $('photoIn').click(); }
$('photoIn').onchange = async e => {
  const files = Array.from(e.target.files || []); const pt = photoTarget; photoTarget = null;
  if (!files.length || !pt) return;
  if (pt.ocr) return pt.ocr(files);
  await addPhotos(pt.stop, files);
  if (pt.after) pt.after();
};
async function photosFor(tourId, stopId) { return (await idbAll('photos')).filter(p => p.tourId === tourId && p.stopId === stopId).sort((a, b) => b.ts - a.ts); }
let viewerUrl = null;
async function openPhoto(p, onDel) {
  busy(t('Loading…'));
  const blob = await photoBlob(p);
  busy(false);
  if (viewerUrl) URL.revokeObjectURL(viewerUrl);
  viewerUrl = blob ? URL.createObjectURL(blob) : p.thumb;
  $('vImg').src = viewerUrl;
  $('vInfo').innerHTML = '<b>' + esc(p.address) + '</b><br>' + esc(p.tourName) + ' · ' + fmtDT(p.ts) + (p.user ? ' · ' + esc(p.user) : '');
  $('viewer').classList.remove('hidden');
  $('vClose').onclick = closeViewer;
  $('vDel').classList.toggle('hidden', !(isAdmin() || (ME && p.user === ME.name)));
  $('vDel').onclick = async () => {
    if (!confirm('Delete this photo?')) return;
    await idb('photos', 'readwrite', s => s.delete(p.id)); await idb('blobs', 'readwrite', s => s.delete(p.id)); if (p.up) { (D.photoDel = D.photoDel || []).push({ id: p.id, mon: p.day.slice(0, 7) }); save(); }
    closeViewer(); if (onDel) onDel();
  };
  $('vShare').onclick = () => shareBlob(blob || dataUrlBlob(p.thumb), 'photo-' + p.day + '-' + p.address.replace(/[^\wäöüß]+/gi, '_').slice(0, 40) + '.jpg', 'image/jpeg');
}
function closeViewer() { $('viewer').classList.add('hidden'); $('vImg').src = ''; }
function dataUrlBlob(u) { const [h, b] = u.split(','); const bin = atob(b), a = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i); return new Blob([a], { type: h.slice(5).split(';')[0] }); }
async function shareBlob(blob, name, mime) {
  if (IS_ANDROID && Android.shareFile) {
    const b64 = await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result.split(',')[1]); fr.readAsDataURL(blob); });
    return Android.shareFile(name, mime, b64);
  }
  const file = new File([blob], name, { type: mime });
  if (navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
}

// ---------- users (shared, password-locked, see sync.js) ----------
const users = () => (ACC && ACC.users) || [];
const PW_MIN = 8;
function setMe(u) {
  ME = u; localStorage.setItem('tournav.me', u ? u.id : '');
  if (!u) { TOKEN = null; localStorage.removeItem('tournav.tk'); }
  document.body.classList.toggle('admin', isAdmin());
}
async function renderLogin() {
  showScreen('login');
  const box = $('loginBody');
  if (!users().length) box.innerHTML = '<p class="hint">Loading…</p>';
  await loadAccounts();
  if (curScreen() !== 'login') return;
  if (!users().length) {
    box.innerHTML = '<p class="hint">Internet is needed for the first login.</p><button id="lRetry" class="primary">Try again</button>';
    $('lRetry').onclick = renderLogin; return;
  }
  let sel = users().length === 1 ? users()[0] : users().find(u => u.id === localStorage.getItem('tournav.last')) || null;
  box.innerHTML = '<label>Who are you?</label><div class="userpick" id="lUsers"></div><label>Password</label><input id="lPw" type="password" autocomplete="current-password"><button id="lGo" class="primary">Log in</button>';
  const draw = () => { $('lUsers').innerHTML = ''; users().forEach(u => { const b = document.createElement('button'); b.textContent = u.name + (u.role === 'admin' ? ' (admin)' : ''); if (sel && sel.id === u.id) b.className = 'sel'; b.onclick = () => { sel = u; draw(); $('lPw').focus(); }; $('lUsers').appendChild(b); }); };
  draw();
  const go = async () => {
    if (!sel) return toast('Tap your name first');
    busy(t('Checking password…'));
    const sec = await unlock(sel, $('lPw').value);
    busy(false);
    if (!sec || !sec.token) { $('lPw').value = ''; return toast('Wrong password'); }
    TOKEN = sec.token; localStorage.setItem('tournav.tk', TOKEN);
    localStorage.setItem('tournav.last', sel.id); setMe(sel); afterLogin();
  };
  $('lGo').onclick = go; $('lPw').onkeydown = e => { if (e.key === 'Enter') go(); };
}
function afterLogin() {
  renderHome();
  syncNow();
  if (pendingFile) { const f = pendingFile; pendingFile = null; handleFile(f, null); }
}
function logout() { if (nav) endNav(); setMe(null); T = null; renderLogin(); }
async function renderUsers() {
  showScreen('workers');
  const draw = () => {
    const ul = $('userList'); ul.innerHTML = '';
    users().forEach(u => {
      const li = document.createElement('li'); li.className = 'card';
      li.innerHTML = '<div class="grow"><h3>' + esc(u.name) + '</h3><div class="sub">' + (u.role === 'admin' ? 'Admin' : 'Worker') + (ME && u.id === ME.id ? ' · you' : '') + '</div></div><button>Edit</button>';
      li.querySelector('button').onclick = () => editUser(u);
      ul.appendChild(li);
    });
  };
  draw(); await loadAccounts(); if (curScreen() === 'workers') draw();
}
async function saveAcc(fn, okMsg) {
  busy(t('Saving…'));
  try { const r = await editAccounts(fn); busy(false); if (r !== false && okMsg) toast(okMsg); return r !== false; }
  catch (e) { busy(false); toast(t('No internet – could not save. Try again.'), 4000); return false; }
}
function editUser(u) {
  const isNew = !u;
  dialog(isNew ? 'Add worker' : esc(u.name), '<label>Name</label><input id="uName" value="' + esc(u ? u.name : '') + '"><label>Role</label><select id="uRole"><option value="worker">Worker (navigate, photos)</option><option value="admin">Admin (can edit everything)</option></select>' +
    '<label>' + (isNew ? 'Password' : 'New password (leave empty to keep)') + '</label><input id="uPw" type="text" autocomplete="off" autocapitalize="off" spellcheck="false"><div class="hint">At least 8 characters</div>',
    [].concat(isNew || (ME && u.id === ME.id) ? [] : [{ t: 'Delete', c: 'danger', f: async () => {
      if (!confirm('Delete ' + u.name + '?')) return false;
      await saveAcc(acc => { acc.users = acc.users.filter(x => x.id !== u.id); });
      renderUsers();
    } }],
      [{ t: 'Cancel' }, { t: 'Save', c: 'primary', f: async () => {
        const name = $('uName').value.trim(), pw = $('uPw').value, role = $('uRole').value;
        if (!name) { toast('Enter a name'); return false; }
        if (users().some(x => (!u || x.id !== u.id) && x.name.toLowerCase() === name.toLowerCase())) { toast('This name already exists'); return false; }
        if ((isNew || pw) && pw.length < PW_MIN) { toast('Password: at least 8 characters'); return false; }
        if (!isNew && u.role === 'admin' && role !== 'admin' && users().filter(x => x.role === 'admin').length < 2) { toast('Keep at least one admin'); return false; }
        const ok = await saveAcc(async acc => {
          let x = isNew ? null : acc.users.find(y => y.id === u.id);
          if (!x) { x = { id: 'U' + newId() }; acc.users.push(x); }
          x.name = name; x.role = role;
          if (pw) await lockFor(x, pw, { token: TOKEN });
        }, t('Saved'));
        if (!ok) return false;
        if (ME && !isNew && u.id === ME.id) setMe(users().find(y => y.id === ME.id) || ME);
        renderUsers();
      } }]));
  $('uRole').value = u ? u.role : 'worker';
}
function changeOwnPw() {
  dialog('Change password', '<label>Current password</label><input id="cOld" type="password"><label>New password</label><input id="cNew" type="password"><div class="hint">At least 8 characters</div>',
    [{ t: 'Cancel' }, { t: 'Save', c: 'primary', f: async () => {
      const me = users().find(x => x.id === ME.id) || ME;
      if (!(await unlock(me, $('cOld').value))) { toast('Wrong password'); return false; }
      const pw = $('cNew').value;
      if (pw.length < PW_MIN) { toast('At least 8 characters'); return false; }
      return await saveAcc(async acc => { const x = acc.users.find(y => y.id === ME.id); if (!x) return false; await lockFor(x, pw, { token: TOKEN }); }, t('Password changed'));
    } }]);
}

// ---------- tours & progress ----------
function prog(t) {
  t = t || T;
  let p = D.progress[t.id];
  if (!p) p = D.progress[t.id] = { day: today(), status: {}, active: null };
  return p;
}
const stStatus = s => prog().status[s.id];
const isOpen = s => !stStatus(s) && activeOn(s.schedule);
function setStatus(s, v) { const p = prog(); if (v) p.status[s.id] = v; else delete p.status[s.id]; p.day = today(); save(); }
function findTour(id) { return D.tours.find(t => t.id === id); }
function newTour(name, stops, info) {
  const t = { id: 'T' + newId(), name: name || 'New tour', info: info || '', stops: stops || [], created: Date.now() };
  D.tours.unshift(t); save(); return t;
}
function renderHome() {
  T = null; showScreen('home');
  $('whoami').textContent = ME ? 'Logged in as ' + ME.name + (isAdmin() ? ' (admin)' : '') : '';
  const ul = $('tours'); ul.innerHTML = '';
  $('homeEmpty').classList.toggle('hidden', D.tours.length > 0);
  D.tours.forEach(t => {
    const p = D.progress[t.id], act = t.stops.filter(s => activeOn(s.schedule)).length;
    const done = p && p.day === today() ? Object.keys(p.status).length : 0;
    const li = document.createElement('li'); li.className = 'card';
    li.innerHTML = '<div class="grow"><h3 dir="auto">' + esc(t.name) + '</h3><div class="sub">' + t.stops.length + ' stops · ' + act + ' active today' + (done ? ' · ' + done + ' done today' : '') + '</div></div>' +
      (isAdmin() ? '<button data-a="m">&#8942;</button>' : '');
    let lp = null, lpDone = false;
    const lpStart = () => { lpDone = false; clearTimeout(lp); lp = setTimeout(() => { lpDone = true; if (navigator.vibrate) navigator.vibrate(30); isAdmin() ? tourMenu(t) : toast('Only the admin can edit tours'); }, 550); };
    const lpStop = () => clearTimeout(lp);
    li.addEventListener('pointerdown', lpStart); ['pointerup', 'pointercancel', 'pointerleave', 'pointermove'].forEach(ev => li.addEventListener(ev, e => { if (ev !== 'pointermove' || Math.abs(e.movementX) + Math.abs(e.movementY) > 6) lpStop(); }));
    li.oncontextmenu = e => e.preventDefault();
    li.onclick = e => { if (lpDone) { lpDone = false; return; } if (e.target.dataset.a === 'm') return tourMenu(t); openTour(t); };
    ul.appendChild(li);
  });
}
function openTour(t) { T = t; showScreen('planner'); if (planMap && !$('planWrap').classList.contains('hidden')) planMap.resize(); renderPlanner(); geocodeMissing(); }
function tourMenu(t) {
  menu(t.name, [
    { t: 'Open', f: () => openTour(t) },
    { t: 'Rename', f: () => renameTour(t) },
    { t: 'Duplicate', f: () => { const c = JSON.parse(JSON.stringify(t)); c.id = 'T' + newId(); c.name = t.name + ' (copy)'; c.created = Date.now(); c.stops.forEach(s => s.id = newId()); D.tours.splice(D.tours.indexOf(t) + 1, 0, c); save(); T ? openTour(c) : renderHome(); toast('Tour duplicated'); } },
    { t: 'Tour info / instructions', f: () => tourInfo(t) },
    { t: 'Reset today\'s progress', f: () => { if (!confirm('Mark all stops of this tour as not done?')) return; resetProg(t); save(); T ? renderPlanner() : renderHome(); } },
    { t: 'Export / share tour file', f: () => exportTours([t], t.name) },
    { t: 'Delete tour', c: 'danger', f: () => { if (!confirm('Delete the tour "' + t.name + '"? Photos and history stay saved.')) return; D.tours = D.tours.filter(x => x !== t); delete D.progress[t.id]; save(); renderHome(); } },
  ]);
}
function renameTour(t) {
  dialog('Rename tour', '<label>Name</label><input id="tName" dir="auto" value="' + esc(t.name) + '">', [{ t: 'Cancel' }, { t: 'Save', c: 'primary', f: () => { const n = $('tName').value.trim(); if (!n) return false; t.name = n; save(); T ? renderPlanner() : renderHome(); } }]);
  setTimeout(() => $('tName').select(), 50);
}
function tourInfo(t) {
  dialog('Tour info', '<textarea id="tInfo" dir="auto" style="min-height:200px"' + (isAdmin() ? '' : ' readonly') + '>' + esc(t.info || '') + '</textarea>',
    isAdmin() ? [{ t: 'Cancel' }, { t: 'Save', c: 'primary', f: () => { t.info = $('tInfo').value; save(); } }] : [{ t: 'Close' }]);
}
function exportTours(tours, name) {
  const out = { format: 'smarttour-routes', version: 1, app: 'tournav-2', tours: tours.map(t => ({ name: t.name, instructions: t.info || '', stops: t.stops.map((s, k) => {
    const o = { position: k + 1, address: s.address, note: s.note || '' };
    if (hasCoord(s)) { o.lat = s.lat; o.lon = s.lon; }
    if (s.schedule) o.schedule = s.schedule;
    return o;
  }) })) };
  shareBlob(new Blob([JSON.stringify(out, null, 1)], { type: 'application/json' }), (name || 'tours').replace(/[^\wäöüß.() -]+/gi, '_') + '.smarttour', 'application/json');
}
$('btnBackHome').onclick = renderHome;
document.querySelectorAll('.backhome').forEach(b => b.onclick = renderHome);
$('btnTourMenu').onclick = () => tourMenu(T);
$('btnNewTour').onclick = () => {
  dialog('New tour', '<label>Name</label><input id="tName" dir="auto" placeholder="e.g. Tour 3 Büdelsdorf">', [{ t: 'Cancel' }, { t: 'Create', c: 'primary', f: () => { const n = $('tName').value.trim(); if (!n) { toast('Enter a name'); return false; } openTour(newTour(n)); } }]);
  setTimeout(() => $('tName').focus(), 50);
};
$('btnMenu').onclick = () => menu('Menu', [].concat(
  isAdmin() ? [{ t: 'Workers & passwords', f: renderUsers }] : [],
  [{ t: 'History & photos', f: renderHistory }, { t: 'Settings', f: settingsDlg }, { t: 'Change my password', f: changeOwnPw }],
  isAdmin() && D.tours.length ? [{ t: 'Backup all tours (file)', f: () => exportTours(D.tours, 'all-tours-' + today()) }] : [],
  [{ t: 'Language', f: () => menu('Language', [['de', 'Deutsch'], ['ar', 'العربية'], ['en', 'English']].map(([l, n]) => ({ t: n, f: () => setLang(l) }))) }, { t: 'Install on iPhone / help', f: helpDlg }, { t: 'Log out', f: logout }]));
$('btnHistory').onclick = renderHistory;

// ---------- geocoding ----------
async function geocode(q) {
  const m = q.trim().match(/^(-?\d{1,2}\.\d+)\s*[, ]\s*(-?\d{1,3}\.\d+)$/);
  if (m) return { lat: +m[1], lon: +m[2], label: 'Coordinates' };
  let bias = '';
  if (pos) bias = '&lat=' + pos.lat + '&lon=' + pos.lon;
  else { const c = T && T.stops.find(hasCoord); if (c) bias = '&lat=' + c.lat + '&lon=' + c.lon; }
  try {
    const j = await (await fetch('https://photon.komoot.io/api/?limit=1&q=' + encodeURIComponent(q) + bias)).json();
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
    const j = await (await fetch('https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&q=' + encodeURIComponent(q))).json();
    if (j[0]) return { lat: +j[0].lat, lon: +j[0].lon, label: j[0].display_name.split(',').slice(0, 4).join(',') };
  } catch (e) {}
  return null;
}
async function geocodeMissing() {
  if (!T) return;
  const t = T, todo = t.stops.filter(s => !hasCoord(s) && !s.failed);
  if (!todo.length) return;
  for (let i = 0; i < todo.length; i++) {
    busy('Finding addresses… ' + (i + 1) + ' / ' + todo.length);
    const s = todo[i], g = await geocode(s.address);
    if (g) { s.lat = g.lat; s.lon = g.lon; s.found = g.label; s.failed = false; } else s.failed = true;
    save();
  }
  busy(false);
  if (T === t && curScreen() === 'planner') renderPlanner();
  const bad = t.stops.filter(s => !hasCoord(s)).length;
  if (bad) toast(bad + ' address(es) not found. Open the stop → Set on map.', 4500);
}

// ---------- routing ----------
function servers(kind) {
  const m = D.settings.mode, list = [];
  if (m === 'car') list.push('https://router.project-osrm.org/' + kind + '/v1/driving/');
  list.push('https://routing.openstreetmap.de/routed-' + (m === 'bike' ? 'bike' : m === 'foot' ? 'foot' : 'car') + '/' + kind + '/v1/driving/');
  return list;
}
async function osrm(kind, coords, params) {
  const path = coords.map(c => c[0].toFixed(6) + ',' + c[1].toFixed(6)).join(';');
  let err;
  for (const base of servers(kind)) {
    try { const j = await (await fetch(base + path + '?' + params)).json(); if (j.code === 'Ok') return j; err = new Error(j.message || j.code); } catch (e) { err = e; }
  }
  throw err;
}
// open path from node 0 visiting all nodes; nearest neighbour, then 2-opt + or-opt with random restarts
function tspOrder(C) {
  const n = C.length, cost = p => { let c = 0; for (let i = 1; i < p.length; i++) c += C[p[i - 1]][p[i]]; return c; };
  const left = new Set(); for (let i = 1; i < n; i++) left.add(i);
  let path = [0];
  while (left.size) { const last = path[path.length - 1]; let best = -1, bd = Infinity; for (const i of left) if (C[last][i] < bd) { bd = C[last][i]; best = i; } path.push(best); left.delete(best); }
  const improve = p => {
    let c = cost(p), imp = true, guard = 0;
    while (imp && guard++ < 100) {
      imp = false;
      for (let i = 1; i < n - 1; i++) for (let k = i + 1; k < n; k++) {
        const q = p.slice(0, i).concat(p.slice(i, k + 1).reverse(), p.slice(k + 1)), qc = cost(q);
        if (qc < c - 0.5) { p = q; c = qc; imp = true; }
      }
      for (let L = 1; L <= 3; L++) for (let i = 1; i + L <= n; i++) {
        const seg = p.slice(i, i + L), rest = p.slice(0, i).concat(p.slice(i + L));
        for (let j = 1; j <= rest.length; j++) for (const sg of [seg, seg.slice().reverse()]) {
          const q = rest.slice(0, j).concat(sg, rest.slice(j)), qc = cost(q);
          if (qc < c - 0.5) { p = q; c = qc; imp = true; }
        }
      }
    }
    return [p, c];
  };
  let [best, bc] = improve(path);
  const t0 = Date.now();
  for (let r = 0; r < 40 && n > 8 && Date.now() - t0 < 2500; r++) {
    const q = best.slice(), a = 1 + Math.floor(Math.random() * (n - 3)), b = a + 1 + Math.floor(Math.random() * (n - a - 2)), c2 = b + 1 + Math.floor(Math.random() * (n - b - 1));
    const kick = q.slice(0, a).concat(q.slice(b, c2), q.slice(a, b), q.slice(c2));
    const [p2, pc] = improve(kick);
    if (pc < bc - 0.5) { best = p2; bc = pc; }
  }
  return best;
}
const SORT_METHODS = ['Straight line', 'Streets', 'Smart'];
async function optimize() {
  const pend = T.stops.filter(isOpen), okStops = pend.filter(hasCoord);
  if (okStops.length < 2) return toast('Need at least 2 open stops with a location.');
  busy('Getting your location…');
  const p = await getPosition(10000);
  const start = p ? [p.lon, p.lat] : ll(okStops[0]);
  const pts = [start].concat(okStops.map(ll)), n = pts.length;
  let M = null;
  if (n <= 100) {
    busy('Calculating driving times between ' + okStops.length + ' stops…');
    try { M = (await osrm('table', pts, 'annotations=duration')).durations; for (let i = 0; i < n; i++) for (let k = 0; k < n; k++) if (M[i][k] == null) M[i][k] = hav(pts[i], pts[k]) / 8; } catch (e) { M = null; }
  }
  const real = !!M;
  if (!M) M = pts.map(a => pts.map(b => hav(a, b)));
  // each tap tries the next method: straight line, streets (nearest first), smart (stops <= 50 m apart are walked)
  const meth = T.sortM = ((T.sortM ?? -1) + 1) % SORT_METHODS.length;
  const C = M.map((r, i) => r.map((v, k) => { const w = hav(pts[i], pts[k]); return i && k && i !== k && w <= 50 ? Math.min(v, w / 1.3) : v; }));
  let path;
  if (meth === 0) path = tspOrder(pts.map(a => pts.map(b => hav(a, b))));
  else if (meth === 1) {
    path = [0]; const left = new Set(pts.map((_, i) => i).slice(1));
    while (left.size) { const l = path[path.length - 1]; let b = -1; for (const i of left) if (b < 0 || M[l][i] < M[l][b]) b = i; path.push(b); left.delete(b); }
  } else path = tspOrder(C);
  let total = 0; for (let i = 1; i < n; i++) total += C[path[i - 1]][path[i]];
  const ordered = path.slice(1).map(i => okStops[i - 1]);
  const rest = T.stops.filter(s => !ordered.includes(s));
  T.stops = T.stops.filter(s => stStatus(s)).concat(ordered, rest.filter(s => !stStatus(s)));
  T.estimate = real ? total : null;
  save(); busy(false); renderPlanner();
  toast(t('Sort {0}/3: {1}', meth + 1, SORT_METHODS[meth]) + (real ? ' – ' + t('approx. {0} min driving', Math.round(total / 60)) : '') + '. ' + t('Tap Sort again for the next method.'));
}

// ---------- planner ----------
let planMap = null, planMarkers = [], planRoadCache = {}, planRoadKey = '';
function badges(s) {
  const st = stStatus(s), b = [];
  if (st === 'done') b.push('<span class="badge done">Done</span>');
  if (st === 'skipped') b.push('<span class="badge off">Skipped</span>');
  if (s.schedule) {
    const on = activeOn(s.schedule), d = schedText(s.schedule), tt = timeText(s.schedule);
    if (!on) b.push('<span class="badge off">Not today</span>');
    if (d) b.push('<span class="badge">' + esc(d) + '</span>');
    if (tt) b.push('<span class="badge time">' + esc(tt) + '</span>');
  }
  if (s.photoCount) b.push('<span class="badge">&#128247; ' + s.photoCount + '</span>');
  return b.join('');
}
function stopCls(s, i) { const st = stStatus(s); return 'stop ' + (st || '') + (!activeOn(s.schedule) ? ' off' : '') + (!hasCoord(s) ? ' bad' : '') + (nav && nav.idx === i ? ' cur' : ''); }
async function refreshPhotoCounts(t) {
  try { const all = await idbAll('photos'); t.stops.forEach(s => { s.photoCount = all.filter(p => p.tourId === t.id && p.stopId === s.id).length || undefined; }); } catch (e) {}
}
function renderPlanner() {
  if (!T) return renderHome();
  $('tourTitle').textContent = T.name;
  const ul = $('stops'); ul.innerHTML = '';
  $('empty').classList.toggle('hidden', T.stops.length > 0);
  T.stops.forEach((s, i) => {
    const li = document.createElement('li'); li.className = stopCls(s, -1);
    const found = hasCoord(s) ? '' : s.failed ? '<div class="sfound warn">Location not found – tap to set on map</div>' : '<div class="sfound">Location will be looked up</div>';
    li.innerHTML = '<div class="num">' + (i + 1) + '</div><div class="sbody"><div class="saddr">' + esc(s.address) + '</div>' + found + badges(s) +
      (s.note ? '<div class="snote" dir="auto">' + bidi(esc(s.note)) + '</div>' : '') + '</div>' +
      (isAdmin() ? '<div class="sbtns"><button data-a="up">&#9650;</button><button data-a="down">&#9660;</button></div>' : '');
    li.onclick = e => { const a = e.target.dataset.a; if (a) { e.stopPropagation(); return moveStop(i, a === 'up' ? -1 : 1); } openStop(s); };
    ul.appendChild(li);
  });
  const p = prog(), open = T.stops.filter(isOpen).length, off = T.stops.filter(s => !activeOn(s.schedule)).length;
  $('summary').textContent = T.stops.length ? T.stops.length + ' stops · ' + open + ' to go today' + (off ? ' · ' + off + ' not today' : '') + (T.estimate ? ' · approx. ' + fmtTime(T.estimate) + ' driving' : '') : '';
  const act = T.stops.find(s => s.id === p.active);
  const oldDay = p.day !== today() && Object.keys(p.status).length > 0;
  const showRes = (act && open > 0) || oldDay;
  $('resume').classList.toggle('hidden', !showRes);
  $('btnNewDay').classList.toggle('hidden', !oldDay);
  if (showRes) $('resumeInfo').innerHTML = (oldDay ? '<b>Saved progress from ' + fmtDay(p.day) + '</b><br>' : '') + (act ? 'Next: stop ' + (T.stops.indexOf(act) + 1) + ' – ' + esc(act.address) : Object.keys(p.status).length + ' stops done');
  $('btnStart').textContent = act ? 'Start from first open stop' : 'Start tour';
  if (planMap && !$('planWrap').classList.contains('hidden')) drawPlanMap();
  if (!renderPlanner.counting) { renderPlanner.counting = true; const t = T; refreshPhotoCounts(t).then(() => { renderPlanner.counting = false; if (T === t && curScreen() === 'planner' && t.stops.some(s => s.photoCount)) { renderPlanner.counting = true; renderPlanner(); renderPlanner.counting = false; } }); }
}
function moveStop(i, d) {
  const k = i + d; if (k < 0 || k >= T.stops.length) return;
  [T.stops[i], T.stops[k]] = [T.stops[k], T.stops[i]]; T.estimate = null; save(); renderPlanner();
}
$('btnNewDay').onclick = () => { if (!confirm('Start a new day? All stops become "not done" again (history is kept).')) return; resetProg(T); save(); renderPlanner(); };

// ---------- stop page ----------
let SP = null;
function openStop(s) {
  SP = s; showScreen('stopPage'); renderStop();
}
function schedForm(sc) {
  sc = sc || {};
  const kind = !sc.from && !sc.to ? 'always' : sc.from === sc.to ? 'date' : (sc.from || sc.to || '').length === 5 ? 'season' : 'range';
  const md2date = v => v && v.length === 5 ? new Date().getFullYear() + '-' + v : v || '';
  const days = sc.days && sc.days.length ? sc.days : [0, 1, 2, 3, 4, 5, 6];
  return '<label>When is this stop active?</label><select id="scKind"><option value="always">Every day</option><option value="date">Only on one date</option><option value="range">From date to date</option><option value="season">Every year from … to …</option></select>' +
    '<div id="scDate" class="row"><div><label>Date</label><input id="scD" type="date" value="' + esc(md2date(sc.from)) + '"></div></div>' +
    '<div id="scRange" class="row"><div><label>From</label><input id="scF" type="date" value="' + esc(md2date(sc.from)) + '"></div><div><label>To</label><input id="scT" type="date" value="' + esc(md2date(sc.to)) + '"></div></div>' +
    '<label>Weekdays</label><div class="row" id="scDays">' + 'Sun Mon Tue Wed Thu Fri Sat'.split(' ').map((d, k) => '<label class="chk" style="flex:0 0 auto;margin:0"><input type="checkbox" value="' + k + '"' + (days.includes(k) ? ' checked' : '') + '>' + d + '</label>').join('') + '</div>' +
    '<div class="row"><div><label>Not before (time)</label><input id="scS" type="time" value="' + minToInput(sc.startMin) + '"></div><div><label>Ready by (time)</label><input id="scE" type="time" value="' + minToInput(sc.endMin) + '"></div></div>';
}
function wireSched(sc) {
  const kind = !sc || (!sc.from && !sc.to) ? 'always' : sc.from === sc.to ? 'date' : (sc.from || sc.to || '').length === 5 ? 'season' : 'range';
  const upd = () => { const k = $('scKind').value; $('scDate').classList.toggle('hidden', k !== 'date'); $('scRange').classList.toggle('hidden', k !== 'range' && k !== 'season'); };
  $('scKind').value = kind; $('scKind').onchange = upd; upd();
}
function readSched() {
  const k = $('scKind').value, sc = {};
  if (k === 'date') { if (!$('scD').value) throw new Error('Choose the date'); sc.from = sc.to = $('scD').value; }
  if (k === 'range' || k === 'season') {
    const f = $('scF').value, t = $('scT').value; if (!f && !t) throw new Error('Choose the dates');
    if (k === 'season') { if (f) sc.from = f.slice(5); if (t) sc.to = t.slice(5); } else { if (f) sc.from = f; if (t) sc.to = t; }
  }
  const days = Array.from($('scDays').querySelectorAll('input:checked')).map(x => +x.value);
  if (!days.length) throw new Error('Choose at least one weekday');
  if (days.length < 7) sc.days = days;
  const a = toMin($('scS').value), b = toMin($('scE').value);
  if (a != null) sc.startMin = a; if (b != null) sc.endMin = b;
  return Object.keys(sc).length ? sc : undefined;
}
async function renderStop() {
  const s = SP, i = T.stops.indexOf(s), adm = isAdmin(), st = stStatus(s);
  $('stopTitle').textContent = 'Stop ' + (i + 1) + ' of ' + T.stops.length;
  const ro = adm ? '' : ' readonly';
  $('stopBody').innerHTML =
    '<div class="section"><div class="btnrow" style="margin-top:0"><button id="spGo" class="primary">Navigate here now</button><button id="spPhoto">&#128247; Add photo</button></div>' +
    '<div class="btnrow">' + (st ? '<button id="spOpen">Mark as not done</button>' : '<button id="spDone">Mark as done</button>') + '</div>' +
    '<div class="hint" style="margin-top:8px">' + badges(s) + '</div></div>' +
    '<div class="section"><h3>Address</h3><input id="spAddr" value="' + esc(s.address) + '"' + ro + '>' +
    '<div class="hint" style="margin-top:4px">' + (hasCoord(s) ? 'Location: ' + esc(s.found || (s.lat.toFixed(5) + ', ' + s.lon.toFixed(5))) : s.failed ? '<b style="color:#e65100">Location not found</b>' : 'No location yet') + '</div>' +
    (adm ? '<div class="btnrow"><button id="spPick">Set on map</button><button id="spFind">Look up address</button></div>' : '') +
    '<h3 style="margin-top:14px">Note</h3><textarea id="spNote" dir="auto"' + ro + '>' + esc(s.note || '') + '</textarea></div>' +
    (adm ? '<div class="section"><h3>Date &amp; time</h3>' + schedForm(s.schedule) + '</div>' : (s.schedule ? '<div class="section"><h3>Date &amp; time</h3>' + esc(schedText(s.schedule) || 'Every day') + '<br>' + esc(timeText(s.schedule)) + '</div>' : '')) +
    (adm ? '<div class="section"><div class="btnrow" style="margin-top:0"><button id="spSave" class="primary">Save changes</button></div><div class="btnrow"><button id="spPos">Move to position…</button><button id="spDel" class="danger">Delete stop</button></div></div>' : '') +
    '<div class="section"><h3>Photos</h3><div id="spPhotos" class="thumbs"></div><div id="spNoPh" class="hint">No photos yet.</div></div>' +
    '<div class="section"><h3>History</h3><div id="spHist" class="hint">Loading…</div></div>';
  if (adm) wireSched(s.schedule);
  $('spGo').onclick = () => { if (!hasCoord(s)) return toast('This stop has no location yet'); startNav(i); };
  $('spPhoto').onclick = () => pickPhotos(s, renderStop);
  if ($('spDone')) $('spDone').onclick = () => { setStatus(s, 'done'); logVisit(s, 'done'); renderStop(); };
  if ($('spOpen')) $('spOpen').onclick = () => { setStatus(s, null); renderStop(); };
  if (adm) {
    $('spPick').onclick = () => pickOnMap(s, renderStop);
    $('spFind').onclick = async () => { const a = $('spAddr').value.trim(); busy('Looking up…'); const g = await geocode(a); busy(false); if (!g) return toast('Not found. Use "Set on map".'); s.address = a; s.lat = g.lat; s.lon = g.lon; s.found = g.label; s.failed = false; T.estimate = null; save(); renderStop(); };
    $('spSave').onclick = () => {
      let sc; try { sc = readSched(); } catch (e) { return toast(e.message); }
      const a = $('spAddr').value.trim(); if (!a) return toast('Enter an address');
      if (a !== s.address) { delete s.lat; delete s.lon; s.failed = false; s.found = ''; }
      s.address = a; s.note = $('spNote').value.trim();
      if (sc) s.schedule = sc; else delete s.schedule;
      T.estimate = null; save(); toast('Saved');
      if (!hasCoord(s)) geocodeMissing().then(() => { if (SP === s) renderStop(); }); else renderStop();
    };
    $('spDel').onclick = () => { if (!confirm('Delete this stop?')) return; T.stops.splice(T.stops.indexOf(s), 1); save(); showScreen('planner'); renderPlanner(); };
    $('spPos').onclick = () => {
      const n = prompt('Move to position (1 – ' + T.stops.length + '):', String(T.stops.indexOf(s) + 1)); const k = parseInt(n, 10);
      if (!k || k < 1 || k > T.stops.length) return;
      T.stops.splice(T.stops.indexOf(s), 1); T.stops.splice(k - 1, 0, s); T.estimate = null; save(); renderStop();
    };
  }
  const t = T;
  try {
    const ph = await photosFor(t.id, s.id);
    if (SP !== s) return;
    $('spNoPh').classList.toggle('hidden', ph.length > 0);
    $('spPhotos').innerHTML = ph.map((p, k) => '<div class="thumb" data-k="' + k + '"><img src="' + thumbSrc(p) + '"' + (p.thumb ? '' : ' data-pid="' + p.id + '"') + ' alt=""><span>' + fmtDT(p.ts) + '</span></div>').join('');
    $('spPhotos').querySelectorAll('.thumb').forEach(el => el.onclick = () => openPhoto(ph[+el.dataset.k], renderStop)); fillThumbs();
    const vs = (await idbAll('visits')).filter(v => v.tourId === t.id && v.stopId === s.id).sort((a, b) => b.ts - a.ts).slice(0, 30);
    if (SP !== s) return;
    $('spHist').innerHTML = vs.length ? vs.map(v => fmtDT(v.ts) + ' · ' + (v.status === 'done' ? 'Done' : 'Skipped') + (v.user ? ' · ' + esc(v.user) : '')).join('<br>') : 'No visits yet.';
  } catch (e) { $('spHist').textContent = 'Could not read history.'; }
}
$('btnBackPlanner').onclick = () => { showScreen('planner'); renderPlanner(); };

// ---------- add / paste / settings ----------
function addStopDlg() {
  dialog('Add stop', '<label>Address</label><input id="fAddr" placeholder="Street 1, 12345 City"><label>Note</label><textarea id="fNote" dir="auto" placeholder="e.g. gate code 1234"></textarea>' +
    '<div class="hint">You can set date/time, photos and the exact location on the stop page afterwards.</div>',
    [{ t: 'Cancel' }, { t: 'Add', c: 'primary', f: () => {
      const a = $('fAddr').value.trim(); if (!a) { toast('Enter an address'); return false; }
      T.stops.push({ id: newId(), address: a, note: $('fNote').value.trim() }); T.estimate = null; save(); renderPlanner(); geocodeMissing();
    } }]);
  setTimeout(() => $('fAddr').focus(), 50);
}
function settingsDlg() {
  const st = D.settings;
  dialog('Settings',
    '<label>Travel mode</label><select id="fMode"><option value="car">Car</option><option value="bike">Bicycle</option><option value="foot">Walking</option></select>' +
    '<label>"Arrived" when closer than (metres)</label><input id="fRad" type="number" min="10" max="300" value="' + st.radius + '">' +
    '<div class="hint" style="margin-top:12px">Maps &copy; OpenStreetMap contributors, OpenFreeMap. Satellite &copy; Esri, Maxar. Routes by OSRM. Addresses by Photon/Nominatim. Version 2.0</div>',
    [{ t: 'Close' }, { t: 'Save', c: 'primary', f: () => { st.mode = $('fMode').value; st.radius = Math.max(10, Math.min(300, +$('fRad').value || 40)); if (T) T.estimate = null; save(); } }]);
  $('fMode').value = st.mode;
}
function helpDlg() {
  dialog('Help', '<p><b>iPhone:</b> open this page in <b>Safari</b>, tap the Share button, then <b>Add to Home Screen</b>. Start it from the home-screen icon.</p>' +
    '<p><b>Data:</b> tours, workers, photos and history are shared with all phones through your private GitHub storage. Without internet the app keeps working and syncs later.</p>' +
    '<p><b>Navigation:</b> swipe the bottom panel up to see all stops. Tap a stop to drive there now.</p>', [{ t: 'OK', c: 'primary' }]);
}

// ---------- maps ----------
function newMap(el, opts) {
  const m = new maplibregl.Map(Object.assign({ container: el, style: STYLE, center: [10.45, 51.16], zoom: 5, attributionControl: { compact: true } }, opts));
  m.on('style.load', () => applySat(m));
  return m;
}
function applySat(m) {
  if (!m || !m.isStyleLoaded()) return;
  const on = !!D.settings.sat;
  if (!m.getSource('sat')) {
    m.addSource('sat', { type: 'raster', tiles: [SAT_TILES], tileSize: 256, maxzoom: 19, attribution: '&copy; Esri, Maxar, Earthstar Geographics' });
    const first = m.getStyle().layers.find(l => l.type === 'symbol');
    m.addLayer({ id: 'sat', type: 'raster', source: 'sat', layout: { visibility: 'none' } }, first && first.id);
  }
  m.setLayoutProperty('sat', 'visibility', on ? 'visible' : 'none');
  m.getStyle().layers.forEach(l => { if (l.type === 'fill-extrusion') m.setLayoutProperty(l.id, 'visibility', on ? 'none' : 'visible'); });
}
function syncSatBtns() { ['btnSat', 'btnPlanSat', 'btnPickSat'].forEach(id => { $(id).textContent = D.settings.sat ? 'Map' : 'Satellite'; }); }
function toggleSat() { D.settings.sat = !D.settings.sat; save(); [planMap, navMap, pickMap].forEach(applySat); syncSatBtns(); }
['btnSat', 'btnPlanSat', 'btnPickSat'].forEach(id => $(id).onclick = toggleSat);
function pinEl(n, cls) { const e = document.createElement('div'); e.className = 'pin ' + (cls || ''); e.textContent = n; return e; }
function pinCls(s) { const st = stStatus(s); return st || (!activeOn(s.schedule) ? 'off' : ''); }
function drawPlanMap() {
  planMarkers.forEach(m => m.remove()); planMarkers = [];
  const coords = [];
  T.stops.forEach((s, i) => {
    if (!hasCoord(s)) return;
    if (activeOn(s.schedule)) coords.push(ll(s));
    const el = pinEl(i + 1, pinCls(s)); el.onclick = e => { e.stopPropagation(); openStop(s); };
    planMarkers.push(new maplibregl.Marker({ element: el }).setLngLat(ll(s)).addTo(planMap));
  });
  const key = coords.map(c => c.join(',')).join(';');
  const set = line => {
    const road = !!line, data = { type: 'Feature', geometry: { type: 'LineString', coordinates: line || coords } };
    const src = planMap.getSource('order');
    if (src) src.setData(data);
    else { planMap.addSource('order', { type: 'geojson', data }); planMap.addLayer({ id: 'order', type: 'line', source: 'order', layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': '#1565c0', 'line-width': 4 } }); }
    planMap.setPaintProperty('order', 'line-dasharray', road ? [1, 0] : [2, 1.5]);
    planMap.setPaintProperty('order', 'line-opacity', road ? 0.75 : 1);
  };
  const draw = () => {
    set(planRoadCache[key]);
    if (planRoadCache[key] || coords.length < 2) return;
    osrm('route', coords, 'overview=full&geometries=geojson&continue_straight=false').then(j => {
      planRoadCache[key] = j.routes[0].geometry.coordinates;
      if (planMap.getSource('order') && key === planRoadKey) set(planRoadCache[key]);
    }).catch(() => {});
  };
  planRoadKey = key;
  if (planMap.isStyleLoaded()) draw(); else planMap.once('load', draw);
  if (coords.length) { const b = coords.reduce((b, c) => b.extend(c), new maplibregl.LngLatBounds(coords[0], coords[0])); planMap.fitBounds(b, { padding: 40, maxZoom: 15, duration: 0 }); }
}
function toggleMap() {
  const w = $('planWrap'); w.classList.toggle('hidden');
  if (!w.classList.contains('hidden')) { if (!planMap) planMap = newMap($('planMap')); planMap.resize(); drawPlanMap(); }
}
let pickMap = null, pickMarker = null, pickStop = null, pickLL = null, pickAfter = null;
function pickOnMap(s, after) {
  pickStop = s; pickLL = null; pickAfter = after;
  $('picker').classList.remove('hidden');
  $('pickInfo').textContent = 'Tap the map where this stop is: ' + s.address;
  if (!pickMap) {
    pickMap = newMap($('pickMap'));
    pickMap.on('click', e => { pickLL = [e.lngLat.lng, e.lngLat.lat]; if (!pickMarker) pickMarker = new maplibregl.Marker({ color: '#d32f2f' }); pickMarker.setLngLat(pickLL).addTo(pickMap); $('pickInfo').textContent = 'Location set. Tap Save.'; });
  }
  pickMap.resize();
  if (pickMarker) pickMarker.remove();
  const o = T.stops.find(hasCoord);
  const c = hasCoord(s) ? ll(s) : pos ? [pos.lon, pos.lat] : o ? ll(o) : null;
  if (c) pickMap.jumpTo({ center: c, zoom: 17 });
  if (hasCoord(s)) { pickMarker = pickMarker || new maplibregl.Marker({ color: '#d32f2f' }); pickMarker.setLngLat(c).addTo(pickMap); }
}
$('pickCancel').onclick = () => $('picker').classList.add('hidden');
$('pickOk').onclick = () => {
  if (!pickLL) return toast('Tap the map first');
  const s = pickStop; s.lon = pickLL[0]; s.lat = pickLL[1]; s.found = 'Set on map'; s.failed = false; T.estimate = null;
  save(); $('picker').classList.add('hidden'); if (pickAfter) pickAfter(); else renderPlanner();
};

// ---------- history ----------
let H = [];
let HV = [], HP = [];
async function renderHistory() {
  showScreen('history');
  if (TOKEN && !SY.running) syncNow();
  const sel = $('hTour'), cur = sel.value;
  sel.innerHTML = '<option value="">' + esc(t('All tours')) + '</option>' + D.tours.map(x => '<option value="' + esc(x.id) + '">' + esc(x.name) + '</option>').join('');
  sel.value = D.tours.some(x => x.id === cur) ? cur : '';
  $('hRows').innerHTML = '<tr><td colspan="4">Loading…</td></tr>';
  try { [HV, HP] = await Promise.all([idbAll('visits'), idbAll('photos')]); } catch (e) { HV = []; HP = []; toast('Could not read history'); }
  drawHistory();
}
const d2s = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const addDays = (day, n) => { const d = new Date(day + 'T12:00:00'); d.setDate(d.getDate() + n); return d2s(d); };
const hCls = r => r.st === 'skipped' ? 'r' : (r.st === 'done' || r.ph.length) ? (r.ph.length ? 'g' : 'y') : 'n';
const H_LBL = { g: 'Done · photo', y: 'Done · no photo', r: 'Skipped', n: 'Not visited' };
function drawHistory() {
  const q = $('hSearch').value.trim().toLowerCase(), f = $('hFrom').value, to = $('hTo').value, only = $('hPhotos').checked, tf = $('hTour').value;
  const key = (day, tid, sid) => day + '|' + tid + '|' + sid;
  const V = new Map(), P = new Map(), days = new Set([today()]);
  HV.forEach(v => { const k = key(v.day, v.tourId, v.stopId), o = V.get(k); if (!o || o.ts < v.ts) V.set(k, v); days.add(v.day); });
  HP.forEach(p => { const k = key(p.day, p.tourId, p.stopId); if (!P.has(k)) P.set(k, []); P.get(k).push(p); days.add(p.day); });
  let dl;
  if (f || to) { dl = []; const lo = f || to, hi = to || f; for (let d = hi, n = 0; d >= lo && n < 92; d = addDays(d, -1), n++) dl.push(d); }
  else dl = Array.from(days).sort().reverse().slice(0, 31);
  const tours = D.tours.filter(x => !tf || x.id === tf);
  let html = '', cnt = 0; const cells = [];
  for (const day of dl) {
    const dt = new Date(day + 'T12:00:00'), groups = [], known = new Set();
    for (const tr of tours) {
      const p = D.progress[tr.id], rows = [];
      tr.stops.forEach(s => {
        const k = key(day, tr.id, s.id), v = V.get(k), ph = P.get(k) || []; known.add(k);
        let st = v ? v.status : '';
        if (p && p.day === day && p.status[s.id]) st = p.status[s.id];
        if (!v && !ph.length && !st && !activeOn(s.schedule, dt)) return;
        rows.push({ address: s.address, st, v, ph });
      });
      groups.push({ name: tr.name, rows });
    }
    const extra = new Map();
    HV.concat(HP).forEach(x => {
      if (x.day !== day) return;
      const k = key(day, x.tourId, x.stopId);
      if (known.has(k) || (tf && x.tourId !== tf)) return;
      known.add(k);
      if (!extra.has(x.tourId)) extra.set(x.tourId, { name: x.tourName, rows: [] });
      const v = V.get(k); extra.get(x.tourId).rows.push({ address: x.address, st: v ? v.status : '', v, ph: P.get(k) || [] });
    });
    groups.push(...extra.values());
    for (const g of groups) {
      const rows = g.rows.filter(r => (!only || r.ph.length) && (!q || (r.address + ' ' + g.name + ' ' + (r.v ? r.v.user : '') + ' ' + r.ph.map(x => x.user).join(' ') + ' ' + fmtDay(day)).toLowerCase().includes(q)));
      if (!rows.length) continue;
      const n = c => rows.filter(r => hCls(r) === c).length;
      html += '<tr class="hday"><td colspan="4"><b>' + fmtDay(day) + '</b> · <span dir="auto">' + esc(g.name) + '</span><span class="hcount">' + ['g', 'y', 'r', 'n'].map(c => '<i class="dot st-' + c + '"></i>' + n(c)).join('') + '</span></td></tr>';
      for (const r of rows) {
        if (++cnt > 2500) break;
        const c = hCls(r), users = new Set([r.v && r.v.user].concat(r.ph.map(x => x.user)).filter(Boolean));
        const ts = Math.max(r.v ? r.v.ts : 0, ...r.ph.map(x => x.ts)), ci = cells.push(r.ph) - 1;
        html += '<tr class="st-' + c + '"><td class="d">' + (ts ? fmtDT(ts).slice(11) : '') + '</td><td><b>' + esc(r.address) + '</b><br><span class="hint">' + esc(t(H_LBL[c])) + '</span></td><td>' + esc(Array.from(users).join(', ')) + '</td><td><div class="mini">' +
          r.ph.map((p, j) => '<img data-k="' + ci + '" data-j="' + j + '" src="' + thumbSrc(p) + '"' + (p.thumb ? '' : ' data-pid="' + p.id + '"') + ' alt="">').join('') + '</div></td></tr>';
      }
    }
  }
  $('hEmpty').classList.toggle('hidden', !!html);
  $('hRows').innerHTML = html;
  $('hRows').querySelectorAll('img').forEach(im => im.onclick = () => openPhoto(cells[+im.dataset.k][+im.dataset.j], renderHistory));
  fillThumbs();
}
['hSearch', 'hFrom', 'hTo', 'hPhotos', 'hTour'].forEach(id => $(id).oninput = drawHistory);
$('hTour').onchange = drawHistory;
$('hPhotos').onchange = drawHistory;

// ---------- location ----------
let pos = null, posListeners = [];
window.onNativeLocation = (lat, lon, acc, heading, speed) => { pos = { lat, lon, acc, heading, speed, t: Date.now() }; posListeners.forEach(f => f(pos)); };
window.onNativeLocationError = msg => toast(msg, 5000);
let watchId = null;
function startLocation() {
  if (IS_ANDROID) return Android.startLocation();
  if (SIM || watchId != null || !navigator.geolocation) return;
  watchId = navigator.geolocation.watchPosition(p => onNativeLocation(p.coords.latitude, p.coords.longitude, p.coords.accuracy, p.coords.heading, p.coords.speed),
    e => onNativeLocationError(e.code === 1 ? 'Location permission denied. Allow location for this app in Settings.' : e.message), { enableHighAccuracy: true, maximumAge: 1000 });
}
function stopLocation() {
  if (IS_ANDROID) return Android.stopLocation();
  if (watchId != null) { navigator.geolocation.clearWatch(watchId); watchId = null; }
}
function getPosition(timeout) {
  startLocation();
  if (pos && Date.now() - pos.t < 60000) return Promise.resolve(pos);
  return new Promise(res => {
    const f = p => done(p), done = p => { posListeners = posListeners.filter(x => x !== f); clearTimeout(t); res(p); };
    const t = setTimeout(() => done(pos), timeout || 12000);
    posListeners.push(f);
  });
}

// ---------- navigation ----------
let navMap = null, me = null, stopMarkers = [], nav = null, follow = true, wakeLock = null;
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
  const m = step.maneuver, mod = m.modifier || 'straight', road = step.name || step.ref || '', onto = road ? ' onto ' + road : '';
  const dir = { 'uturn': 'Make a U-turn', 'sharp right': 'Turn sharp right', 'right': 'Turn right', 'slight right': 'Bear right', 'straight': 'Go straight', 'slight left': 'Bear left', 'left': 'Turn left', 'sharp left': 'Turn sharp left' }[mod] || 'Continue';
  switch (m.type) {
    case 'depart': return 'Head ' + compass(m.bearing_after) + (road ? ' on ' + road : '');
    case 'arrive': return 'Arrive at the stop' + (mod === 'left' ? ' (on the left)' : mod === 'right' ? ' (on the right)' : '');
    case 'roundabout': case 'rotary': case 'roundabout turn': return m.exit ? 'At the roundabout, take the ' + ORD(m.exit) + ' exit' + onto : 'Enter the roundabout';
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
  for (let k = 0; k < T.stops.length; k++) { const i = (from + k) % T.stops.length, s = T.stops[i]; if (isOpen(s) && hasCoord(s) && (!nav || i !== nav.idx)) return i; }
  return -1;
}
async function startTour(resume) {
  if (!T.stops.length) return toast('Add stops first');
  if (T.stops.some(s => !hasCoord(s) && !s.failed)) await geocodeMissing();
  const p = prog();
  if (p.day !== today() && Object.keys(p.status).length && !resume) { if (confirm('Start a new day? Yesterday\'s "done" marks are cleared (history is kept).')) { resetProg(T); save(); } }
  const act = T.stops.findIndex(s => s.id === prog().active);
  const i = resume && act >= 0 && isOpen(T.stops[act]) ? act : nextOpen(0);
  if (i < 0) return toast(T.stops.some(isOpen) ? 'Open stops have no location. Open them and use "Set on map".' : 'No open stops for today.', 4000);
  startNav(i);
}
function startNav(i) {
  const s = T.stops[i];
  if (!hasCoord(s)) return toast('This stop has no location yet');
  prog().active = s.id; save();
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
  nav = { idx: i, route: null, off: 0, lastReroute: 0, seg: 0, arrived: false, heading: nav ? nav.heading : 0, last: nav ? nav.last : null, routing: false };
  drawStopMarkers();
  fillNavCard();
  renderNavList();
  setSheet(false, true);
  $('arrive').classList.add('hidden');
  $('bArrow').innerHTML = ''; $('bDist').textContent = ''; $('bInstr').textContent = 'Getting your location…'; $('bThen').classList.add('hidden');
  setFollow(true);
  if (!pos) navMap.jumpTo({ center: ll(s), zoom: 15 });
  startLocation();
  if (pos) onPos(pos);
  if (SIM) simStart();
  if (navigator.wakeLock && !wakeLock) navigator.wakeLock.request('screen').then(w => { wakeLock = w; w.onrelease = () => { wakeLock = null; }; }).catch(() => {});
}
function drawStopMarkers() {
  stopMarkers.forEach(m => m.remove()); stopMarkers = [];
  T.stops.forEach((s, k) => { if (hasCoord(s)) stopMarkers.push(new maplibregl.Marker({ element: pinEl(k + 1, k === nav.idx ? 'cur' : pinCls(s)) }).setLngLat(ll(s)).addTo(navMap)); });
}
function fillNavCard() {
  const s = T.stops[nav.idx], left = T.stops.filter(isOpen).length;
  $('ncStop').textContent = 'Stop ' + (nav.idx + 1) + ' of ' + T.stops.length + ' · ' + left + ' to go';
  $('ncAddr').textContent = s.address;
  $('ncNote').textContent = bidi(s.note);
  const w = [schedText(s.schedule), timeText(s.schedule)].filter(Boolean).join(' · '), warn = timeWarn(s.schedule) || (!activeOn(s.schedule) ? 'Not planned for today' : '');
  $('ncWhen').textContent = warn ? '⚠ ' + warn : w ? '⏰ ' + w : '';
  $('ncWhen').classList.toggle('hidden', !warn && !w);
  if (!nav.route) $('ncMeta').innerHTML = '';
}
function renderNavList() {
  const ol = $('navList'); ol.innerHTML = '';
  T.stops.forEach((s, i) => {
    const li = document.createElement('li'); li.className = stopCls(s, i);
    const d = pos && hasCoord(s) ? ' · ' + fmtDist(hav([pos.lon, pos.lat], ll(s))) + ' away' : '';
    li.innerHTML = '<div class="num">' + (i + 1) + '</div><div class="sbody"><div class="saddr">' + esc(s.address) + '</div>' + (i === nav.idx ? '<span class="badge time">Now driving here</span>' : '') + badges(s) +
      '<div class="sfound">' + (hasCoord(s) ? 'Tap to go here now' + d : 'No location') + '</div>' + (s.note ? '<div class="snote" dir="auto">' + bidi(esc(s.note)) + '</div>' : '') + '</div>';
    li.onclick = () => {
      if (sheetDrag.moved) return;
      if (i === nav.idx) return setSheet(false);
      if (!hasCoord(s)) return toast('This stop has no location');
      const st = stStatus(s);
      if ((st || !activeOn(s.schedule)) && !confirm('Stop ' + (i + 1) + ' is ' + (st === 'done' ? 'already done' : st === 'skipped' ? 'skipped' : 'not planned for today') + '. Go there anyway?')) return;
      if (st) setStatus(s, null);
      startNav(i); toast('Navigating to stop ' + (i + 1));
    };
    ol.appendChild(li);
  });
}
function emptyLine() { return { type: 'Feature', geometry: { type: 'LineString', coordinates: [] } }; }
function setFollow(f) { follow = f; $('btnRecenter').classList.toggle('hidden', f); if (f && nav && nav.last) camera(nav.last, nav.heading, 0); }
async function fetchRoute(p) {
  if (!nav || nav.routing) return;
  nav.routing = true; nav.lastReroute = Date.now();
  const target = T.stops[nav.idx], myNav = nav;
  try {
    const bp = p.heading != null && p.speed > 2 ? '&bearings=' + Math.round(p.heading) + ',60;' : '';
    const j = await osrm('route', [[p.lon, p.lat], ll(target)], 'overview=full&geometries=geojson&steps=true' + bp);
    if (nav !== myNav) return;
    const r = j.routes[0], pts = r.geometry.coordinates, cum = [0];
    for (let k = 1; k < pts.length; k++) cum.push(cum[k - 1] + hav(pts[k - 1], pts[k]));
    const glen = cum[cum.length - 1] || 1, steps = []; let acc = 0;
    r.legs[0].steps.forEach(st => { steps.push({ st, at: acc }); acc += st.distance; });
    const scale = glen / (acc || 1); steps.forEach(x => x.at *= scale);
    nav.route = { pts, cum, steps, len: glen, dur: r.duration }; nav.seg = 0; nav.off = 0;
    setRouteLine(); onPos(p, true);
  } catch (e) { if (nav === myNav) $('bInstr').textContent = 'No route found (check internet). Retrying…'; }
  finally { myNav.routing = false; }
}
function setRouteLine(fromAlong) {
  const src = navMap && navMap.getSource('route');
  if (!src || !nav) return;
  if (!nav.route) return src.setData(emptyLine());
  const coords = fromAlong != null ? [fromAlong].concat(nav.route.pts.slice(nav.seg + 1)) : nav.route.pts;
  src.setData({ type: 'Feature', geometry: { type: 'LineString', coordinates: coords } });
}
function snap(p) {
  const pts = nav.route.pts, lat0 = rad(p.lat), kx = 111320 * Math.cos(lat0), ky = 110540;
  const X = c => [(c[0] - p.lon) * kx, (c[1] - p.lat) * ky];
  let best = { d: Infinity };
  const test = (a, b) => {
    for (let k = a; k < b; k++) {
      const A = X(pts[k]), B = X(pts[k + 1]), dx = B[0] - A[0], dy = B[1] - A[1], L2 = dx * dx + dy * dy;
      let t = L2 ? -(A[0] * dx + A[1] * dy) / L2 : 0; t = Math.max(0, Math.min(1, t));
      const d = Math.hypot(A[0] + t * dx, A[1] + t * dy);
      if (d < best.d) best = { d, k, t };
    }
  };
  test(Math.max(0, nav.seg - 3), Math.min(pts.length - 1, nav.seg + 80));
  if (best.d > 40) test(0, pts.length - 1);
  if (best.k == null) return { d: Infinity, k: 0, point: pts[0], along: 0, segBearing: 0 };
  const k = best.k, a = pts[k], b = pts[k + 1];
  return { d: best.d, k, point: [a[0] + (b[0] - a[0]) * best.t, a[1] + (b[1] - a[1]) * best.t], along: nav.route.cum[k] + (nav.route.cum[k + 1] - nav.route.cum[k]) * best.t, segBearing: bearing(a, b) };
}
function camera(c, heading, dur) {
  if (!follow || !navMap) return;
  const vis = navMap.getContainer().clientHeight - (layout.top || 0) - (layout.bottom || 0);
  navMap.easeTo({ center: c, bearing: heading, pitch: 55, zoom: D.settings.mode === 'foot' ? 18 : 17, duration: dur == null ? 900 : dur, easing: t => t, padding: { top: layout.top || 0, bottom: layout.bottom || 0, left: 0, right: 0 }, offset: [0, Math.max(0, vis) * 0.22] });
}
function onPos(p, fresh) {
  if (!nav || curScreen() !== 'nav') return;
  const target = T.stops[nav.idx];
  let c = [p.lon, p.lat], heading = nav.heading;
  if (p.heading != null && p.speed != null && p.speed > 1.5) heading = p.heading;
  const straight = hav(c, ll(target));
  if (!nav.route) {
    if (!nav.routing) fetchRoute(p);
    me.setLngLat(c).setRotation(heading).addTo(navMap); nav.last = c; camera(c, heading);
    return;
  }
  const sn = snap(p), onRoute = sn.d < Math.max(30, Math.min(80, (p.acc || 10) * 1.5));
  if (onRoute) { nav.off = 0; nav.seg = sn.k; c = sn.point; if (!(p.speed > 1.5 && p.heading != null)) heading = sn.segBearing; }
  else if (!fresh) { nav.off++; if (nav.off >= 3 && Date.now() - nav.lastReroute > 6000) fetchRoute(p); }
  nav.heading = heading; nav.last = c;
  me.setLngLat(c).setRotation(heading).addTo(navMap);
  camera(c, heading);
  if (onRoute) setRouteLine(c);
  const R2 = nav.route, along = onRoute ? sn.along : R2.cum[nav.seg];
  let si = R2.steps.findIndex(x => x.at > along + 3); if (si < 0) si = R2.steps.length - 1;
  const step = R2.steps[si], toTurn = Math.max(0, step.at - along);
  $('bArrow').innerHTML = arrowSvg(step.st); $('bDist').textContent = fmtDist(toTurn); $('bInstr').textContent = onRoute ? instr(step.st) : 'Rerouting…';
  const nx = R2.steps[si + 1];
  if (nx && nx.at - step.at < 150 && step.st.maneuver.type !== 'arrive') { $('bThen').innerHTML = 'Then ' + arrowSvg(nx.st); $('bThen').classList.remove('hidden'); } else $('bThen').classList.add('hidden');
  const remain = Math.max(0, R2.len - along), secs = R2.dur * remain / R2.len;
  $('ncMeta').innerHTML = '<div class="eta"><b>' + fmtTime(secs) + '</b><span>' + fmtDist(remain) + ' · arrive ' + clock(secs) + '</span></div>';
  if (!nav.arrived && (straight < D.settings.radius || (remain < 20 && straight < 80))) arrived();
}
posListeners.push(p => onPos(p));
async function arrived() {
  nav.arrived = true; vibrate(400);
  const s = T.stops[nav.idx];
  $('arStop').textContent = 'Stop ' + (nav.idx + 1) + ' of ' + T.stops.length;
  $('arAddr').textContent = s.address; $('arNote').textContent = bidi(s.note);
  const w = timeWarn(s.schedule) || timeText(s.schedule);
  $('arWhen').textContent = w ? '⏰ ' + w : ''; $('arWhen').classList.toggle('hidden', !w);
  $('btnNext').innerHTML = nextOpen(nav.idx + 1) >= 0 ? 'Next stop &#9654;' : 'Finish tour &#10003;';
  $('arrive').classList.remove('hidden');
  arrPhotoCount();
}
async function arrPhotoCount() { if (!nav) return; try { const n = (await photosFor(T.id, T.stops[nav.idx].id)).filter(p => p.day === today()).length; $('arPhotos').textContent = n ? '(' + n + ' today)' : ''; } catch (e) {} }
function goNext(status) {
  if (!nav) return;
  const s = T.stops[nav.idx];
  setStatus(s, status || 'done'); logVisit(s, status || 'done');
  const n = nextOpen(nav.idx + 1);
  if (n < 0) { prog().active = null; save(); endNav(); dialog('Tour finished', '<p>All stops for today are done. Well done!</p>', [{ t: 'OK', c: 'primary' }]); return; }
  startNav(n);
}
function endNav() {
  nav = null; stopLocation(); simStop();
  if (me) me.remove();
  if (wakeLock) { wakeLock.release().catch(() => {}); wakeLock = null; }
  showScreen('planner'); renderPlanner();
}
$('btnNext').onclick = () => goNext('done');
$('btnStay').onclick = () => $('arrive').classList.add('hidden');
$('btnHere').onclick = () => { if (nav) arrived(); };
$('btnSkip').onclick = () => { if (confirm('Skip this stop?')) goNext('skipped'); };
$('btnEnd').onclick = () => { if (confirm('Stop navigation? Your progress is saved.')) endNav(); };
$('btnRecenter').onclick = () => setFollow(true);
$('btnNavPhoto').onclick = () => nav && pickPhotos(T.stops[nav.idx]);
$('btnArPhoto').onclick = () => nav && pickPhotos(T.stops[nav.idx], arrPhotoCount);
$('ncNote').onclick = () => $('ncNote').classList.toggle('clamp');

// ---------- bottom sheet ----------
const layout = { top: 0, bottom: 0 };
let sheetOpen = false, sheetY = 0;
const sheetDrag = { on: false, moved: false };
function sheetMetrics() {
  const nh = $('nav').clientHeight, b = $('banner').getBoundingClientRect();
  const full = Math.round(nh * 0.86), peek = $('sheetPeek').offsetHeight;
  return { nh, full, peek, closedY: Math.max(0, full - peek), bannerBottom: Math.round(b.bottom - $('nav').getBoundingClientRect().top) };
}
function placeSheet(y, anim) {
  const m = sheetMetrics(), sh = $('sheet');
  sheetY = Math.max(0, Math.min(m.closedY, y));
  sh.style.height = m.full + 'px';
  sh.style.transition = anim ? 'transform .3s cubic-bezier(.2,.8,.2,1)' : 'none';
  sh.style.transform = 'translateY(' + sheetY + 'px)';
  const visible = m.full - sheetY;
  $('btnRecenter').style.bottom = (visible + 12) + 'px';
  $('btnRecenter').style.opacity = visible > m.nh * 0.55 ? 0 : 1;
}
function setSheet(open, instant) {
  sheetOpen = open;
  const m = sheetMetrics();
  placeSheet(open ? 0 : m.closedY, !instant);
  if (open) $('sheetBody').scrollTop = Math.max(0, ($('navList').children[nav ? nav.idx : 0] || { offsetTop: 0 }).offsetTop - 60);
}
function relayout() {
  if (curScreen() !== 'nav') return;
  const m = sheetMetrics();
  layout.top = m.bannerBottom + 6; layout.bottom = m.peek;
  $('bThen').style.top = (m.bannerBottom - 4) + 'px';
  document.querySelector('.mapbtns').style.top = (m.bannerBottom + ($('bThen').classList.contains('hidden') ? 10 : 44)) + 'px';
  placeSheet(sheetOpen ? 0 : m.closedY, false);
  if (navMap) navMap.resize();
  if (follow && nav && nav.last) camera(nav.last, nav.heading, 0);
}
(function () {
  const peek = $('sheetPeek'), body = $('sheetBody');
  let y0 = 0, s0 = 0, lastY = 0, lastT = 0, v = 0;
  const begin = y => { sheetDrag.on = true; sheetDrag.moved = false; y0 = lastY = y; s0 = sheetY; lastT = Date.now(); v = 0; };
  const move = y => {
    if (!sheetDrag.on) return;
    if (Math.abs(y - y0) > 6) sheetDrag.moved = true;
    if (!sheetDrag.moved) return;
    const now = Date.now(); v = (y - lastY) / Math.max(1, now - lastT); lastY = y; lastT = now;
    placeSheet(s0 + (y - y0), false);
  };
  const end = () => {
    if (!sheetDrag.on) return; sheetDrag.on = false;
    const m = sheetMetrics();
    if (!sheetDrag.moved) return;
    const open = v < -0.35 ? true : v > 0.35 ? false : sheetY < m.closedY / 2;
    setSheet(open);
    setTimeout(() => { sheetDrag.moved = false; }, 50);
  };
  peek.addEventListener('pointerdown', e => { begin(e.clientY); try { peek.setPointerCapture(e.pointerId); } catch (x) {} });
  peek.addEventListener('pointermove', e => move(e.clientY));
  peek.addEventListener('pointerup', end); peek.addEventListener('pointercancel', end);
  peek.addEventListener('click', e => {
    if (sheetDrag.moved) { e.stopPropagation(); e.preventDefault(); return; }
    if (!e.target.closest('button') && e.target.id !== 'ncNote') setSheet(!sheetOpen);
  }, true);
  let bodyDrag = false;
  body.addEventListener('touchstart', e => { bodyDrag = false; y0 = e.touches[0].clientY; }, { passive: true });
  body.addEventListener('touchmove', e => {
    const y = e.touches[0].clientY;
    if (!bodyDrag && body.scrollTop <= 0 && y - y0 > 8) { bodyDrag = true; begin(y0); }
    if (bodyDrag) { e.preventDefault(); move(y); }
  }, { passive: false });
  body.addEventListener('touchend', () => { if (bodyDrag) end(); bodyDrag = false; });
  if (window.ResizeObserver) new ResizeObserver(relayout).observe(peek);
  window.addEventListener('resize', relayout);
})();
const _showScreen = showScreen;
showScreen = function (id) { _showScreen(id); if (id === 'nav') requestAnimationFrame(relayout); };

// simulation (testing only: index.html?sim=1)
let simT = null;
function simStart() {
  simStop();
  if (!pos) { const s = T.stops[nav.idx]; onNativeLocation(s.lat + 0.01, s.lon + 0.01, 5, null, 0); }
  simT = setInterval(() => {
    if (!nav || !nav.route || nav.arrived) return;
    const along = Math.min(nav.route.len, (nav.simAlong || 0) + 15); nav.simAlong = along;
    const cum = nav.route.cum, pts = nav.route.pts;
    let k = cum.findIndex(v => v >= along); if (k <= 0) k = 1;
    const t = (along - cum[k - 1]) / ((cum[k] - cum[k - 1]) || 1);
    const c = [pts[k - 1][0] + (pts[k][0] - pts[k - 1][0]) * t, pts[k - 1][1] + (pts[k][1] - pts[k - 1][1]) * t];
    onNativeLocation(c[1], c[0], 5, bearing(pts[k - 1], pts[k]), 15);
  }, 1000);
}
function simStop() { clearInterval(simT); simT = null; }

// ---------- import ----------
let pendingFile = null;
const absUrl = p => new URL(p, location.href).href;
function stopsFromSmart(t) {
  return t.stops.slice().sort((a, b) => (a.position || 0) - (b.position || 0)).map(s => {
    let addr = s.address, note = s.note;
    if (!addr) addr = [[s.street, s.houseNo].filter(Boolean).join(' '), [s.postal || t.defaultPostal, s.city || t.defaultCity].filter(Boolean).join(' ')].filter(Boolean).join(', ');
    if (note == null) {
      const lines = [];
      if (s.workArea || s.description) lines.push(s.workArea || s.description);
      if (s.measure) lines.push(s.measure + ' ' + (s.unit === 'm2' ? 'm²' : s.unit || ''));
      if (s.notes) lines.push('⚠ ' + s.notes);
      note = lines.join('\n');
    }
    const st = { id: newId(), address: addr, note };
    if (typeof s.lat === 'number' && typeof s.lon === 'number') { st.lat = s.lat; st.lon = s.lon; st.found = 'From tour file'; }
    if (s.schedule && Object.keys(s.schedule).length) st.schedule = s.schedule;
    return st;
  });
}
function addStopsTo(target, stops, name, info) {
  let t = target;
  if (!t) {
    const ex = D.tours.find(x => x.name === name);
    if (ex && confirm('A tour named "' + name + '" already exists.\n\nOK = replace it\nCancel = keep both')) { ex.stops = stops; ex.info = info || ex.info; resetProg(ex); ex.estimate = null; t = ex; save(); }
    else t = newTour(name || 'Imported tour', stops, info);
  } else { t.stops = t.stops.concat(stops); t.estimate = null; save(); }
  const off = stops.filter(s => !activeOn(s.schedule)).length;
  toast('Added ' + stops.length + ' stops to "' + t.name + '"' + (off ? ' (' + off + ' not active today)' : ''), 4000);
  openTour(t);
}
function importJson(d, target) {
  const tours = (d.tours || []).filter(t => t.stops && t.stops.length);
  if (!tours.length) return toast('No stops in this file');
  if (target) return addStopsTo(target, [].concat(...tours.map(stopsFromSmart)));
  if (tours.length === 1) return addStopsTo(null, stopsFromSmart(tours[0]), tours[0].name, tours[0].instructions);
  tours.forEach(t => newTour(t.name || 'Tour ' + (t.routeNumber || ''), stopsFromSmart(t), t.instructions));
  toast(tours.length + ' tours imported'); renderHome();
}
const SUFFIX = 'straße|strasse|str\\.|weg|allee|platz|ring|gasse|damm|chaussee|ufer|koppel|stieg|graben|markt|hof|berg|tor|park|brücke|kamp|wall|deich|redder|twiete|winkel|feld|garten|blick|pfad|steig|zeile|reihe|bogen|kai|hafen|siedlung|landstraße';
const WORD = "[A-Za-zÄÖÜäöüß][A-Za-zÄÖÜäöüß.'\\-]*";
const NUM = '\\d{1,4}(?:\\s?[a-zA-Z](?![A-Za-zÄÖÜäöüß]))?(?:\\s?[-–/+]\\s?\\d{1,4}(?:[a-zA-Z](?![A-Za-zÄÖÜäöüß]))?)?(?![\\dA-Za-zÄÖÜäöüß])';
const RX_SUFFIX = new RegExp('((?:' + WORD + '[\\s-]){0,3}' + "[A-Za-zÄÖÜäöüß.'\\-]*(?:" + SUFFIX + '))\\s*,?\\s*(' + NUM + ')?(?![\\d.,]*\\s?(?:m|qm|m²|lfdm|cm)\\b)', 'iu');
const RX_PREFIX = new RegExp('((?:Am|An der|An den|Auf dem|Auf der|Im|In der|In den|Zum|Zur|Hinter der|Hinter dem|Vor dem|Bei der|Alte[rn]?|Große[rn]?|Kleine[rn]?)\\s[A-ZÄÖÜ][\\wäöüß\\-]+(?:\\s[A-ZÄÖÜ][\\wäöüß\\-]+)?)\\s+(' + NUM + ')', 'u');
const RX_START = new RegExp('^((?:[A-ZÄÖÜ]' + "[A-Za-zÄÖÜäöüß.'\\-]*\\s){1,4})(" + NUM + ')', 'u');
const RX_PLZ = /^\s*,?\s*(\d{5})\s+([A-ZÄÖÜ][\wäöüß\-]+(?:\s(?:an der|am|bei|ob der)?\s?[A-ZÄÖÜ][\wäöüß\-]+)?)/u;
function findAddress(line) {
  let m = RX_PREFIX.exec(line) || RX_SUFFIX.exec(line);
  if (m && !m[2]) { const pl = RX_PLZ.exec(line.slice(m.index + m[0].length)); if (!pl) m = null; }
  if (!m) m = RX_START.exec(line);
  if (!m) return null;
  if (/(^|\s)(Tour|Seite|Page|Stand|Datum|Route|Liste|Woche|Nr\.?)\s*$/i.test(m[1].trim())) return null;
  let addr = (m[1].trim() + (m[2] ? ' ' + m[2].replace(/\s+/g, '') : '')).replace(/\s+/g, ' ');
  let end = m.index + m[0].length;
  const pl = RX_PLZ.exec(line.slice(end));
  if (pl) { addr += ', ' + pl[1] + ' ' + pl[2]; end += pl[0].length; }
  const note = (line.slice(0, m.index) + ' ' + line.slice(end)).replace(/^[\s\d.)#:|,;–-]+/, '').replace(/[\s|,;–-]+$/, '').replace(/\s{2,}/g, ' ').trim();
  return { addr, note };
}
function parseLines(lines) {
  lines = lines.map(l => l.replace(/\s+/g, ' ').trim()).filter(l => l && !/^(seite|page)\s*\d+/i.test(l));
  if (lines.some(l => l.includes('|'))) return lines.filter(l => l.includes('|') || findAddress(l)).map(l => { if (!l.includes('|')) { const a = findAddress(l); return { addr: a.addr, note: a.note }; } const k = l.indexOf('|'); return { addr: l.slice(0, k).trim(), note: l.slice(k + 1).trim() }; }).filter(x => x.addr);
  const out = [];
  lines.forEach(l => {
    const a = findAddress(l.replace(/^\s*\d{1,3}\s*[.)]\s+/, ''));
    if (a) out.push(a);
    else if (out.length) out[out.length - 1].note = (out[out.length - 1].note ? out[out.length - 1].note + ' / ' : '') + l;
  });
  return out.length ? out : lines.map(l => ({ addr: l, note: '' }));
}
function reviewDlg(items, target, name, source) {
  const txt = items.map(x => x.addr + (x.note ? ' | ' + x.note.replace(/\n/g, ' / ') : '')).join('\n');
  dialog('Check stops (' + items.length + ')',
    (target ? '<div class="hint">These stops will be added to <b>' + esc(target.name) + '</b>.</div>' : '<label>Tour name</label><input id="rName" dir="auto" value="' + esc(name || '') + '">') +
    '<label>Stops – one per line: address | note</label><textarea id="rList" dir="auto" style="min-height:260px;font-size:14px">' + esc(txt) + '</textarea>' +
    '<label>Add city to addresses without postcode (optional)</label><input id="rCity" placeholder="e.g. 24768 Rendsburg">' +
    '<div class="hint">Read from ' + esc(source || 'file') + '. Fix anything that is wrong, delete lines you don\'t need. Locations are looked up after saving.</div>',
    [{ t: 'Cancel' }, { t: 'Save stops', c: 'primary', f: () => {
      const city = $('rCity').value.trim();
      const stops = $('rList').value.split(/\r?\n/).map(l => l.trim()).filter(Boolean).map(l => {
        const k = l.indexOf('|'); let a = (k >= 0 ? l.slice(0, k) : l).trim(); const n = k >= 0 ? l.slice(k + 1).trim().replace(/ \/ /g, '\n') : '';
        if (city && !/\d{5}/.test(a) && !a.toLowerCase().includes(city.toLowerCase())) a += ', ' + city;
        return { id: newId(), address: a, note: n };
      }).filter(s => s.address);
      if (!stops.length) { toast('No stops'); return false; }
      setTimeout(() => addStopsTo(target, stops, target ? null : ($('rName') ? $('rName').value.trim() : '') || name || 'Imported tour'), 0);
    } }]);
}
async function pdfLines(buf) {
  await loadScript('lib/pdf.min.js');
  pdfjsLib.GlobalWorkerOptions.workerSrc = absUrl('lib/pdf.worker.min.js');
  const doc = await pdfjsLib.getDocument({ data: new Uint8Array(buf) }).promise;
  const lines = [];
  for (let p = 1; p <= doc.numPages; p++) {
    busy('Reading PDF page ' + p + ' / ' + doc.numPages + '…');
    const items = (await (await doc.getPage(p)).getTextContent()).items.filter(i => i.str && i.str.trim());
    const rows = [];
    items.forEach(i => { const y = i.transform[5], x = i.transform[4]; let r = rows.find(r => Math.abs(r.y - y) < 3); if (!r) rows.push(r = { y, it: [] }); r.it.push({ x, w: i.width || 0, s: i.str }); });
    rows.sort((a, b) => b.y - a.y).forEach(r => {
      r.it.sort((a, b) => a.x - b.x);
      let s = '', end = null;
      r.it.forEach(i => { if (end != null) s += i.x - end > 12 ? ' | ' : (i.x - end > 1 ? ' ' : ''); s += i.s; end = i.x + i.w; });
      lines.push(s);
    });
  }
  return lines;
}
function pdfParse(lines) {
  // join table columns: first column with an address = address, rest = note
  const items = [];
  lines.forEach(l => {
    const cells = l.split(' | ').map(c => c.trim()).filter(Boolean);
    let hit = -1, a = null;
    for (let k = 0; k < cells.length && hit < 0; k++) { a = findAddress(cells[k]); if (a) hit = k; }
    if (hit < 0) { const whole = findAddress(cells.join(' ')); if (whole) { items.push(whole); return; } }
    if (hit >= 0) {
      let rest = cells.filter((c, k) => k !== hit && !/^\d{1,3}[.)]?$/.test(c));
      if (!/\d{5}/.test(a.addr)) { const pc = rest.find(c => /^\d{5}\s+\S/.test(c)); if (pc) { a.addr += ', ' + pc; rest = rest.filter(c => c !== pc); } }
      items.push({ addr: a.addr, note: [a.note].concat(rest).filter(Boolean).join(' · ') });
    } else if (items.length && cells.length) items[items.length - 1].note = (items[items.length - 1].note ? items[items.length - 1].note + ' / ' : '') + cells.join(' · ');
  });
  return items.length ? items : parseLines(lines.map(l => l.replace(/ \| /g, ' ')));
}
async function sheetImport(buf, target, name) {
  await loadScript('lib/xlsx.full.min.js');
  const wb = XLSX.read(buf, { type: 'array' });
  const pickSheet = sn => {
    const rows = XLSX.utils.sheet_to_json(wb.Sheets[sn], { header: 1, defval: '', raw: false }).filter(r => r.some(c => String(c).trim()));
    if (!rows.length) return toast('This sheet is empty');
    const nc = Math.max(...rows.map(r => r.length));
    const head = rows[0].map(c => String(c).toLowerCase());
    const guess = rx => head.findIndex(h => rx.test(h));
    const g = { addr: guess(/stra(ß|ss)e|street|adress|address|anschrift|objekt|ort\b.*str/), nr: guess(/^(nr|hausn|haus-n|no\.?|number|hnr)/), plz: guess(/plz|postleit|zip|postal|postcode/), city: guess(/^(ort|stadt|city|gemeinde|town)/), note: guess(/notiz|note|bemerk|hinweis|info|beschreib|leistung|descr|comment|kommentar/), note2: -1 };
    const hasHead = Object.values(g).some(v => v >= 0);
    if (g.addr < 0) { let best = 0, bi = 0; for (let c = 0; c < nc; c++) { const n = rows.filter(r => findAddress(String(r[c] || ''))).length; if (n > best) { best = n; bi = c; } } g.addr = bi; }
    const opts = sel => '<option value="-1">–</option>' + Array.from({ length: nc }, (_, c) => '<option value="' + c + '"' + (c === sel ? ' selected' : '') + '>' + esc(String.fromCharCode(65 + (c % 26)) + ': ' + String(rows[0][c] || '').slice(0, 30)) + '</option>').join('');
    const F = [['addr', 'Address / street'], ['nr', 'House number'], ['plz', 'Postcode'], ['city', 'City'], ['note', 'Note'], ['note2', 'Note 2']];
    dialog('Excel columns', '<div class="hint">' + rows.length + ' rows found. Choose which column holds what.</div>' +
      F.map(([k, l]) => '<label>' + l + '</label><select id="x_' + k + '">' + opts(g[k]) + '</select>').join('') +
      '<label class="chk"><input id="xHead" type="checkbox"' + (hasHead ? ' checked' : '') + '> First row is a header</label>',
      [{ t: 'Cancel' }, { t: 'Next', c: 'primary', f: () => {
        const c = {}; F.forEach(([k]) => c[k] = +$('x_' + k).value);
        if (c.addr < 0) { toast('Choose the address column'); return false; }
        const v = (r, k) => c[k] >= 0 ? String(r[c[k]] || '').trim() : '';
        const items = rows.slice($('xHead').checked ? 1 : 0).map(r => {
          const city = [v(r, 'plz'), v(r, 'city')].filter(Boolean).join(' ');
          return { addr: [[v(r, 'addr'), v(r, 'nr')].filter(Boolean).join(' '), city].filter(Boolean).join(', '), note: [v(r, 'note'), v(r, 'note2')].filter(Boolean).join(' · ') };
        }).filter(x => x.addr);
        setTimeout(() => reviewDlg(items, target, name, 'Excel'), 0);
      } }]);
  };
  if (wb.SheetNames.length === 1) return pickSheet(wb.SheetNames[0]);
  menu('Choose sheet', wb.SheetNames.map(sn => ({ t: sn, f: () => pickSheet(sn) })));
}
async function ocrImport(files, target) {
  try {
    busy('Loading text recognition… (first time needs internet)');
    await loadScript('lib/tesseract.min.js');
    const w = await Tesseract.createWorker('deu', 1, {
      workerPath: absUrl('lib/worker.min.js'), corePath: 'https://cdn.jsdelivr.net/npm/tesseract.js-core@5.1.1',
      logger: m => { if (m.status === 'recognizing text') busy('Reading text… ' + Math.round(m.progress * 100) + '%'); },
    });
    let text = '';
    for (let k = 0; k < files.length; k++) {
      busy('Reading photo ' + (k + 1) + ' / ' + files.length + '…');
      const im = await loadImg(files[k]), blob = await scaled(im, 2400, 0.92);
      text += (await w.recognize(blob)).data.text + '\n';
    }
    await w.terminate(); busy(false);
    const items = parseLines(text.split(/\r?\n/));
    if (!items.length) return toast('No text found in the photo');
    reviewDlg(items, target, 'Tour from photo ' + fmtDay(today()), 'photo (check carefully – text recognition can make mistakes)');
  } catch (e) { busy(false); toast('Text recognition failed: ' + e.message, 5000); }
}
async function handleFile(file, target) {
  if (!ME) { pendingFile = file; return; }
  if (!isAdmin()) return toast('Only the admin can import tours');
  const name = (file.name || 'Imported').replace(/\.[^.]+$/, ''), ext = ((file.name || '').match(/\.([^.]+)$/) || [])[1] || '';
  const e = ext.toLowerCase(), mime = file.type || '';
  try {
    if (/^image\//.test(mime) || /^(jpe?g|png|heic|webp)$/.test(e)) return ocrImport([file], target);
    const buf = await file.arrayBuffer();
    const head = new Uint8Array(buf.slice(0, 5));
    if (e === 'pdf' || mime === 'application/pdf' || String.fromCharCode(...head) === '%PDF-') {
      busy('Reading PDF…');
      const lines = await pdfLines(buf); busy(false);
      const items = pdfParse(lines);
      if (!items.length) return toast('No text found in this PDF (is it a scan? Use "Photo of a list").', 5000);
      return reviewDlg(items, target, name, 'PDF');
    }
    if (/^(xlsx|xlsm|xls|ods)$/.test(e) || (head[0] === 0x50 && head[1] === 0x4b) || (head[0] === 0xd0 && head[1] === 0xcf)) return sheetImport(buf, target, name);
    const text = new TextDecoder('utf-8').decode(buf).replace(/^\uFEFF/, '').trim();
    let d = null; try { d = JSON.parse(text); } catch (x) {}
    if (d && Array.isArray(d.tours)) return importJson(d, target);
    if (d) return toast('Unknown file format');
    if (e === 'csv' || /[;\t]/.test(text.split('\n')[0])) return sheetImport(new TextEncoder().encode(text), target, name);
    const items = parseLines(text.split(/\r?\n/));
    if (!items.length) return toast('No stops found');
    reviewDlg(items, target, name, 'text');
  } catch (x) { busy(false); toast('Could not read file: ' + x.message, 5000); }
}
window.importB64 = (b64, name) => {
  const bin = atob(b64), a = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i);
  const f = new File([a], name || 'import'); handleFile(f, null);
};
let importTarget = null;
function importMenu(target) {
  importTarget = target;
  menu(target ? 'Add stops from…' : 'Import tour from…', [
    { t: 'File: PDF, Excel, CSV or tour file', f: () => { $('fileIn').value = ''; $('fileIn').click(); } },
    { t: 'Photo of a printed list (text recognition)', f: () => { photoTarget = { ocr: files => ocrImport(files, importTarget) }; $('photoIn').value = ''; $('photoIn').click(); } },
    { t: 'Paste text', f: () => pasteList(target) },
  ]);
}
function pasteList(target) {
  dialog('Paste list', '<textarea id="fList" dir="auto" style="min-height:220px" placeholder="Hauptstraße 5, 24768 Rendsburg | Ring twice&#10;Bahnhofstraße 12 | Parcel for neighbour"></textarea>' +
    '<div class="hint">One stop per line. Put the note after a <b>|</b> sign. You can also paste text copied from a PDF or e-mail.</div>',
    [{ t: 'Cancel' }, { t: 'Next', c: 'primary', f: () => { const items = parseLines($('fList').value.split(/\r?\n/)); if (!items.length) { toast('Nothing found'); return false; } setTimeout(() => reviewDlg(items, target, 'Pasted tour', 'pasted text'), 0); } }]);
}
$('fileIn').onchange = e => { const f = e.target.files[0]; if (f) handleFile(f, importTarget); };
$('btnImportTour').onclick = () => importMenu(null);
$('btnImport').onclick = () => importMenu(T);
$('btnBundled').onclick = async () => { try { importJson(JSON.parse(await (await fetch('tours/tour2-rendsburg.smarttour')).text()), null); } catch (e) { toast('Could not load tour'); } };

// ---------- wiring ----------
$('btnAdd').onclick = addStopDlg;
$('btnPaste').onclick = () => pasteList(T);
$('btnMapToggle').onclick = toggleMap;
$('btnOptimize').onclick = optimize;
$('btnStart').onclick = () => startTour(false);
$('btnResume').onclick = () => startTour(true);
$('btnAddWorker').onclick = () => editUser(null);
window.onBack = () => {
  if (!$('viewer').classList.contains('hidden')) { closeViewer(); return true; }
  if (!$('dlg').classList.contains('hidden')) { closeDialog(); return true; }
  if (!$('picker').classList.contains('hidden')) { $('picker').classList.add('hidden'); return true; }
  const sc = curScreen();
  if (sc === 'nav') {
    if (!$('arrive').classList.contains('hidden')) { $('arrive').classList.add('hidden'); return true; }
    if (sheetOpen) { setSheet(false); return true; }
    if (confirm('Stop navigation? Your progress is saved.')) endNav(); return true;
  }
  if (sc === 'stopPage') { showScreen('planner'); renderPlanner(); return true; }
  if (sc === 'planner' || sc === 'workers' || sc === 'history') { renderHome(); return true; }
  return false;
};
syncSatBtns();
(function boot() {
  const id = localStorage.getItem('tournav.me'), u = users().find(x => x.id === id);
  if (u && TOKEN) {
    setMe(u); renderHome(); syncNow();
    loadAccounts().then(() => { if (ACC_FRESH && ME && !users().some(x => x.id === ME.id)) logout(); });
  } else renderLogin();
  if (IS_ANDROID && Android.takeImport) { const t = Android.takeImport(); if (t) { try { const j = JSON.parse(t); setTimeout(() => importB64(j.b64, j.name), 300); } catch (e) {} } }
  if ('serviceWorker' in navigator && !IS_ANDROID && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
