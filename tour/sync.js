'use strict';
// Shared storage on GitHub: public tour-accounts (password-locked logins), private tour-data (tours, history, photos).
const GH = { api: 'https://api.github.com/repos/M7mdloverrr/', data: 'tour-data', acc: 'tour-accounts' };
let TOKEN = localStorage.getItem('tournav.tk') || null;
let ACC = null, ACC_FRESH = false;
try { ACC = JSON.parse(localStorage.getItem('tournav.acc')); } catch (e) {}
const _enc = new TextEncoder(), _dec = new TextDecoder();
function b64(buf) { const a = buf instanceof Uint8Array ? buf : new Uint8Array(buf); let s = ''; for (let i = 0; i < a.length; i += 0x8000) s += String.fromCharCode.apply(null, a.subarray(i, i + 0x8000)); return btoa(s); }
const unb64 = s => Uint8Array.from(atob(s.replace(/\s/g, '')), c => c.charCodeAt(0));
const txt64 = s => b64(_enc.encode(s));
const untxt64 = s => _dec.decode(unb64(s));

// ---------- password lock (PBKDF2 + AES-GCM) ----------
async function pwKey(pw, salt, iter) {
  const k = await crypto.subtle.importKey('raw', _enc.encode(pw), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: unb64(salt), iterations: iter, hash: 'SHA-256' }, k, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
async function lockFor(u, pw, secret) {
  u.salt = b64(crypto.getRandomValues(new Uint8Array(16))); u.iter = 310000;
  const iv = crypto.getRandomValues(new Uint8Array(12)); u.iv = b64(iv);
  u.ct = b64(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await pwKey(pw, u.salt, u.iter), _enc.encode(JSON.stringify(secret))));
}
async function unlock(u, pw) {
  try { return JSON.parse(_dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(u.iv) }, await pwKey(pw, u.salt, u.iter), unb64(u.ct)))); } catch (e) { return null; }
}

// ---------- GitHub contents API ----------
async function ghReq(method, repo, path, body, raw, auth) {
  const h = { Accept: raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json' };
  if (auth !== false && TOKEN) h.Authorization = 'Bearer ' + TOKEN;
  if (body) h['Content-Type'] = 'application/json';
  return fetch(GH.api + repo + '/contents/' + path, { method, headers: h, body: body ? JSON.stringify(body) : undefined, cache: 'no-store' });
}
async function ghGet(repo, path, auth) {
  const r = await ghReq('GET', repo, path, null, false, auth);
  if (r.status === 404) return { sha: null, text: null };
  if (!r.ok) throw new Error('GitHub ' + r.status);
  const j = await r.json();
  if (Array.isArray(j)) return { sha: null, list: j };
  if (j.content) return { sha: j.sha, text: untxt64(j.content) };
  const r2 = await ghReq('GET', repo, path, null, true, auth);
  if (!r2.ok) throw new Error('GitHub ' + r2.status);
  return { sha: j.sha, text: await r2.text() };
}
async function ghPut(repo, path, content64, sha, msg) {
  const r = await ghReq('PUT', repo, path, Object.assign({ message: msg || ('update ' + path), content: content64 }, sha ? { sha } : {}));
  if (r.status === 409 || r.status === 422) { const e = new Error('conflict'); e.conflict = true; throw e; }
  if (!r.ok) throw new Error('GitHub ' + r.status);
  return (await r.json()).content.sha;
}
async function ghBlob(path) {
  const r = await ghReq('GET', GH.data, path, null, true);
  if (!r.ok) throw new Error('GitHub ' + r.status);
  return new Blob([await r.arrayBuffer()], { type: 'image/jpeg' });
}

// ---------- accounts ----------
async function loadAccounts() {
  try {
    let j = null;
    ACC_FRESH = false;
    try { const f = await ghGet(GH.acc, 'accounts.json', !!TOKEN); if (f.text) { j = JSON.parse(f.text); ACC_FRESH = true; } }
    catch (e) {
      for (const u of ['https://m7mdloverrr.github.io/tour-accounts/accounts.json', 'https://raw.githubusercontent.com/M7mdloverrr/tour-accounts/main/accounts.json']) {
        try { const r = await fetch(u + '?t=' + Date.now(), { cache: 'no-store' }); if (r.ok) { j = await r.json(); break; } } catch (e2) {}
      }
    }
    if (j && j.users) { ACC = j; localStorage.setItem('tournav.acc', JSON.stringify(j)); }
  } catch (e) {}
  return ACC;
}
// apply fn to the newest accounts list and save it (retries on conflicts)
async function editAccounts(fn) {
  for (let k = 0; k < 4; k++) {
    const f = await ghGet(GH.acc, 'accounts.json');
    const acc = f.text ? JSON.parse(f.text) : { v: 1, users: [] };
    const r = await fn(acc);
    if (r === false) return false;
    try {
      await ghPut(GH.acc, 'accounts.json', txt64(JSON.stringify(acc, null, 1)), f.sha, 'accounts');
      ACC = acc; localStorage.setItem('tournav.acc', JSON.stringify(acc)); return true;
    } catch (e) { if (!e.conflict) throw e; }
  }
  throw new Error('conflict');
}

// ---------- change tracking ----------
function _h(o) { const s = JSON.stringify(o); let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return h; }
function _hT(t) { const c = Object.assign({}, t); delete c.mt; return _h(c); }
function _hP(p) { const c = Object.assign({}, p); delete c.mt; delete c.active; return _h(c); }
function markChanges() {
  if (!D.sync) D.sync = { h: {}, ph: {}, hsha: {}, first: true };
  if (!D.deleted) D.deleted = {};
  const now = Date.now(), S = D.sync;
  D.tours.forEach(t => { const h = _hT(t); if (S.h[t.id] !== h) { t.mt = now; S.h[t.id] = h; } });
  Object.keys(D.progress).forEach(id => { const p = D.progress[id], h = _hP(p); if (S.ph[id] !== h) { p.mt = now; S.ph[id] = h; } });
  const ids = new Set(D.tours.map(t => t.id));
  Object.keys(S.h).forEach(id => { if (!ids.has(id)) { if (!(id in D.deleted)) D.deleted[id] = now; delete S.h[id]; } });
}

// ---------- sync ----------
const SY = { running: false, again: false, timer: null, ok: 0, err: '' };
function syncSoon(ms) { if (!TOKEN) return; clearTimeout(SY.timer); SY.timer = setTimeout(syncNow, ms == null ? 2500 : ms); }
function syncState() {
  const el = document.getElementById('syncState'); if (!el) return;
  el.textContent = !TOKEN ? '' : SY.running ? t('Syncing…') : SY.err ? t('Offline – changes will sync later') : SY.ok ? t('Synced {0}', String(new Date(SY.ok).getHours()) + ':' + String(new Date(SY.ok).getMinutes()).padStart(2, '0')) : '';
  el.classList.toggle('bad', !!SY.err && !SY.running);
}
async function syncNow() {
  if (!TOKEN) return;
  if (SY.running) { SY.again = true; return; }
  SY.running = true; syncState();
  try {
    await syncData();
    await pushHistory();
    await pullHistory();
    SY.ok = Date.now(); SY.err = '';
  } catch (e) { SY.err = e.message || 'error'; if (/401|403/.test(SY.err)) toast(t('Sync error: {0}', SY.err), 5000); }
  SY.running = false; syncState();
  if (SY.again) { SY.again = false; syncSoon(1000); }
}
function mergeProg(l, r) {
  if (!l) return r; if (!r) return l;
  if (l.day !== r.day) return l.day > r.day ? l : r;
  if ((l.rs || 0) !== (r.rs || 0)) return (l.rs || 0) > (r.rs || 0) ? l : r;
  const u = Object.assign({}, r.status, l.status);
  return Object.assign({}, l, { status: u, mt: Math.max(l.mt || 0, r.mt || 0) });
}
async function syncData() {
  for (let k = 0; k < 4; k++) {
    markChanges();
    const f = await ghGet(GH.data, 'data.json');
    const R = f.text ? JSON.parse(f.text) : { v: 1, tours: [], progress: {}, deleted: {} };
    const before = _h(R);
    // first sync of an old phone: give clashing local tours new ids
    if (D.sync.first) {
      const rid = new Map((R.tours || []).map(x => [x.id, x]));
      const sig = x => x.name + '|' + x.stops.map(st => st.address).join(';');
      const rsig = new Map((R.tours || []).map(x => [sig(x), x]));
      D.tours = D.tours.filter(lt => { const rt = rsig.get(sig(lt)); if (!rt || rt.id === lt.id) return true; if (D.progress[lt.id] && !(R.progress || {})[rt.id]) D.progress[rt.id] = D.progress[lt.id]; delete D.progress[lt.id]; delete D.sync.h[lt.id]; return false; });
      D.tours.forEach(lt => { const rt = rid.get(lt.id); if (rt && _hT(rt) !== _hT(lt)) { const nid = 'T' + newId(); if (D.progress[lt.id]) { D.progress[nid] = D.progress[lt.id]; delete D.progress[lt.id]; } lt.id = nid; } });
      markChanges();
    }
    const del = Object.assign({}, R.deleted || {});
    Object.entries(D.deleted).forEach(([id, ts]) => { del[id] = Math.max(del[id] || 0, ts); });
    const old = Date.now() - 120 * 864e5; Object.keys(del).forEach(id => { if (del[id] < old) delete del[id]; });
    const dead = x => del[x.id] && del[x.id] >= (x.mt || 0);
    const rmap = new Map((R.tours || []).map(x => [x.id, x])), out = [], seen = new Set();
    let changedLocal = false;
    D.tours.forEach(lt => {
      seen.add(lt.id); const rt = rmap.get(lt.id);
      if (rt && (rt.mt || 0) > (lt.mt || 0)) { Object.keys(lt).forEach(key => delete lt[key]); Object.assign(lt, rt); changedLocal = true; }
      if (dead(lt)) { changedLocal = true; return; }
      out.push(lt);
    });
    (R.tours || []).forEach(rt => { if (!seen.has(rt.id) && !dead(rt)) { out.push(rt); changedLocal = true; } });
    out.sort((a, b) => (a.created || 0) - (b.created || 0));
    D.tours = out;
    const pids = new Set([...Object.keys(D.progress), ...Object.keys(R.progress || {})]), P = {};
    pids.forEach(id => { if (!out.some(x => x.id === id)) return; const m = mergeProg(D.progress[id], (R.progress || {})[id]); if (_h(m) !== _h(D.progress[id] || null)) changedLocal = true; P[id] = m; });
    D.progress = P; D.deleted = del;
    D.tours.forEach(x => { D.sync.h[x.id] = _hT(x); });
    Object.keys(P).forEach(id => { D.sync.ph[id] = _hP(P[id]); });
    if (T) { const nt = D.tours.find(x => x.id === T.id); if (!nt) { T = null; if (typeof nav !== 'undefined' && nav) endNav(); renderHome(); } else T = nt; }
    const payload = { v: 1, tours: D.tours, progress: D.progress, deleted: D.deleted };
    try { localStorage.setItem(KEY, JSON.stringify(D)); } catch (e) {}
    if (_h(payload) !== before) {
      try { await ghPut(GH.data, 'data.json', txt64(JSON.stringify(payload)), f.sha, 'sync ' + (ME ? ME.name : '')); }
      catch (e) { if (e.conflict) continue; throw e; }
    }
    D.sync.first = false; try { localStorage.setItem(KEY, JSON.stringify(D)); } catch (e) {}
    if (changedLocal) refreshView();
    return;
  }
}
function refreshView() {
  const sc = typeof curScreen === 'function' ? curScreen() : '';
  if (sc === 'home') renderHome(); else if (sc === 'planner' && T) renderPlanner(); else if (sc === 'nav' && typeof renderNavList === 'function') { try { renderNavList(); } catch (e) {} }
}
const _strip = x => { const c = Object.assign({}, x); delete c.thumb; delete c.up; delete c.remote; return c; };
async function pushHistory() {
  const [vs, ps] = await Promise.all([idbAll('visits'), idbAll('photos')]);
  const pv = vs.filter(x => !x.up), pp = ps.filter(x => !x.up), pd = D.photoDel || [];
  if (!pv.length && !pp.length && !pd.length) return;
  for (const p of pp) {
    const mon = p.day.slice(0, 7);
    if (!p.upImg) {
      const blob = await idb('blobs', 'readonly', s => s.get(p.id));
      if (blob) await ghPut(GH.data, 'photos/' + mon + '/' + p.id + '.jpg', b64(await blob.arrayBuffer()), null, 'photo ' + p.address);
      if (p.thumb) await ghPut(GH.data, 'photos/' + mon + '/' + p.id + '_t.jpg', p.thumb.split(',')[1], null, 'thumb');
      p.upImg = 1; await idb('photos', 'readwrite', s => s.put(p));
    }
  }
  const months = {};
  const add = (mon, item, rec) => { (months[mon] = months[mon] || []).push([item, rec]); };
  pv.forEach(v => add(v.day.slice(0, 7), Object.assign(_strip(v), { k: 'v' }), ['visits', v]));
  pp.forEach(p => { const c = _strip(p); delete c.upImg; add(p.day.slice(0, 7), Object.assign(c, { k: 'p' }), ['photos', p]); });
  pd.forEach(d => add(d.mon, { id: d.id, del: 1 }, null));
  for (const mon of Object.keys(months)) {
    for (let k = 0; k < 4; k++) {
      const f = await ghGet(GH.data, 'history/' + mon + '.json');
      const H = f.text ? JSON.parse(f.text) : { items: [] }, ids = new Map(H.items.map((x, i) => [x.id, i]));
      months[mon].forEach(([it]) => { if (ids.has(it.id)) H.items[ids.get(it.id)] = it; else H.items.push(it); });
      try { const sha = await ghPut(GH.data, 'history/' + mon + '.json', txt64(JSON.stringify(H)), f.sha, 'history ' + mon); D.sync.hsha[mon] = sha; break; }
      catch (e) { if (!e.conflict || k === 3) throw e; }
    }
    for (const [, rec] of months[mon]) if (rec) { rec[1].up = 1; await idb(rec[0], 'readwrite', s => s.put(rec[1])); }
  }
  D.photoDel = (D.photoDel || []).filter(d => !pd.includes(d)); save();
}
async function pullHistory() {
  const f = await ghGet(GH.data, 'history');
  if (!f.list) return;
  let changed = false;
  for (const file of f.list) {
    const mon = file.name.replace('.json', '');
    if (!/^\d{4}-\d{2}$/.test(mon) || D.sync.hsha[mon] === file.sha) continue;
    const H = JSON.parse((await ghGet(GH.data, 'history/' + mon + '.json')).text || '{"items":[]}');
    const [vs, ps] = await Promise.all([idbAll('visits'), idbAll('photos')]);
    const have = new Set([...vs.map(x => x.id), ...ps.map(x => x.id)]);
    const dels = new Set(H.items.filter(x => x.del).map(x => x.id));
    for (const it of H.items) {
      if (it.del || dels.has(it.id) || have.has(it.id)) continue;
      const rec = Object.assign({}, it, { up: 1, remote: 1, upImg: 1 }); delete rec.k;
      await idb(it.k === 'p' ? 'photos' : 'visits', 'readwrite', s => s.put(rec)); changed = true;
    }
    for (const id of dels) if (have.has(id)) { await idb('photos', 'readwrite', s => s.delete(id)); await idb('blobs', 'readwrite', s => s.delete(id)); await idb('visits', 'readwrite', s => s.delete(id)); changed = true; }
    D.sync.hsha[mon] = file.sha; save();
  }
  if (changed && typeof curScreen === 'function' && curScreen() === 'history') renderHistory();
}
// images of photos taken on other phones are loaded when needed
const PH_EMPTY = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 4 3"><rect width="4" height="3" fill="#dde3ea"/></svg>');
const thumbSrc = p => p.thumb || PH_EMPTY;
async function fillThumbs() {
  const imgs = Array.from(document.querySelectorAll('img[data-pid]'));
  for (const im of imgs) {
    const id = im.dataset.pid; im.removeAttribute('data-pid');
    try {
      const p = await idb('photos', 'readonly', s => s.get(id)); if (!p || p.thumb) { if (p) im.src = p.thumb; continue; }
      const blob = await ghBlob('photos/' + p.day.slice(0, 7) + '/' + p.id + '_t.jpg');
      p.thumb = await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(blob); });
      await idb('photos', 'readwrite', s => s.put(p)); im.src = p.thumb;
    } catch (e) {}
  }
}
async function photoBlob(p) {
  const b = await idb('blobs', 'readonly', s => s.get(p.id));
  if (b || !p.remote || !TOKEN) return b;
  try { const r = await ghBlob('photos/' + p.day.slice(0, 7) + '/' + p.id + '.jpg'); await idb('blobs', 'readwrite', s => s.put(r, p.id)); return r; } catch (e) { return null; }
}
setInterval(() => { if (TOKEN && !document.hidden) syncNow(); }, 30000);
window.addEventListener('online', () => syncSoon(500));
document.addEventListener('visibilitychange', () => { if (!document.hidden) syncSoon(500); });
