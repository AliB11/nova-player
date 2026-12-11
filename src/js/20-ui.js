/* ============================================================================
   Nova Player 2.0 — shell, router, player UI, dialogs, visualizer
   ============================================================================ */

let route = { name: 'home', args: [], query: new URLSearchParams(''), raw: '' };
let currentCleanup = null;
const UI = {
  selection: new Set(), selectMode: false, editPlaylist: false,
  seekDragging: false, seekPreview: 0, contextKeys: [], contextLabel: 'کتابخانه',
  after: null, vizPreset: 'orbit', m3uMode: false
};

function toast(msg) {
  const box = $('toasts');
  if (!box) return;
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  box.appendChild(el);
  setTimeout(() => el.remove(), 3200);
}

function hasBridge(name) { return typeof AndroidBridge !== 'undefined' && typeof AndroidBridge[name] === 'function'; }
function bridgeCall(name) {
  if (!hasBridge(name)) return undefined;
  try { return AndroidBridge[name].apply(AndroidBridge, Array.prototype.slice.call(arguments, 1)); }
  catch (e) { return undefined; }
}

function applyTheme() {
  const t = STORE.settings.theme === 'system'
    ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
    : (STORE.settings.theme === 'light' ? 'light' : 'dark');
  document.documentElement.dataset.theme = t;
  const meta = document.querySelector('meta[name=theme-color]');
  if (meta) meta.setAttribute('content', t === 'light' ? '#f4f5f7' : '#0b0d12');
  const use = document.querySelector('#themeBtn use');
  if (use) use.setAttribute('href', t === 'dark' ? '#i-moon' : '#i-sun');
}
function setTheme(t) { STORE.settings.theme = t; saveStore(); applyTheme(); if (route.name === 'settings') render(); }

function parseRoute() {
  const raw = location.hash.replace(/^#\/?/, '');
  const [path, qs] = raw.split('?');
  const parts = path.split('/').filter(Boolean).map(p => { try { return decodeURIComponent(p); } catch (e) { return p; } });
  return { name: parts[0] || 'home', args: parts.slice(1), query: new URLSearchParams(qs || ''), raw };
}
function navigate(path, replace) {
  const h = '#/' + String(path).replace(/^#?\/?/, '');
  if (replace) history.replaceState(null, '', h);
  else location.hash = h;
  if (location.hash === h && !replace) render();
}

const TITLES = {
  home: 'خانه', library: 'کتابخانه', album: 'آلبوم', artist: 'خواننده', folder: 'پوشه',
  playlists: 'پلی‌لیست‌ها', playlist: 'پلی‌لیست', files: 'فایل‌ها', search: 'جستجو',
  now: 'در حال پخش', queue: 'صف پخش', settings: 'تنظیمات', lyrics: 'متن ترانه', visuals: 'تماشا'
};

function updateNav() {
  const map = { home: 'home', library: 'library', album: 'library', artist: 'library', folder: 'library', playlists: 'playlists', playlist: 'playlists', files: 'files', settings: 'settings' };
  const active = map[route.name] || '';
  document.querySelectorAll('[data-nav]').forEach(a => a.classList.toggle('is-active', a.dataset.nav === active));
}

function renderSidebarPlaylists() {
  const box = $('sidePlaylists');
  if (!box) return;
  if (!STORE.playlists.length) { box.innerHTML = `<div class="sidebar__label">پلی‌لیست‌های شما</div><div class="sidebar__label">هنوز پلی‌لیستی نیست</div>`; return; }
  box.innerHTML = `<div class="sidebar__label">پلی‌لیست‌های شما</div>` + STORE.playlists.slice(0, 6).map(p => `
    <a class="nav-item" href="#/playlist/${encodeURIComponent(p.id)}">${icon('disc')}<span>${esc(p.name)}</span><span class="nav-item__count">${fa(p.keys.length)}</span></a>`).join('');
}

function render() {
  const next = parseRoute();
  const changed = next.name !== route.name || next.args.join('/') !== route.args.join('/') || next.raw !== route.raw;
  route = next;
  if (currentCleanup) { try { currentCleanup(); } catch (e) {} currentCleanup = null; }
  UI.seekDragging = false;
  if (changed) {
    UI.selectMode = false;
    UI.selection.clear();
    UI.currentPlaylistId = null;
    if (route.name !== 'playlist') UI.editPlaylist = false;
  }
  const immersive = route.name === 'now' || route.name === 'visuals';
  $('appShell').classList.toggle('is-immersive', immersive);
  updateNav();
  renderSidebarPlaylists();
  UI.contextKeys = []; UI.contextLabel = 'کتابخانه'; UI.after = null;
  UI.currentPlaylistId = null;
  let html = '';
  switch (route.name) {
    case 'home': html = pageHome(); break;
    case 'library': html = pageLibrary(route.args[0] || STORE.ui.libraryTab || 'songs'); break;
    case 'album': html = pageAlbum(route.args[0] || ''); break;
    case 'artist': html = pageArtist(route.args[0] || ''); break;
    case 'folder': html = pageFolder(route.args[0] || ''); break;
    case 'playlists': html = pagePlaylists(); break;
    case 'playlist': html = pagePlaylist(route.args[0] || ''); break;
    case 'files': html = pageFiles(); break;
    case 'search': html = pageSearch(route.query.get('q') || ''); break;
    case 'now': html = pageNow(); break;
    case 'queue': html = pageQueue(); break;
    case 'settings': html = pageSettings(); break;
    case 'lyrics': html = pageLyrics(); break;
    case 'visuals': html = pageVisuals(); break;
    default: html = pageHome();
  }
  const view = $('view');
  const narrow = route.name === 'now' || route.name === 'lyrics';
  view.innerHTML = `<div class="page${narrow ? ' page--narrow' : ''}">${html}</div>`;
  updatePlayerUI();
  updateMediaSession();
  const after = UI.after; UI.after = null;
  if (after) { try { after(); } catch (e) {} }
  if (changed) view.focus({ preventScroll: true });
  document.title = (TITLES[route.name] || 'نُوا') + ' — نُوا پلیر';
}

function updatePlayerUI() {
  const it = PLAYER.item();
  const has = !!it;
  const pArt = $('pArt');
  if (pArt) pArt.innerHTML = it ? artHTML(it, 'cover') : `<span class="art-fallback">${icon('disc')}</span>`;
  $('pTitle').textContent = it ? it.name : 'چیزی انتخاب نشده';
  $('pMeta').textContent = it ? (it.artist || '') + (it.album ? ' · ' + it.album : '') : 'کتابخانه‌ات را باز کن';
  $('pFav').classList.toggle('is-favorite', it ? STORE.favorites.includes(it.key) : false);
  $('pFav').disabled = !has;
  const playIcon = PLAYER.playing ? 'pause' : 'play';
  $('pPlay').innerHTML = `<svg class="icon icon--solid" viewBox="0 0 24 24"><use href="#i-${playIcon}"/></svg>`;
  $('pPlayMobile').innerHTML = `<svg class="icon icon--solid" viewBox="0 0 24 24"><use href="#i-${playIcon}"/></svg>`;
  const pPlay = $('pPlay'), pMob = $('pPlayMobile');
  pPlay.disabled = !has; pMob.disabled = !has;
  $('pShuffle').classList.toggle('is-active', !!STORE.shuffle);
  $('pRepeat').classList.toggle('is-active', STORE.repeat !== 0);
  $('pRepeat').setAttribute('aria-label', 'تکرار: ' + ['خاموش', 'همه', 'یکی'][STORE.repeat]);
  $('pMute').classList.toggle('is-muted', !!STORE.muted);
  const vol = $('pVol'); if (vol) vol.value = STORE.volume;
  const d = PLAYER.dur(), p = PLAYER.pos();
  const seek = $('pSeek');
  if (!UI.seekDragging) seek.value = d > 0 ? Math.round((p / d) * 1000) : 0;
  seek.disabled = !has || d <= 0;
  seek.style.setProperty('--seek-progress', (d > 0 ? clamp(p / d, 0, 1) * 100 : 0) + '%');
  $('pCur').textContent = fmt(UI.seekDragging ? UI.seekPreview : p);
  $('pDur').textContent = fmt(d);
  $('pFav').disabled = !has;
  const npSeek = $('npSeek');
  if (npSeek) {
    if (!UI.seekDragging) npSeek.value = d > 0 ? Math.round((p / d) * 1000) : 0;
    npSeek.disabled = !has || d <= 0;
    npSeek.style.setProperty('--seek-progress', (d > 0 ? clamp(p / d, 0, 1) * 100 : 0) + '%');
    $('npCur').textContent = fmt(UI.seekDragging ? UI.seekPreview : p);
    $('npDur').textContent = fmt(d);
    $('npPlay').innerHTML = icon(PLAYER.playing ? 'pause' : 'play', 'icon--solid');
    $('npFav').classList.toggle('is-favorite', it ? STORE.favorites.includes(it.key) : false);
    $('npShuffle').classList.toggle('is-active', !!STORE.shuffle);
    $('npRepeat').classList.toggle('is-active', STORE.repeat !== 0);
  }
  updateLyricsHighlight();
}

function extendContext(keys, label) { UI.contextKeys = keys; UI.contextLabel = label; }

/* ------------------------------------------------------------------ rows --- */
function rowHTML(it, opts = {}) {
  const current = PLAYER.item() && PLAYER.item().key === it.key;
  const selected = UI.selection.has(it.key);
  const check = UI.selectMode || opts.select ? `<input class="row__checkbox" type="checkbox" ${selected ? 'checked' : ''} data-select="${esc(it.key)}" aria-label="انتخاب ${esc(it.name)}">` : '';
  if (check) {
    return `<div class="row row--select ${selected ? 'is-selected' : ''} ${current ? 'is-current' : ''}" data-row="${esc(it.key)}" tabindex="0">
      ${check}
      <span class="row__art">${artHTML(it, 'cover')}</span>
      <span class="row__body"><span class="row__title">${esc(it.name)}</span><span class="row__meta">${esc(it.artist || itemSub(it))}${it.album ? ' · ' + esc(it.album) : ''}</span></span>
      <span class="row__duration machine">${it.rawDur || it.dur ? fmt(itemContentDur(it)) : '—'}</span></div>`;
  }
  return `<div class="row ${current ? 'is-current' : ''}" data-row="${esc(it.key)}" tabindex="0">
    <span class="row__art">${artHTML(it, 'cover')}</span>
    <span class="row__body"><span class="row__title">${current && PLAYER.playing ? `<span class="row__playing">${icon('volume')}</span> ` : ''}${esc(it.name)}</span><span class="row__meta">${esc(it.artist || itemSub(it))}${it.album ? ' · ' + esc(it.album) : ''}</span></span>
    <button class="icon-btn" type="button" data-menu="${esc(it.key)}" aria-label="گزینه‌های ${esc(it.name)}">${icon('more')}</button>
    <span class="row__duration machine">${it.rawDur || it.dur ? fmt(itemContentDur(it)) : '—'}</span></div>`;
}
function albumCard(item, opts = {}) {
  const key = albumKeyOf(item);
  const artist = item.artist || 'بدون خواننده';
  return `<a class="album-card" href="#/album/${key}" data-link>
    <span class="album-card__art ${opts.round ? 'artist-art' : ''}">${artHTML(item, 'cover')}</span>
    <span class="album-card__title">${esc(item.album || item.name)}</span>
    <span class="album-card__meta">${esc(artist)}${opts.count ? ' · ' + fa(opts.count) + ' آهنگ' : ''}</span></a>`;
}
function playlistCard(p) {
  return `<a class="album-card" href="#/playlist/${encodeURIComponent(p.id)}" data-link>
    <span class="album-card__art">${playlistMosaic(p)}</span>
    <span class="album-card__title">${esc(p.name)}</span>
    <span class="album-card__meta">${fa(p.keys.length)} آهنگ · ${fmt(playlistDur(p))}</span></a>`;
}
function emptyHTML(title, text, actions = '') {
  return `<div class="empty">${icon('disc')}<div class="empty__title">${esc(title)}</div><p class="empty__text">${esc(text)}</p>${actions ? `<div class="empty__actions">${actions}</div>` : ''}</div>`;
}

/* ---------------------------------------------------------------- dialogs --- */
function closeDialog() { const d = $('modal'); if (d && d.open) d.close(); }
function openDialog(title, body, actions = '', opts = {}) {
  const d = $('modal');
  d.innerHTML = `<div class="dialog-card"><div class="dialog-card__head"><div class="dialog-card__title">${esc(title)}</div><button class="icon-btn" type="button" data-close aria-label="بستن">${icon('close')}</button></div><div class="dialog-card__body">${body}</div>${actions ? `<div class="dialog-card__actions">${actions}</div>` : ''}</div>`;
  if (!d.open) d.showModal();
  d.dataset.static = opts.static ? '1' : '';
  return d;
}
function confirmDialog(title, text, label, onYes, danger = true) {
  openDialog(title, `<p class="secondary">${esc(text)}</p>`, `<button class="btn btn--secondary" type="button" data-close>انصراف</button><button class="btn ${danger ? 'btn--danger' : 'btn--primary'}" type="button" id="dlgYes">${esc(label)}</button>`);
  $('dlgYes').addEventListener('click', () => { closeDialog(); onYes(); });
}
function promptDialog(title, label, value, labelOk, onOk) {
  openDialog(title, `<label class="field"><span class="field__label">${esc(label)}</span><input class="input" id="dlgInput" value="${esc(value || '')}" maxlength="60" autocomplete="off"></label>`, `<button class="btn btn--secondary" type="button" data-close>انصراف</button><button class="btn btn--primary" type="button" id="dlgOk">${esc(labelOk || 'ذخیره')}</button>`);
  const inp = $('dlgInput');
  setTimeout(() => { inp.focus(); inp.select(); }, 30);
  inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); $('dlgOk').click(); } });
  $('dlgOk').addEventListener('click', () => { const v = inp.value.trim(); if (!v) return; closeDialog(); onOk(v); });
}
function createPlaylist(onDone) {
  promptDialog('پلی‌لیست جدید', 'نام پلی‌لیست', '', 'ساخت', name => {
    const p = { id: 'pl' + Date.now().toString(36), name, keys: [], createdAt: Date.now(), updatedAt: Date.now() };
    STORE.playlists.push(p); saveStore(); renderSidebarPlaylists(); render();
    toast('پلی‌لیست «' + name + '» ساخته شد');
    if (onDone) onDone(p);
  });
}
function playlistPicker(key) {
  const body = STORE.playlists.length
    ? `<div class="menu">${STORE.playlists.map(p => `<button class="menu__item" type="button" data-add-pl="${esc(p.id)}" data-add-key="${esc(key)}">${icon('playlist')}${esc(p.name)}<span class="nav-item__count">${fa(p.keys.length)}</span></button>`).join('')}</div>`
    : `<p class="meta muted">هنوز پلی‌لیستی نساخته‌ای.</p>`;
  openDialog('افزودن به پلی‌لیست', body, `<button class="btn btn--secondary" type="button" data-new-pl>پلی‌لیست جدید</button><button class="btn btn--secondary" type="button" data-close>بستن</button>`);
  const d = $('modal');
  d.querySelectorAll('[data-add-pl]').forEach(b => b.addEventListener('click', () => {
    const p = STORE.playlists.find(x => x.id === b.dataset.addPl);
    if (!p) return;
    if (p.keys.includes(key)) { toast('این آهنگ قبلاً در پلی‌لیست است'); return; }
    p.keys.push(key); p.updatedAt = Date.now(); saveStore(); closeDialog(); toast('به «' + p.name + '» اضافه شد'); render();
  }));
  const nb = d.querySelector('[data-new-pl]');
  if (nb) nb.addEventListener('click', () => createPlaylist(p => {
    p.keys.push(key); p.updatedAt = Date.now(); saveStore(); closeDialog(); render();
  }));
}
function trackActions(key, playlistId) {
  const it = MAP.get(key);
  if (!it) return;
  const fav = STORE.favorites.includes(key);
  const inPl = playlistId ? STORE.playlists.find(p => p.id === playlistId) : null;
  const body = `<div class="menu">
    <button class="menu__item" type="button" data-act="play">${icon('play')}پخش</button>
    <button class="menu__item" type="button" data-act="next">${icon('queue')}پخش بعدی</button>
    <button class="menu__item" type="button" data-act="queue">${icon('plus')}افزودن به صف</button>
    <button class="menu__item" type="button" data-act="fav">${icon('heart')}${fav ? 'حذف از علاقه‌مندی‌ها' : 'افزودن به علاقه‌مندی‌ها'}</button>
    <div class="menu__sep"></div>
    <button class="menu__item" type="button" data-act="addpl">${icon('playlist')}افزودن به پلی‌لیست</button>
    ${inPl ? `<button class="menu__item" type="button" data-act="unpl">${icon('close')}حذف از این پلی‌لیست</button>` : ''}
    ${it.type === 'local' || it.type === 'device' ? `<div class="menu__sep"></div><button class="menu__item menu__item--danger" type="button" data-act="remove">${icon('trash')}${it.type === 'device' ? 'پنهان کردن از کتابخانه' : 'حذف از کتابخانه'}</button>` : ''}
  </div>`;
  const d = openDialog(it.name, body, `<button class="btn btn--secondary" type="button" data-close>بستن</button>`);
  d.querySelectorAll('[data-act]').forEach(b => b.addEventListener('click', () => {
    const act = b.dataset.act;
    closeDialog();
    if (act === 'play') {
      const keys = UI.contextKeys.length ? UI.contextKeys : [key];
      PLAYER.playKeys(keys, key, UI.contextLabel);
    } else if (act === 'next') PLAYER.playNext([key]);
    else if (act === 'queue') PLAYER.queueAdd([key]);
    else if (act === 'fav') { const i = STORE.favorites.indexOf(key); if (i >= 0) STORE.favorites.splice(i, 1); else STORE.favorites.push(key); saveStore(); updatePlayerUI(); render(); }
    else if (act === 'addpl') playlistPicker(key);
    else if (act === 'unpl' && inPl) { inPl.keys = inPl.keys.filter(k => k !== key); inPl.updatedAt = Date.now(); saveStore(); render(); toast('از پلی‌لیست حذف شد'); }
    else if (act === 'remove') removeFromLibrary([key]);
  }));
}

/* -------------------------------------------------------------- selection --- */
function selectionBar() {
  if (!UI.selectMode) return '';
  const n = UI.selection.size;
  return `<div class="surface" style="padding:var(--space-3) var(--space-4);margin-block-end:var(--space-4)">
    <div class="inline inline--between"><span class="chip chip--accent">${fa(n)} انتخاب</span>
    <div class="inline">
      <button class="btn btn--secondary" type="button" data-bulk="play" ${n ? '' : 'disabled'}>${icon('play')}پخش</button>
      <button class="btn btn--secondary" type="button" data-bulk="queue" ${n ? '' : 'disabled'}>${icon('queue')}افزودن به صف</button>
      <button class="btn btn--secondary" type="button" data-bulk="fav" ${n ? '' : 'disabled'}>${icon('heart')}علاقه‌مندی</button>
      <button class="btn btn--danger" type="button" data-bulk="remove" ${n ? '' : 'disabled'}>${icon('trash')}حذف از کتابخانه</button>
      <button class="btn btn--secondary" type="button" data-bulk="cancel">انصراف</button>
    </div></div></div>`;
}
function toggleSelection(key) {
  if (UI.selection.has(key)) UI.selection.delete(key); else UI.selection.add(key);
  render();
}
function removeFromLibrary(keys) {
  const list = keys.slice();
  for (const k of list) {
    const it = MAP.get(k);
    if (!it) continue;
    if (it.type === 'device') {
      if (!STORE.hidden.includes(k)) STORE.hidden.push(k);
    } else if (it.type === 'local') {
      deleteLocalItem(it);
    }
    STORE.favorites = STORE.favorites.filter(x => x !== k);
    for (const p of STORE.playlists) p.keys = p.keys.filter(x => x !== k);
  }
  const curKey = PLAYER.item() ? PLAYER.item().key : '';
  PLAYER.queue = PLAYER.queue.filter(k => !list.includes(k));
  if (list.includes(curKey)) {
    if (PLAYER.queue.length) { PLAYER.qIndex = clamp(PLAYER.qIndex, 0, PLAYER.queue.length - 1); PLAYER.playCurrent(); }
    else PLAYER.pause();
  }
  saveStore(); UI.selection.clear(); render();
  toast(fa(list.length) + ' آهنگ از کتابخانه حذف شد');
}

/* ---------------------------------------------------------------- player --- */
function setupPlayer() {
  $('pPlay').addEventListener('click', () => PLAYER.toggle());
  $('pPlayMobile').addEventListener('click', () => PLAYER.toggle());
  $('pPrev').addEventListener('click', () => PLAYER.prev());
  $('pNext').addEventListener('click', () => PLAYER.next(false));
  $('pShuffle').addEventListener('click', () => PLAYER.toggleShuffle());
  $('pRepeat').addEventListener('click', () => PLAYER.cycleRepeat());
  $('pFav').addEventListener('click', () => PLAYER.favorite());
  $('pMute').addEventListener('click', toggleMute);
  const pVol = $('pVol');
  if (pVol) pVol.addEventListener('input', () => { STORE.volume = Number(pVol.value); STORE.muted = false; saveStore(); AE.init(); AE.setVol(STORE.volume); updatePlayerUI(); });
  $('pArt').addEventListener('click', () => navigate('now'));
  $('pTitle').addEventListener('click', () => navigate('now'));
  $('pQueue').addEventListener('click', () => navigate('queue'));
  $('pLyrics').addEventListener('click', () => navigate('lyrics'));
  $('pVisuals').addEventListener('click', () => navigate('visuals'));
  const seek = $('pSeek');
  seek.addEventListener('pointerdown', () => { UI.seekDragging = true; });
  seek.addEventListener('input', () => { UI.seekPreview = (Number(seek.value) / 1000) * PLAYER.dur(); $('pCur').textContent = fmt(UI.seekPreview); seek.style.setProperty('--seek-progress', (Number(seek.value) / 10) + '%'); });
  const commit = () => { const v = (Number(seek.value) / 1000) * PLAYER.dur(); UI.seekDragging = false; PLAYER.seek(v); updatePlayerUI(); };
  seek.addEventListener('change', commit);
  seek.addEventListener('pointerup', commit);
  setInterval(updatePlayerUI, 300);
}

/* -------------------------------------------------------------- visualizer --- */
function vizColors() {
  const cs = getComputedStyle(document.documentElement);
  return {
    accent: cs.getPropertyValue('--color-accent').trim() || '#e8a33d',
    info: cs.getPropertyValue('--color-info').trim() || '#8fb8ff',
    success: cs.getPropertyValue('--color-success').trim() || '#5ad39a',
    text: cs.getPropertyValue('--color-text').trim() || '#f4f6fa'
  };
}
function startCanvas(canvas, preset, mini) {
  if (!canvas) return () => {};
  const ctx = canvas.getContext('2d');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let raf = 0, W = 0, H = 0, DPR = 1, t0 = performance.now();
  const parts = [];
  const target = () => {
    const q = STORE.settings.quality || 'med';
    return q === 'low' ? 50 : q === 'med' ? 120 : 220;
  };
  function resize() {
    DPR = Math.min(2, devicePixelRatio || 1);
    const r = canvas.getBoundingClientRect();
    W = Math.max(1, r.width); H = Math.max(1, r.height);
    canvas.width = Math.floor(W * DPR); canvas.height = Math.floor(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    parts.length = 0;
    const n = mini ? Math.min(40, target() / 3) : target();
    for (let i = 0; i < n; i++) parts.push({ a: Math.random() * Math.PI * 2, r: Math.random(), sp: 0.2 + Math.random(), z: 0.3 + Math.random() });
  }
  function draw(now) {
    const t = (now - t0) / 1000;
    const b = AE.bands();
    const c = vizColors();
    ctx.clearRect(0, 0, W, H);
    if (mini) {
      const n = 28, gap = W / n;
      for (let i = 0; i < n; i++) {
        const v = 0.12 + Math.abs(Math.sin(t * 1.7 + i * 0.5)) * 0.15 + b.level * (0.5 + 0.5 * Math.sin(i * 0.7 + t * 2));
        ctx.globalAlpha = 0.35 + b.level * 0.45;
        ctx.fillStyle = i % 5 === 0 ? c.text : c.accent;
        const h = Math.max(2, v * H * 0.9);
        ctx.fillRect(i * gap + 2, H - h - 4, Math.max(2, gap - 4), h);
      }
      ctx.globalAlpha = 1;
      if (!reduce) raf = requestAnimationFrame(draw);
      return;
    }
    const cx = W / 2, cy = H / 2, R = Math.min(W, H) * 0.34;
    if (preset === 'spectrum') {
      const n = 96;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 - Math.PI / 2;
        const v = 0.08 + Math.pow(Math.abs(Math.sin(t * 1.2 + i * 0.55)), 2) * 0.18 + b.level * (0.4 + 0.6 * Math.sin(i * 0.3 + t * 2));
        const r0 = R * 0.45, r1 = r0 + Math.max(2, v * R * 1.2);
        ctx.strokeStyle = i % 4 < 2 ? c.accent : c.info;
        ctx.globalAlpha = 0.15 + v * 0.8;
        ctx.lineWidth = Math.max(1, R * 0.012);
        ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); ctx.stroke();
      }
      ctx.globalAlpha = 0.5;
      ctx.strokeStyle = c.text; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(cx, cy, R * 0.45, 0, 7); ctx.stroke();
    } else if (preset === 'dust') {
      for (const p of parts) {
        p.a += p.sp * 0.003 * (0.5 + b.level * 3 + b.beat * 2);
        const r = R * (0.3 + p.r * 1.3) * (1 + b.beat * 0.25 * p.z);
        const x = cx + Math.cos(p.a) * r, y = cy + Math.sin(p.a) * r * 0.9;
        ctx.globalAlpha = 0.15 + p.z * 0.55;
        ctx.fillStyle = p.z > 0.66 ? c.accent : (p.z > 0.33 ? c.info : c.success);
        ctx.beginPath(); ctx.arc(x, y, 1 + p.z * 2.4 * (1 + b.beat * 0.5), 0, 7); ctx.fill();
      }
      ctx.globalAlpha = 1;
    } else {
      ctx.strokeStyle = c.accent; ctx.globalAlpha = 0.35;
      for (let i = 0; i < 4; i++) {
        const rr = R * (0.35 + i * 0.2) * (1 + b.bass * 0.12 + Math.sin(t * 0.4 + i) * 0.02);
        ctx.lineWidth = 1 + (i === 0 ? b.beat * 2 : 0.4);
        ctx.beginPath(); ctx.arc(cx, cy, rr, 0, 7); ctx.stroke();
      }
      ctx.globalAlpha = 0.8;
      ctx.fillStyle = c.accent;
      ctx.beginPath(); ctx.arc(cx, cy, R * 0.12 * (1 + b.bass * 0.6), 0, 7); ctx.fill();
      ctx.globalAlpha = 1;
      for (const p of parts) {
        p.a += p.sp * 0.004 * (0.4 + b.treble * 3);
        const r = R * (0.5 + p.r * 0.9) * (1 + b.beat * 0.15);
        const x = cx + Math.cos(p.a) * r, y = cy + Math.sin(p.a) * r * 0.85;
        ctx.globalAlpha = 0.2 + p.z * 0.6;
        ctx.fillStyle = p.z > 0.6 ? c.info : c.success;
        ctx.beginPath(); ctx.arc(x, y, 0.8 + p.z * 1.8, 0, 7); ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    if (!reduce) raf = requestAnimationFrame(draw);
  }
  resize();
  const ro = new ResizeObserver(resize); ro.observe(canvas);
  if (reduce) { draw(performance.now()); }
  else raf = requestAnimationFrame(draw);
  return () => { cancelAnimationFrame(raf); ro.disconnect(); };
}

/* --------------------------------------------------------------- dialogs UI --- */
function setupDialogs() {
  const d = $('modal');
  d.addEventListener('click', e => {
    if (e.target === d && d.dataset.static !== '1') closeDialog();
    if (e.target.closest('[data-close]')) closeDialog();
  });
}
