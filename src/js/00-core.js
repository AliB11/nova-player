'use strict';
/* ============================================================================
   Nova Player 2.0 — core: utilities, store, local files, library
   Built into index.html by build-app.mjs. Edit src/js, not the generated file.
   ============================================================================ */

const APP_VER = '2.4.2';
const STORE_KEY = 'nova-v3';
const LEGACY_KEY = 'nova-v2';
const DEVICE_KEY = 'nova-deviceLib-v1';
const DEVICE_CACHE_ID = 'device-library';
const MEDIA_BASE = 'https://appassets.androidplatform.net';

const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const FA = '۰۱۲۳۴۵۶۷۸۹';
const fa = n => String(n).replace(/\d/g, d => FA[d]);
const fmt = s => {
  if (!isFinite(s) || s == null) return '—';
  s = Math.max(0, Math.floor(s));
  return fa(Math.floor(s / 60)) + ':' + fa(String(s % 60).padStart(2, '0'));
};
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const norm = s => String(s == null ? '' : s)
  .replace(/[يى]/g, 'ی').replace(/ك/g, 'ک')
  .replace(/[\u064B-\u065F\u0670]/g, '')
  .replace(/[\u200B-\u200F\u202A-\u202E\uFEFF]/g, ' ')
  .replace(/[۰-۹]/g, d => String(d.charCodeAt(0) - 0x06F0))
  .replace(/[٠-٩]/g, d => String(d.charCodeAt(0) - 0x0660))
  .replace(/\s+/g, ' ').trim().toLowerCase();
const icon = (name, cls = '') => `<svg class="icon ${cls}" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-${name}"/></svg>`;
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : 'id' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8));
const isAudioFile = f => !!f && (/^audio\//i.test(f.type) || /\.(mp3|wav|ogg|oga|m4a|aac|flac|opus|webm)$/i.test(f.name));
const fileBase = name => String(name).replace(/\.[^.]+$/, '');
const dirname = p => {
  const s = String(p || '');
  const i = Math.max(s.lastIndexOf('/'), s.lastIndexOf('\\'));
  return i > 0 ? s.slice(0, i) : '';
};
const bytesFmt = n => {
  if (!n) return '۰ مگابایت';
  if (n < 1048576) return fa(Math.round(n / 1024)) + ' کیلوبایت';
  return fa((n / 1048576).toFixed(1).replace('.', '٫')) + ' مگابایت';
};

/* ---------------------------------------------------------------- store --- */
const DEFAULT_STORE = {
  schema: 3,
  settings: { hz: 432, quality: 'med', theme: 'dark' },
  favorites: [],
  playlists: [],
  stats: {},
  session: null,
  eq: { preset: 'flat', gains: [0, 0, 0, 0, 0] },
  hidden: [],
  ui: { libraryTab: 'songs', sort: 'title', sortDir: 1, recentSearches: [] },
  volume: 0.8,
  muted: false,
  shuffle: false,
  repeat: 0,
  bass: false,
  crossfade: 0,
  speed: 1,
  wakeLock: true
};

const migrateKey = k => {
  if (typeof k !== 'string' || !k) return '';
  if (k.startsWith('file:')) return 'local:' + k.slice(5);
  return k;
};

function migrateV2(v) {
  const out = JSON.parse(JSON.stringify(DEFAULT_STORE));
  if (!v || typeof v !== 'object') return out;
  const st = v.settings || {};
  out.settings.hz = Number(st.hz) || 432;
  out.settings.quality = ['low', 'med', 'high'].includes(st.quality) ? st.quality : 'med';
  out.settings.theme = 'dark';
  out.favorites = Array.isArray(v.favorites) ? v.favorites.map(migrateKey).filter(Boolean) : [];
  out.playlists = Array.isArray(v.playlists) ? v.playlists.filter(p => p && p.id && Array.isArray(p.keys)).map(p => ({
    id: String(p.id), name: String(p.name || 'پلی‌لیست'), keys: p.keys.map(migrateKey).filter(Boolean),
    createdAt: Number(p.createdAt) || Date.now(), updatedAt: Number(p.updatedAt) || Date.now()
  })) : [];
  if (v.stats && typeof v.stats === 'object') {
    for (const [k, val] of Object.entries(v.stats)) {
      if (val && typeof val === 'object') out.stats[migrateKey(k)] = { plays: Number(val.plays) || 0, last: Number(val.last) || 0 };
    }
  }
  if (v.session && v.session.key) {
    out.session = {
      queue: [migrateKey(v.session.key)], index: 0,
      posContent: Number(v.session.posContent ?? v.session.pos) || 0,
      context: 'کتابخانه', at: Number(v.session.at) || 0
    };
  }
  if (v.eq && Array.isArray(v.eq.gains) && v.eq.gains.length === 5) out.eq = { preset: String(v.eq.preset || 'flat'), gains: v.eq.gains.map(g => clamp(Number(g) || 0, -12, 12)) };
  out.hidden = Array.isArray(v.hidden) ? v.hidden.map(migrateKey).filter(Boolean) : [];
  for (const k of ['volume', 'muted', 'shuffle', 'repeat', 'bass', 'crossfade', 'speed', 'wakeLock']) {
    if (v[k] !== undefined) out[k] = v[k];
  }
  return out;
}

function sanitizeStore(s) {
  const src = (s && typeof s === 'object' && !Array.isArray(s)) ? s : {};
  const out = JSON.parse(JSON.stringify(DEFAULT_STORE));
  const st = (src.settings && typeof src.settings === 'object') ? src.settings : {};
  const hz = Number(st.hz);
  out.settings = {
    hz: isFinite(hz) ? clamp(Math.round(hz), 400, 560) : 432,
    quality: ['low', 'med', 'high'].includes(st.quality) ? st.quality : 'med',
    theme: ['dark', 'light', 'system'].includes(st.theme) ? st.theme : 'dark'
  };
  out.favorites = Array.isArray(src.favorites) ? src.favorites.filter(x => typeof x === 'string') : [];
  out.playlists = [];
  if (Array.isArray(src.playlists)) {
    const seenIds = new Set();
    for (const p of src.playlists) {
      if (!p || typeof p.id !== 'string' || typeof p.name !== 'string' || !Array.isArray(p.keys)) continue;
      if (seenIds.has(p.id)) continue; // شناسهٔ تکراری، lookup بر اساس id را خراب می‌کند
      seenIds.add(p.id);
      out.playlists.push({
        id: p.id, name: p.name,
        keys: [...new Set(p.keys.filter(k => typeof k === 'string'))],
        createdAt: Number(p.createdAt) || Date.now(),
        updatedAt: Number(p.updatedAt) || Date.now()
      });
    }
  }
  out.stats = {};
  if (src.stats && typeof src.stats === 'object' && !Array.isArray(src.stats)) {
    for (const [k, v] of Object.entries(src.stats)) {
      if (typeof k === 'string' && v && typeof v === 'object') out.stats[k] = { plays: Math.max(0, Number(v.plays) || 0), last: Math.max(0, Number(v.last) || 0) };
    }
  }
  if (src.session && typeof src.session === 'object' && Array.isArray(src.session.queue)) {
    out.session = {
      queue: src.session.queue.filter(k => typeof k === 'string'),
      index: clamp(Number(src.session.index) || 0, 0, Math.max(0, src.session.queue.length - 1)),
      posContent: clamp(Number(src.session.posContent) || 0, 0, 86400),
      context: String(src.session.context || 'کتابخانه'),
      at: Number(src.session.at) || 0
    };
  }
  const eq = (src.eq && typeof src.eq === 'object') ? src.eq : {};
  const gains = (Array.isArray(eq.gains) && eq.gains.length === 5) ? eq.gains.map(g => clamp(Number(g) || 0, -12, 12)) : [0, 0, 0, 0, 0];
  out.eq = { preset: ['flat', 'bass', 'vocal', 'treble', 'rock', 'pop', 'jazz', 'classical', 'electronic', 'custom'].includes(eq.preset) ? eq.preset : 'flat', gains };
  out.hidden = Array.isArray(src.hidden) ? src.hidden.filter(x => typeof x === 'string') : [];
  const ui = (src.ui && typeof src.ui === 'object') ? src.ui : {};
  out.ui = {
    libraryTab: ['songs', 'favorites', 'albums', 'artists', 'folders'].includes(ui.libraryTab) ? ui.libraryTab : 'songs',
    sort: ['title', 'artist', 'album', 'folder', 'duration', 'recent', 'plays', 'added'].includes(ui.sort) ? ui.sort : 'title',
    sortDir: (ui.sortDir === -1 || ui.sortDir === 1)
      ? ui.sortDir
      : (['added', 'recent', 'plays', 'duration'].includes(ui.sort) ? -1 : 1),
    recentSearches: Array.isArray(ui.recentSearches) ? ui.recentSearches.filter(x => typeof x === 'string').slice(0, 8) : []
  };
  const vol = Number(src.volume);
  out.volume = isFinite(vol) ? clamp(vol, 0, 1) : 0.8;
  out.muted = !!src.muted;
  out.shuffle = !!src.shuffle;
  out.repeat = [0, 1, 2].includes(Number(src.repeat)) ? Number(src.repeat) : 0;
  out.bass = !!src.bass;
  out.crossfade = [0, 2, 5, 10].includes(Number(src.crossfade)) ? Number(src.crossfade) : 0;
  const sp = Number(src.speed);
  out.speed = isFinite(sp) ? clamp(sp, 0.5, 2) : 1;
  out.wakeLock = src.wakeLock !== false;
  return out;
}

function loadStore() {
  let s = {};
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) s = JSON.parse(raw);
    else {
      const old = localStorage.getItem(LEGACY_KEY);
      if (old) s = migrateV2(JSON.parse(old));
    }
  } catch (e) {}
  return sanitizeStore(s);
}

const STORE = loadStore();
let _saveTimer = 0;
function saveStore() {
  clearTimeout(_saveTimer);
  _saveTimer = setTimeout(saveStoreNow, 120);
}
let _storeWarned = false;
function saveStoreNow() {
  clearTimeout(_saveTimer);
  try {
    const json = JSON.stringify(STORE);
    localStorage.setItem(STORE_KEY, json);
    if (json.length > 3.5 * 1048576 && !_storeWarned) {
      _storeWarned = true;
      toast('حجم دادههای ذخیرهشده از ۳٫۵ مگابایت گذشت؛ ممکن است بخشی از تغییرات ذخیره نشود.');
    }
  } catch (e) {
    if (!_storeWarned) {
      _storeWarned = true;
      toast('حافظهٔ ذخیرهسازی پر است؛ تغییرات جدید ذخیره نمیشوند. تعدادی از آهنگها یا پلیلیستها را حذف کن.');
    }
  }
}
function saveSettings() { saveStore(); }

function effectiveRate() {
  const hz = Number(STORE.settings.hz) || 432;
  const r = (Number(STORE.speed) || 1) * (hz / 440);
  return isFinite(r) && r > 0.05 ? clamp(r, 0.05, 4) : 1;
}
const itemContentDur = it => it ? (Number(it.rawDur) > 0 ? Number(it.rawDur) : (Number(it.dur) || 0)) : 0;
const itemDisplayDur = it => itemContentDur(it) / effectiveRate();

/* ------------------------------------------------------------- indexeddb --- */
let _db = null;
function openDB() {
  if (_db) return Promise.resolve(_db);
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('nova-files-v1', 2);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('blobs')) db.createObjectStore('blobs', { keyPath: 'id' });
      // Small key/value bucket: device library snapshot and other data that must not eat the localStorage quota.
      if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv', { keyPath: 'id' });
    };
    req.onsuccess = () => { _db = req.result; resolve(_db); };
    req.onerror = () => reject(req.error);
  });
}
async function idbKvGet(id) {
  try {
    const db = await openDB();
    const row = await idbReq(db.transaction('kv', 'readonly').objectStore('kv').get(id));
    return row ? row.value : null;
  } catch (e) { return null; }
}
async function idbKvPut(id, value) {
  try {
    const db = await openDB();
    await new Promise((resolve, reject) => {
      const tx = db.transaction('kv', 'readwrite');
      tx.objectStore('kv').put({ id, value });
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
    });
    return true;
  } catch (e) { return false; }
}
function idbReq(req) {
  return new Promise((resolve, reject) => { req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error); });
}
async function idbAllMeta() {
  try { const db = await openDB(); return await idbReq(db.transaction('meta', 'readonly').objectStore('meta').getAll()); }
  catch (e) { return []; }
}
async function idbGetBlob(id) {
  try { const db = await openDB(); const row = await idbReq(db.transaction('blobs', 'readonly').objectStore('blobs').get(id)); return row ? row.blob : null; }
  catch (e) { return null; }
}
async function idbPutFile(meta, blob) {
  const db = await openDB();
  await new Promise((resolve, reject) => {
    const tx = db.transaction(['meta', 'blobs'], 'readwrite');
    tx.objectStore('meta').put(meta);
    tx.objectStore('blobs').put({ id: meta.id, blob });
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
  });
}
async function idbDeleteFile(id) {
  try {
    const db = await openDB();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(['meta', 'blobs'], 'readwrite');
      tx.objectStore('meta').delete(id);
      tx.objectStore('blobs').delete(id);
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
    });
    return true;
  } catch (e) { return false; }
}
async function storageInfo() {
  try {
    const est = await navigator.storage.estimate();
    return { usage: est.usage || 0, quota: est.quota || 0 };
  } catch (e) { return { usage: 0, quota: 0 }; }
}

/* ------------------------------------------------------------------ tags --- */
function decodeId3Text(bytes, enc) {
  try {
    if (enc === 1 || enc === 2) {
      // UTF-16 with or without BOM: honour both byte orders, default LE for enc=1 and BE for enc=2.
      let little = enc === 1;
      let start = 0;
      if (bytes.length >= 2 && bytes[0] === 0xFF && bytes[1] === 0xFE) { little = true; start = 2; }
      else if (bytes.length >= 2 && bytes[0] === 0xFE && bytes[1] === 0xFF) { little = false; start = 2; }
      let out = '';
      for (let i = start; i + 1 < bytes.length; i += 2) {
        const c = little ? (bytes[i] | (bytes[i + 1] << 8)) : ((bytes[i] << 8) | bytes[i + 1]);
        if (!c) break;
        out += String.fromCharCode(c);
      }
      return out;
    }
    const text = enc === 3
      ? new TextDecoder('utf-8').decode(bytes)
      : new TextDecoder('windows-1256').decode(bytes);
    return text.replace(/\0+$/g, '');
  } catch (e) { return ''; }
}

async function readId3(file) {
  const out = { title: '', artist: '', album: '', art: null };
  try {
    const buf = await file.slice(0, 1536 * 1024).arrayBuffer();
    const b = new Uint8Array(buf);
    if (b.length < 10 || b[0] !== 0x49 || b[1] !== 0x44 || b[2] !== 0x33) return out;
    const ver = b[3];
    const size = ((b[6] & 0x7f) << 21) | ((b[7] & 0x7f) << 14) | ((b[8] & 0x7f) << 7) | (b[9] & 0x7f);
    let off = 10;
    const end = Math.min(b.length, 10 + size);
    while (off + 10 <= end) {
      const id = String.fromCharCode(b[off], b[off + 1], b[off + 2], b[off + 3]);
      if (!/^[A-Z0-9]{4}$/.test(id)) break;
      let fsize, hdr = 10;
      if (ver === 4) fsize = ((b[off + 4] & 0x7f) << 21) | ((b[off + 5] & 0x7f) << 14) | ((b[off + 6] & 0x7f) << 7) | (b[off + 7] & 0x7f);
      else fsize = (b[off + 4] << 24) | (b[off + 5] << 16) | (b[off + 6] << 8) | b[off + 7];
      if (fsize <= 0 || off + hdr + fsize > b.length) break;
      const data = b.subarray(off + hdr, off + hdr + fsize);
      if (id === 'TIT2') out.title = decodeId3Text(data.subarray(1), data[0]);
      else if (id === 'TPE1') out.artist = decodeId3Text(data.subarray(1), data[0]);
      else if (id === 'TALB') out.album = decodeId3Text(data.subarray(1), data[0]);
      else if (id === 'APIC' && data.length > 8) {
        const enc = data[0];
        let p = 1;
        let mime = '';
        while (p < data.length && data[p]) { mime += String.fromCharCode(data[p]); p++; }
        p++; // end of the mime string
        // Description is Latin-1/UTF-8 (1-byte terminator) or UTF-16 (2-byte terminator).
        if (enc === 1 || enc === 2) {
          while (p + 1 < data.length && !(data[p] === 0 && data[p + 1] === 0)) p += 2;
          p += 2;
        } else {
          while (p < data.length && data[p]) p++;
          p++;
        }
        if (p < data.length && /^image\//i.test(mime)) {
          out.art = new Blob([data.subarray(p)], { type: mime.split(';')[0] });
        }
      }
      off += hdr + fsize;
    }
  } catch (e) {}
  return out;
}

async function shrinkArt(blob) {
  if (!blob) return null;
  try {
    const bmp = await createImageBitmap(blob);
    const size = 128;
    const scale = Math.min(size / bmp.width, size / bmp.height, 1);
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(bmp.width * scale));
    c.height = Math.max(1, Math.round(bmp.height * scale));
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    bmp.close && bmp.close();
    return c.toDataURL('image/jpeg', 0.72);
  } catch (e) {
    return null;
  }
}

function probeDuration(file) {
  return new Promise(resolve => {
    const a = new Audio();
    const u = URL.createObjectURL(file);
    let done = false;
    const finish = v => { if (done) return; done = true; URL.revokeObjectURL(u); a.removeAttribute('src'); resolve(v); };
    a.preload = 'metadata';
    a.onloadedmetadata = () => finish(isFinite(a.duration) ? a.duration : 0);
    a.onerror = () => finish(0);
    setTimeout(() => finish(0), 3000);
    a.src = u;
  });
}

/* --------------------------------------------------------------- library --- */
let LIB = [];
const MAP = new Map();

function addItem(it) {
  if (!it || !it.key) return false;
  if (MAP.has(it.key)) return false;
  MAP.set(it.key, it);
  LIB.push(it);
  return true;
}
function removeFromMap(key) {
  MAP.delete(key);
  LIB = LIB.filter(it => it.key !== key);
}

function localItemFromMeta(m) {
  return {
    type: 'local', key: m.key || ('local:' + m.fileName + '|' + m.size + '|' + m.lastModified),
    dbKey: m.id, name: m.title || m.name || fileBase(m.fileName || ''),
    artist: m.artist || '', album: m.album || '', dur: Number(m.dur) || 0,
    rawDur: Number(m.dur) || 0, art: m.art || null, size: m.size || 0,
    lastModified: m.lastModified || 0, addedAt: Number(m.addedAt) || Number(m.lastModified) || 0,
    folder: m.folder || '', fileName: m.fileName || '', mime: m.mime || ''
  };
}

async function loadLocalLibrary() {
  const metas = await idbAllMeta();
  for (const m of metas) addItem(localItemFromMeta(m));
}

const IMPORT = { active: false, cancel: false };

async function importAudioFiles(files, folderLabel) {
  const list = Array.from(files || []).filter(isAudioFile);
  if (!list.length) { toast('فایل صوتی معتبری پیدا نشد'); return; }
  if (IMPORT.active) { toast('یک افزودن فایل دیگر در حال اجراست؛ کمی صبر کن'); return; }
  IMPORT.active = true;
  IMPORT.cancel = false;
  let added = 0, skipped = 0, failed = 0, done = 0;
  const box = $('toasts');
  let statusEl = null;
  if (box) {
    statusEl = document.createElement('div');
    statusEl.className = 'toast toast--progress';
    statusEl.innerHTML = '<span class="toast__text"></span><button class="toast__cancel" type="button">لغو</button>';
    statusEl.querySelector('.toast__cancel').addEventListener('click', () => {
      IMPORT.cancel = true;
      const t = statusEl.querySelector('.toast__text');
      if (t) t.textContent = 'در حال لغو…';
    });
    box.appendChild(statusEl);
  }
  const setStatus = () => {
    const t = statusEl && statusEl.querySelector('.toast__text');
    if (t) t.textContent = 'افزودن ' + fa(done) + ' از ' + fa(list.length) + ' فایل…';
  };
  setStatus();
  if (navigator.storage && navigator.storage.persist) { try { await navigator.storage.persist(); } catch (e) {} }
  const pending = list.slice();
  const worker = async () => {
    while (pending.length && !IMPORT.cancel) {
      const f = pending.shift();
      const base = fileBase(f.name);
      const key = 'local:' + base + '|' + f.size + '|' + (f.lastModified || 0);
      if (MAP.has(key)) { skipped++; done++; setStatus(); continue; }
      try {
        const tags = await readId3(f);
        const dur = await probeDuration(f);
        const art = tags.art ? await shrinkArt(tags.art) : null;
        const meta = {
          id: uid(), key, fileName: f.name, name: tags.title || base,
          title: tags.title || base, artist: tags.artist || '', album: tags.album || '',
          size: f.size, lastModified: f.lastModified || 0, addedAt: Date.now(),
          mime: f.type || '', dur: dur || 0, art,
          folder: dirname(f.webkitRelativePath || '') || folderLabel || 'فایلهای من'
        };
        await idbPutFile(meta, f);
        const it = localItemFromMeta(meta);
        it.file = f;
        addItem(it);
        added++;
      } catch (e) { failed++; }
      done++;
      setStatus();
      if (done % 15 === 0) render();
    }
  };
  try {
    await Promise.all([worker(), worker(), worker()]);
  } finally {
    IMPORT.active = false;
    if (statusEl) statusEl.remove();
    saveStore();
    render();
  }
  const parts = [];
  if (added) parts.push(fa(added) + ' فایل اضافه شد');
  if (skipped) parts.push(fa(skipped) + ' تکراری');
  if (failed) parts.push(fa(failed) + ' خطا');
  if (IMPORT.cancel) parts.push('لغو شد');
  toast(parts.join(' · ') || 'فایلی اضافه نشد');
}

async function ensureLocalBlob(it) {
  if (!it || it.type !== 'local' || it.file) return it && it.file;
  const blob = await idbGetBlob(it.dbKey);
  if (!blob) return null;
  it.file = blob;
  return blob;
}


function deviceItemFrom(t) {
  const uri = MEDIA_BASE + '/media/' + t.id;
  const path = t.path || '';
  return {
    type: 'device', key: 'device:' + uri, uri, mediaId: t.id,
    name: t.title || 'بدون نام', artist: t.artist || '', album: t.album || '',
    albumId: Number(t.albumId) || 0, path, folder: t.folder || dirname(path) || 'حافظه گوشی',
    art: Number(t.albumId) ? MEDIA_BASE + '/art/' + t.albumId : null,
    rawDur: Number(t.duration) || 0, dur: Number(t.duration) || 0,
    addedAt: Number(t.addedAt) || 0
  };
}

function addDeviceItems(arr, opts) {
  opts = opts || {};
  const hidden = new Set(STORE.hidden || []);
  const existing = new Map(LIB.filter(it => it.type === 'device').map(it => [it.key, it]));
  const next = [];
  for (const t of (Array.isArray(arr) ? arr : [])) {
    if (!t || !t.id) continue;
    const key = 'device:' + MEDIA_BASE + '/media/' + t.id;
    if (hidden.has(key)) continue;
    let it = existing.get(key);
    if (!it) it = deviceItemFrom(t);
    else {
      it.name = t.title || 'بدون نام';
      it.artist = t.artist || '';
      it.album = t.album || '';
      it.albumId = Number(t.albumId) || 0;
      it.path = t.path || '';
      it.folder = t.folder || dirname(t.path || '') || 'حافظه گوشی';
      it.art = Number(t.albumId) ? MEDIA_BASE + '/art/' + t.albumId : null;
      it.rawDur = Number(t.duration) || it.rawDur || 0;
      it.dur = it.rawDur;
      it.addedAt = Number(t.addedAt) || it.addedAt || 0;
    }
    next.push(it);
  }
  const nextKeys = new Set(next.map(it => it.key));
  for (const it of existing.values()) if (!nextKeys.has(it.key)) removeFromMap(it.key);
  if (opts.persist !== false && Array.isArray(arr) && arr.length) {
    // اسکن کامل: کلیدهای «پنهان» که دیگر روی گوشی نیستند هم پاک می‌شوند
    const scanned = new Set((Array.isArray(arr) ? arr : []).filter(t => t && t.id).map(t => 'device:' + MEDIA_BASE + '/media/' + t.id));
    const keptHidden = (STORE.hidden || []).filter(k => !k.startsWith('device:') || scanned.has(k) || nextKeys.has(k));
    if (keptHidden.length !== (STORE.hidden || []).length) STORE.hidden = keptHidden;
  }
  for (const it of next) addItem(it);
  if (opts.persist !== false) {
    const rows = (Array.isArray(arr) ? arr : []).slice(0, 20000).map(t => ({
      id: t.id, title: t.title || '', artist: t.artist || '', album: t.album || '',
      albumId: Number(t.albumId) || 0, duration: Number(t.duration) || 0,
      path: t.path || '', folder: t.folder || '', addedAt: Number(t.addedAt) || 0
    }));
    // Snapshot lives in IndexedDB: a 20k-track library would otherwise eat the localStorage quota.
    idbKvPut(DEVICE_CACHE_ID, rows).catch(() => {});
  }
  saveStore();
  if (opts.rerender !== false) render();
}

async function loadDeviceCache() {
  let arr = null;
  try { arr = await idbKvGet(DEVICE_CACHE_ID); } catch (e) { arr = null; }
  if (!Array.isArray(arr) || !arr.length) {
    // One-time migration from the old localStorage cache (frees 1–2 MB of quota).
    try {
      const legacy = JSON.parse(localStorage.getItem(DEVICE_KEY) || '[]');
      if (Array.isArray(legacy) && legacy.length) { arr = legacy; idbKvPut(DEVICE_CACHE_ID, legacy).catch(() => {}); }
    } catch (e) {}
    try { localStorage.removeItem(DEVICE_KEY); } catch (e) {}
  }
  if (Array.isArray(arr) && arr.length) addDeviceItems(arr, { persist: false, rerender: false });
}

function scanDeviceLibrary(silent) {
  if (!hasBridge('requestLibraryRefresh') && !hasBridge('getAudioLibrary')) {
    if (!silent) toast('کتابخانهٔ گوشی فقط در اپ اندروید است');
    return;
  }
  try {
    if (hasBridge('hasAudioPermission') && !AndroidBridge.hasAudioPermission()) {
      AndroidBridge.requestAudioPermission();
      return;
    }
    if (hasBridge('requestLibraryRefresh')) {
      if (!silent) toast('در حال خواندن کتابخانهٔ گوشی…');
      AndroidBridge.requestLibraryRefresh();
      return;
    }
    const arr = JSON.parse(AndroidBridge.getAudioLibrary() || '[]');
    addDeviceItems(arr);
    if (!silent) toast(arr.length ? fa(arr.length) + ' آهنگ از گوشی خوانده شد' : 'آهنگی در گوشی پیدا نشد');
  } catch (e) { if (!silent) toast('خواندن کتابخانهٔ گوشی ممکن نشد'); }
}

/* ----------------------------------------------------------------- utils --- */
function itemSub(it) {
  if (!it) return '';
  if (it.type === 'device') return it.artist || 'آهنگ گوشی';
  if (it.type === 'imported') return 'فایل باز‌شده از سیستم';
  return it.artist || 'فایل شما';
}
function artOf(it) {
  if (!it) return null;
  if (it.art) return it.art;
  return null;
}
function artHTML(it, cls, alt) {
  const a = artOf(it);
  return a
    ? `<img class="${cls || ''}" src="${esc(a)}" alt="${esc(alt || '')}" loading="lazy" data-art-fallback="disc">`
    : `<span class="${cls || ''} art-fallback" aria-hidden="true">${icon('disc')}</span>`;
}
function albumKeyOf(it) { return encodeURIComponent((it.album || 'بدون آلبوم') + '|' + (it.artist || 'بدون خواننده')); }
function albumNameOf(key) {
  try { const [a] = decodeURIComponent(key).split('|'); return a || 'بدون آلبوم'; } catch (e) { return 'بدون آلبوم'; }
}
function playlistMosaic(pl) {
  const arts = (pl.keys || []).map(k => artOf(MAP.get(k))).filter(Boolean).slice(0, 4);
  if (!arts.length) return `<span class="art-fallback">${icon('playlist')}</span>`;
  return `<span class="mosaic">${arts.map(a => `<img src="${esc(a)}" alt="" data-art-fallback="hide">`).join('')}</span>`;
}
function playlistDur(pl) {
  return (pl.keys || []).reduce((sum, k) => sum + itemContentDur(MAP.get(k)), 0);
}
function libraryItems() {
  const hidden = new Set(STORE.hidden || []);
  return LIB.filter(it => !hidden.has(it.key));
}
function sortItems(list) {
  const sort = STORE.ui.sort || 'title';
  const dir = STORE.ui.sortDir === -1 ? -1 : 1;
  const arr = list.slice();
  const text = (a, b) => String(a || '').localeCompare(String(b || ''), 'fa', { numeric: true, sensitivity: 'base' });
  const stat = (it, field) => Number((STORE.stats[it.key] || {})[field]) || 0;
  const cmp = (a, b) => {
    let d = 0;
    if (sort === 'title') d = text(a.name, b.name);
    else if (sort === 'artist') d = text(a.artist, b.artist) || text(a.name, b.name);
    else if (sort === 'album') d = text(a.album, b.album) || text(a.name, b.name);
    else if (sort === 'folder') d = text(a.folder, b.folder) || text(a.name, b.name);
    else if (sort === 'duration') d = itemContentDur(a) - itemContentDur(b);
    else if (sort === 'recent') d = stat(a, 'last') - stat(b, 'last');
    else if (sort === 'plays') d = stat(a, 'plays') - stat(b, 'plays');
    else if (sort === 'added') d = (Number(a.addedAt) || 0) - (Number(b.addedAt) || 0);
    if (!d) d = text(a.name, b.name);
    return d * dir;
  };
  arr.sort(cmp);
  return arr;
}
function missingPlaylistKeys(pl) { return (pl.keys || []).filter(k => !MAP.has(k)); }
function allMissingKeys() {
  const set = new Set();
  for (const p of STORE.playlists) for (const k of missingPlaylistKeys(p)) set.add(k);
  return [...set];
}
