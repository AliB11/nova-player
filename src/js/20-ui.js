/* ============================================================================
   Nova Player 2.0 — shell, router, player UI, dialogs, visualizer
   ============================================================================ */

let route = { name: 'home', args: [], query: new URLSearchParams(''), raw: '' };
let currentCleanup = null;
const UI = {
  selection: new Set(), selectMode: false, editPlaylist: false,
  seekDragging: false, seekPreview: 0, contextKeys: [], contextLabel: 'کتابخانه',
  after: null, vizPreset: 'orbit',
  deviceState: 'idle', deviceError: '', playerArtKey: '',
  searchQuery: '', searchMore: false
};

const TOAST_MAX = 3;
function toast(msg) {
  const box = $('toasts');
  if (!box) return;
  const last = box.lastElementChild;
  if (last && last.classList.contains('toast') && last.textContent === msg) return; // پیام تکراری
  const el = document.createElement('div');
  el.className = 'toast';
  el.setAttribute('role', 'status');
  el.textContent = msg;
  box.appendChild(el);
  const plain = [...box.children].filter(c => !c.classList.contains('toast--progress'));
  for (const old of plain.slice(0, Math.max(0, plain.length - TOAST_MAX))) old.remove();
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
  if (meta) {
    const bg = getComputedStyle(document.documentElement).getPropertyValue('--color-bg').trim();
    if (bg) meta.setAttribute('content', bg);
  }
  const use = document.querySelector('#themeBtn use');
  if (use) use.setAttribute('href', t === 'dark' ? '#i-moon' : '#i-sun');
}
function setTheme(t) { STORE.settings.theme = t; saveStore(); applyTheme(); if (route.name === 'settings') render(); }

function parseRoute() {
  const raw = location.hash.replace(/^#\/?/, '');
  const qi = raw.indexOf('?');
  const path = qi < 0 ? raw : raw.slice(0, qi);
  const qs = qi < 0 ? '' : raw.slice(qi + 1);
  const parts = path.split('/').filter(Boolean).map(p => { try { return decodeURIComponent(p); } catch (e) { return p; } });
  return { name: parts[0] || 'home', args: parts.slice(1), query: new URLSearchParams(qs), raw };
}
function navigate(path, replace) {
  const h = '#/' + String(path).replace(/^#?\/?/, '');
  if (location.hash === h) { render(); return; }
  if (replace) { history.replaceState(null, '', h); render(); }
  else location.hash = h;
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
  view.innerHTML = `<div class="page page--${esc(route.name)}${narrow ? ' page--narrow' : ''}">${html}</div>`;
  updatePlayerUI();
  updateMediaSession();
  const after = UI.after; UI.after = null;
  if (after) { try { after(); } catch (e) {} }
  if (changed) view.focus({ preventScroll: true });
  if (changed) {
    const main = document.querySelector('.main');
    if (main) main.scrollTop = 0;
    try { window.scrollTo(0, 0); } catch (e) {}
  }
  document.title = (TITLES[route.name] || 'نُوا') + ' — نُوا پلیر';
}

function setPlayButton(btn, playIcon) {
  if (!btn || btn.dataset.playIcon === playIcon) return;
  btn.dataset.playIcon = playIcon;
  btn.innerHTML = `<svg class="icon icon--solid" viewBox="0 0 24 24"><use href="#i-${playIcon}"/></svg>`;
}
function updatePlayerUI() {
  const it = PLAYER.item();
  const has = !!it;
  const pArt = $('pArt');
  const artKey = it ? (it.key + '|' + (it.art || '')) : '';
  if (pArt && UI.playerArtKey !== artKey) {
    pArt.innerHTML = it ? artHTML(it, 'cover') : `<span class="art-fallback">${icon('disc')}</span>`;
    UI.playerArtKey = artKey;
  }
  $('pTitle').textContent = it ? it.name : 'چیزی انتخاب نشده';
  $('pMeta').textContent = it ? (it.artist || '') + (it.album ? ' · ' + it.album : '') : 'کتابخانه‌ات را باز کن';
  $('pFav').classList.toggle('is-favorite', it ? STORE.favorites.includes(it.key) : false);
  $('pFav').disabled = !has;
  const playIcon = PLAYER.playing ? 'pause' : 'play';
  // فقط وقتی آیکون عوض شده بازنویسی می‌شود (این تابع ۳ بار در ثانیه اجرا می‌شود)
  setPlayButton($('pPlay'), playIcon);
  setPlayButton($('pPlayMobile'), playIcon);
  setPlayButton($('npPlay'), playIcon);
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
  const seekText = has && d > 0 ? `${fmt(p)} از ${fmt(d)}` : 'موقعیت پخش';
  seek.setAttribute('aria-valuetext', seekText);
  const homeProgress = $('homeProgress');
  if (homeProgress) homeProgress.style.width = (d > 0 ? clamp(p / d, 0, 1) * 100 : 0) + '%';
  $('pFav').disabled = !has;
  const npSeek = $('npSeek');
  if (npSeek) {
    if (!UI.seekDragging) npSeek.value = d > 0 ? Math.round((p / d) * 1000) : 0;
    npSeek.disabled = !has || d <= 0;
    npSeek.style.setProperty('--seek-progress', (d > 0 ? clamp(p / d, 0, 1) * 100 : 0) + '%');
    $('npCur').textContent = fmt(UI.seekDragging ? UI.seekPreview : p);
    $('npDur').textContent = fmt(d);
    npSeek.setAttribute('aria-valuetext', seekText);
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
    return `<div class="row row--select ${selected ? 'is-selected' : ''} ${current ? 'is-current' : ''}" role="group" aria-label="${esc(it.name)}${it.artist ? ' از ' + esc(it.artist) : ''}" data-row="${esc(it.key)}" tabindex="0">
      ${check}
      <span class="row__art">${artHTML(it, 'cover')}</span>
      <span class="row__body"><span class="row__title">${esc(it.name)}</span><span class="row__meta">${esc(it.artist || itemSub(it))}${it.album ? ' · ' + esc(it.album) : ''}</span></span>
      <span class="row__duration machine">${it.rawDur || it.dur ? fmt(itemContentDur(it)) : '—'}</span></div>`;
  }
  return `<div class="row ${current ? 'is-current' : ''}" role="group" aria-label="${esc(it.name)}${it.artist ? ' از ' + esc(it.artist) : ''}" data-row="${esc(it.key)}" tabindex="0">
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
function trackCard(it) {
  const current = PLAYER.item() && PLAYER.item().key === it.key;
  const playing = current && PLAYER.playing;
  return `<div class="track-card${current ? ' is-current' : ''}" data-row="${esc(it.key)}" tabindex="0" role="group" aria-label="${esc(it.name)}${it.artist ? ' از ' + esc(it.artist) : ''}">
    <div class="track-card__art">${artHTML(it, 'cover')}${playing ? `<span class="track-card__live" aria-hidden="true">${icon('volume')}</span>` : ''}<button class="icon-btn track-card__menu" type="button" data-menu="${esc(it.key)}" aria-label="گزینه‌های ${esc(it.name)}">${icon('more')}</button></div>
    <div class="track-card__body"><span class="track-card__title">${esc(it.name)}</span><span class="track-card__meta">${esc(it.artist || itemSub(it))}</span></div>
  </div>`;
}
function emptyHTML(title, text, actions = '') {
  return `<div class="empty">${icon('disc')}<div class="empty__title">${esc(title)}</div><p class="empty__text">${esc(text)}</p>${actions ? `<div class="empty__actions">${actions}</div>` : ''}</div>`;
}

/* ---------------------------------------------------------------- dialogs --- */
function closeDialog() { const d = $('modal'); if (d && d.open) d.close(); }
function openDialog(title, body, actions = '', opts = {}) {
  const d = $('modal');
  d.innerHTML = `<div class="dialog-card" role="document"><div class="dialog-card__head"><h2 class="dialog-card__title" id="dlgTitle">${esc(title)}</h2><button class="icon-btn" type="button" data-close aria-label="بستن">${icon('close')}</button></div><div class="dialog-card__body">${body}</div>${actions ? `<div class="dialog-card__actions">${actions}</div>` : ''}</div>`;
  d.setAttribute('aria-labelledby', 'dlgTitle');
  if (!d.open) d.showModal();
  d.dataset.static = opts.static ? '1' : '';
  return d;
}
function confirmDialog(title, text, label, onYes, danger = true) {
  openDialog(
    title,
    `<p class="secondary">${esc(text)}</p>`,
    `<button class="btn btn--secondary" type="button" data-close>انصراف</button><button class="btn ${danger ? 'btn--danger' : 'btn--primary'}" type="button" id="dlgYes">${esc(label)}</button>`,
    { static: !!danger }
  );
  $('dlgYes').addEventListener('click', () => { closeDialog(); onYes(); });
}
function promptDialog(title, label, value, labelOk, onOk) {
  const max = 80;
  openDialog(title, `<label class="field"><span class="field__label">${esc(label)}</span><input class="input" id="dlgInput" value="${esc(value || '')}" maxlength="${max}" autocomplete="off" aria-describedby="dlgCount"><span class="field__hint" id="dlgCount">۰/${fa(max)}</span></label>`, `<button class="btn btn--secondary" type="button" data-close>انصراف</button><button class="btn btn--primary" type="button" id="dlgOk">${esc(labelOk || 'ذخیره')}</button>`, { static: true });
  const inp = $('dlgInput');
  const count = $('dlgCount');
  const paint = () => { if (count) count.textContent = fa(inp.value.length) + '/' + fa(max); };
  paint();
  inp.addEventListener('input', paint);
  setTimeout(() => { inp.focus(); inp.select(); paint(); }, 30);
  inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); $('dlgOk').click(); } });
  $('dlgOk').addEventListener('click', () => { const v = inp.value.trim(); if (!v) { inp.focus(); return; } closeDialog(); onOk(v); });
}
function uniquePlaylistName(name, exceptId) {
  const base = String(name || '').trim() || 'پلی‌لیست';
  const taken = new Set(STORE.playlists.filter(p => p.id !== exceptId).map(p => p.name));
  if (!taken.has(base)) return base;
  for (let n = 2; n < 100; n++) {
    const candidate = base + ' ' + fa(n);
    if (!taken.has(candidate)) return candidate;
  }
  return base + ' ' + Date.now().toString(36).slice(-3);
}
function createPlaylist(onDone) {
  promptDialog('پلی‌لیست جدید', 'نام پلی‌لیست', '', 'ساخت', rawName => {
    const name = uniquePlaylistName(rawName);
    const p = { id: 'pl' + Date.now().toString(36), name, keys: [], createdAt: Date.now(), updatedAt: Date.now() };
    STORE.playlists.push(p); saveStore(); renderSidebarPlaylists(); render();
    toast('پلی‌لیست «' + name + '» ساخته شد');
    if (name !== rawName.trim()) toast('نام تکراری بود؛ به «' + name + '» تغییر کرد');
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
    ${it.type === 'local' || it.type === 'device' || it.type === 'imported' ? `<div class="menu__sep"></div><button class="menu__item menu__item--danger" type="button" data-act="remove">${icon('trash')}${it.type === 'device' ? 'پنهان کردن از کتابخانه' : 'حذف از کتابخانه'}</button>` : ''}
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
  const list = keys.filter(k => MAP.has(k));
  if (!list.length) { toast('آهنگی برای حذف پیدا نشد'); return; }
  const curKey = PLAYER.item() ? PLAYER.item().key : '';
  const wasPlaying = PLAYER.playing;
  const blobs = [];
  for (const k of list) {
    const it = MAP.get(k);
    if (it.type === 'device') {
      if (!STORE.hidden.includes(k)) STORE.hidden.push(k);
    } else if (it.type === 'local') {
      blobs.push(it);
    }
    // حذف از حافظه همین‌جا انجام می‌شود تا رابط کاربری بلافاصله درست شود
    removeFromMap(k);
    delete STORE.stats[k];
    STORE.favorites = STORE.favorites.filter(x => x !== k);
    for (const p of STORE.playlists) p.keys = p.keys.filter(x => x !== k);
  }
  PLAYER.queue = PLAYER.queue.filter(k => !list.includes(k));
  if (list.includes(curKey)) {
    if (PLAYER.queue.length) {
      PLAYER.qIndex = clamp(PLAYER.qIndex, 0, PLAYER.queue.length - 1);
      if (wasPlaying) PLAYER.playCurrent(); else PLAYER.pause();
    } else PLAYER.pause();
  }
  UI.selection.clear();
  UI.selectMode = false;
  saveStore();
  render();
  toast(fa(list.length) + ' آهنگ از کتابخانه حذف شد');
  // پاک‌سازی فایل‌ها از IndexedDB بعد از به‌روزرسانی رابط
  (async () => {
    let failed = 0;
    for (const it of blobs) {
      if (it._url) { try { URL.revokeObjectURL(it._url); } catch (e) {} it._url = null; }
      if (it.dbKey && !(await idbDeleteFile(it.dbKey))) failed++;
    }
    if (failed) toast(fa(failed) + ' فایل از حافظهٔ دستگاه پاک نشد');
  })();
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
/* -------------------------------------------------------------- visualizer --- */
const VIZ = {
  ink: '#05070c', ink2: '#0a0f18', white: '#f4f6fa',
  accent: '#e8a33d', gold: '#ffd27a', ember: '#ff9d4d',
  cyan: '#78d9ea', blue: '#7fa8ff', violet: '#a78bfa', green: '#5ad39a'
};
// پالت ویژوالایزر تک‌منبع است: مقادیر از توکن‌های CSS خوانده می‌شوند (اگر نبودند، مقدار پیش‌فرض بالا)
function loadVizTokens() {
  const cs = getComputedStyle(document.documentElement);
  const map = { ink: '--viz-ink', ink2: '--viz-ink-2', white: '--viz-white', accent: '--viz-accent', gold: '--viz-gold', ember: '--viz-ember', cyan: '--viz-cyan', blue: '--viz-blue', violet: '--viz-violet', green: '--viz-green' };
  for (const [k, token] of Object.entries(map)) {
    const v = cs.getPropertyValue(token).trim();
    if (/^#[0-9a-f]{6}$/i.test(v)) VIZ[k] = v;
  }
}
const VIZ_TAU = Math.PI * 2;
function vizA(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}
function vizMix(a, b, t) {
  const x = parseInt(a.slice(1), 16), y = parseInt(b.slice(1), 16);
  const ch = s => Math.round(((x >> s) & 255) + (((y >> s) & 255) - ((x >> s) & 255)) * t);
  return `rgb(${ch(16)},${ch(8)},${ch(0)})`;
}
function vizFreq(data, n, sr, fftSize, out, t, idle) {
  const binHz = sr / fftSize;
  const f0 = 30, f1 = Math.min(16000, sr / 2), lr = Math.log(f1 / f0);
  if (!data) {
    if (idle) {
      for (let i = 0; i < n; i++) {
        const v = 0.045 + 0.035 * (0.5 + 0.5 * Math.sin(t * 1.4 + i * 0.42)) + 0.02 * (0.5 + 0.5 * Math.sin(t * 0.7 - i * 0.18));
        out[i] += (v - out[i]) * 0.08;
      }
    }
    return;
  }
  for (let i = 0; i < n; i++) {
    const a = Math.round(f0 * Math.exp(lr * i / n) / binHz);
    const b = Math.round(f0 * Math.exp(lr * (i + 1) / n) / binHz);
    const lo = Math.max(1, Math.min(a, data.length - 1));
    const hi = Math.max(lo + 1, Math.min(b, data.length - 1));
    let s = 0, c = 0;
    for (let j = lo; j <= hi; j++) { s += data[j]; c++; }
    const v = c ? Math.pow(s / c / 255, 0.78) : 0;
    out[i] += (v - out[i]) * 0.36;
  }
}
function vizInitStars(W, H, dens) {
  const n = Math.min(560, Math.round((W * H) / 3400 * dens));
  const stars = [];
  for (let i = 0; i < n; i++) {
    stars.push({
      x: Math.random() * W, y: Math.random() * H,
      r: 0.35 + Math.random() * 1.7,
      z: 0.25 + Math.random() * 0.75,
      vx: (Math.random() - 0.5) * 2.2,
      vy: (Math.random() - 0.5) * 1.2,
      tw: 0.6 + Math.random() * 2.2,
      ph: Math.random() * VIZ_TAU,
      col: Math.random() < 0.1 ? (Math.random() < 0.5 ? VIZ.accent : VIZ.cyan) : VIZ.white
    });
  }
  return stars;
}
function vizBackdrop(ctx, W, H, t, b, cx, cy, stars, px, py) {
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = VIZ.ink;
  ctx.fillRect(0, 0, W, H);
  let g = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(W, H) * 0.72);
  g.addColorStop(0, vizA(VIZ.accent, 0.05 + b.bass * 0.075));
  g.addColorStop(0.45, vizA(VIZ.violet, 0.025 + b.mid * 0.03));
  g.addColorStop(1, 'rgba(5,7,12,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  // هالهٔ بیضی عمودی؛ در موبایل فضای بالا/پایین صحنه را نرم پر می‌کند (بدون لبهٔ مستطیلی)
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(0.62, 1.35);
  const beamR = Math.max(W, H) * 0.44;
  const beam = ctx.createRadialGradient(0, 0, 0, 0, 0, beamR);
  beam.addColorStop(0, vizA(VIZ.accent, 0.035 + b.level * 0.03));
  beam.addColorStop(0.45, vizA(VIZ.violet, 0.016 + b.mid * 0.02));
  beam.addColorStop(1, vizA(VIZ.violet, 0));
  ctx.fillStyle = beam;
  ctx.beginPath(); ctx.arc(0, 0, beamR, 0, VIZ_TAU); ctx.fill();
  ctx.restore();

  ctx.globalCompositeOperation = 'lighter';
  const blobs = [
    [0.24, 0.32, 0.5, VIZ.violet, 0.085],
    [0.76, 0.62, 0.54, VIZ.cyan, 0.062],
    [0.54, 0.14, 0.42, VIZ.accent, 0.075],
    [0.28, 0.88, 0.46, VIZ.blue, 0.05],
    [0.8, 0.2, 0.36, VIZ.ember, 0.045]
  ];
  for (let i = 0; i < blobs.length; i++) {
    const [bx, by, br, col, al] = blobs[i];
    const x = cx + Math.sin(t * 0.13 + i * 1.7) * W * 0.12 + (bx - 0.5) * W * 0.35 + px * 10;
    const y = cy + Math.cos(t * 0.11 + i * 1.3) * H * 0.1 + (by - 0.5) * H * 0.35 + py * 8;
    const r = Math.min(W, H) * br * (1 + b.level * 0.16 + (i % 2 ? b.mid : b.bass) * 0.14 + Math.sin(t * 0.4 + i) * 0.03);
    const bg = ctx.createRadialGradient(x, y, 0, x, y, r);
    bg.addColorStop(0, vizA(col, al + b.level * 0.035));
    bg.addColorStop(0.55, vizA(col, (al + b.level * 0.035) * 0.35));
    bg.addColorStop(1, vizA(col, 0));
    ctx.fillStyle = bg;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  // پالس ضرب روی کل آسمان؛ همهٔ پریست‌ها ریتم را حس می‌کنند
  if (b.beat > 0.02) {
    const fg = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(W, H) * 0.55);
    fg.addColorStop(0, vizA(VIZ.accent, 0.055 * b.beat));
    fg.addColorStop(0.6, vizA(VIZ.violet, 0.02 * b.beat));
    fg.addColorStop(1, vizA(VIZ.violet, 0));
    ctx.fillStyle = fg;
    ctx.fillRect(0, 0, W, H);
  }

  for (const s of stars) {
    s.x += s.vx * (0.06 + b.level * 0.12);
    s.y += s.vy * (0.06 + b.level * 0.12);
    if (s.x < -4) s.x = W + 4; else if (s.x > W + 4) s.x = -4;
    if (s.y < -4) s.y = H + 4; else if (s.y > H + 4) s.y = -4;
    const sx = s.x + px * 20 * s.z, sy = s.y + py * 13 * s.z;
    const tw = 0.55 + 0.45 * Math.sin(t * s.tw + s.ph);
    ctx.globalAlpha = Math.min(1, (0.16 + 0.66 * s.z) * tw * (0.78 + b.treble * 0.55));
    ctx.fillStyle = s.col;
    if (s.r > 1.55) {
      const gg = ctx.createRadialGradient(sx, sy, 0, sx, sy, s.r * 6);
      gg.addColorStop(0, vizA(s.col, 0.28 * tw));
      gg.addColorStop(1, vizA(s.col, 0));
      ctx.fillStyle = gg;
      ctx.beginPath(); ctx.arc(sx, sy, s.r * 6, 0, VIZ_TAU); ctx.fill();
      ctx.fillStyle = s.col;
    }
    ctx.beginPath(); ctx.arc(sx, sy, s.r * (0.7 + 0.3 * tw), 0, VIZ_TAU); ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
}
function vizRibbons(ctx, W, H, t, b) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const cols = [
    [VIZ.violet, 0.32, 0.045],
    [VIZ.cyan, 0.52, 0.035],
    [VIZ.accent, 0.68, 0.03]
  ];
  for (let k = 0; k < cols.length; k++) {
    const [col, base, al] = cols[k];
    const y0 = H * base + Math.sin(t * 0.22 + k * 1.4) * H * 0.05;
    const grad = ctx.createLinearGradient(0, 0, W, 0);
    grad.addColorStop(0, vizA(col, 0));
    grad.addColorStop(0.28, vizA(col, al + b.level * 0.02 + b.beat * 0.014));
    grad.addColorStop(0.7, vizA(k === 1 ? VIZ.blue : VIZ.ember, al * 0.8));
    grad.addColorStop(1, vizA(col, 0));
    ctx.strokeStyle = grad;
    ctx.lineWidth = Math.max(12, H * (0.032 + k * 0.008 + b.mid * 0.014));
    ctx.beginPath();
    for (let x = -20; x <= W + 20; x += 22) {
      const y = y0 + Math.sin(x / W * 7.5 + t * 0.5 + k * 2) * H * 0.035 + Math.sin(x / W * 2.2 - t * 0.3) * H * 0.025;
      if (x <= -20) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  ctx.restore();
}
function vizGrid(ctx, W, H, t, b, cx, cy, R) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-0.16 + Math.sin(t * 0.07) * 0.02);
  ctx.scale(1, 0.58);
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 11; i++) {
    const rr = R * (0.38 + i * 0.2) * (1 + b.bass * 0.035 + Math.sin(t * 0.4 + i) * 0.004);
    ctx.strokeStyle = vizA(i % 3 === 0 ? VIZ.cyan : VIZ.accent, 0.035 + (i % 4 === 0 ? 0.05 : 0));
    ctx.lineWidth = i % 3 === 0 ? 1.1 : 0.7;
    ctx.beginPath(); ctx.arc(0, 0, rr, 0, VIZ_TAU); ctx.stroke();
  }
  for (let k = 0; k < 28; k++) {
    const a = k / 28 * VIZ_TAU + t * 0.018;
    const grad = ctx.createRadialGradient(0, 0, R * 0.3, 0, 0, R * 2.4);
    grad.addColorStop(0, vizA(VIZ.accent, 0.02));
    grad.addColorStop(0.45, vizA(k % 2 ? VIZ.cyan : VIZ.violet, 0.05 + b.treble * 0.03));
    grad.addColorStop(1, vizA(VIZ.accent, 0));
    ctx.strokeStyle = grad;
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * R * 0.28, Math.sin(a) * R * 0.28);
    ctx.lineTo(Math.cos(a) * R * 2.5, Math.sin(a) * R * 2.5);
    ctx.stroke();
  }
  ctx.restore();
}
function vizShocks(ctx, shocks, cx, cy, R, dt, flat) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = shocks.length - 1; i >= 0; i--) {
    const s = shocks[i];
    s.r += dt * R * (0.9 + s.sp);
    s.a -= dt * 0.5;
    if (s.a <= 0.01) { shocks.splice(i, 1); continue; }
    ctx.strokeStyle = vizA(s.col, s.a);
    ctx.lineWidth = Math.max(0.8, 2.6 * s.a);
    ctx.beginPath();
    ctx.ellipse(cx, cy, s.r, s.r * (flat || 0.72), 0, 0, VIZ_TAU);
    ctx.stroke();
  }
  ctx.restore();
}
function vizWaveRing(ctx, cx, cy, r, wave, amp, colA, colB, width, alpha) {
  if (!wave) return;
  const n = 150;
  const grad = ctx.createLinearGradient(cx - r, cy, cx + r, cy);
  grad.addColorStop(0, colA); grad.addColorStop(0.5, colB); grad.addColorStop(1, colA);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let pass = 0; pass < 2; pass++) {
    ctx.strokeStyle = pass ? grad : vizA(VIZ.accent, alpha * 0.35);
    ctx.lineWidth = pass ? width : width * 3.4;
    ctx.globalAlpha = pass ? alpha : 0.16;
    ctx.beginPath();
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * VIZ_TAU - Math.PI / 2;
      const idx = Math.floor((i % n) / n * (wave.length - 1));
      const v = (wave[idx] - 128) / 128;
      const rr = r + v * amp;
      const x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath(); ctx.stroke();
  }
  ctx.restore();
}

function startCanvas(canvas, preset, mini) {
  if (!canvas) return () => {};
  const ctx = canvas.getContext('2d', { alpha: true });
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const quality = STORE.settings.quality || 'med';
  const dens = quality === 'low' ? 0.45 : quality === 'high' ? 1.55 : 1;
  let raf = 0, W = 1, H = 1, DPR = 1, t0 = performance.now(), last = t0, lastDraw = 0;
  let px = 0, py = 0, tpx = 0, tpy = 0, beatPrev = 0;
  let stars = [], dust = [], orbiters = [], shocks = [], sparks = [], shooters = [], ringDust = [], streaks = [];
  let bhParticles = [], bhJets = [];
  let spec = new Float32Array(128), miniSpec = new Float32Array(32), miniPeaks = new Float32Array(32);
  let bgVignette = null;
  const palette = VIZ;

  function sizeCounts() {
    const area = W * H;
    stars = vizInitStars(W, H, dens);
    const dustN = Math.min(1500, Math.round(area / 1500 * dens) + 120);
    dust = [];
    for (let i = 0; i < dustN; i++) {
      const r = Math.pow(Math.random(), 0.62);
      const arm = i % 3;
      const scatter = (Math.random() - 0.5) * (0.4 + r * 0.6);
      dust.push({
        a: arm * (VIZ_TAU / 3) + r * 3.7 + scatter,
        r: 0.12 + r * 1.6,
        z: Math.random(),
        sp: 0.05 + 0.22 / (0.45 + r),
        ph: Math.random() * VIZ_TAU
      });
    }
    orbiters = [];
    for (let i = 0; i < 9; i++) {
      orbiters.push({
        ring: i % 5,
        sp: (0.16 + Math.random() * 0.2) * (i % 2 ? -1 : 1),
        ph: Math.random() * VIZ_TAU,
        size: 1.4 + Math.random() * 2.1,
        col: i % 3 === 0 ? VIZ.cyan : i % 5 === 0 ? VIZ.gold : VIZ.accent
      });
    }
    ringDust = [];
    const ringN = Math.round(260 * dens);
    for (let i = 0; i < ringN; i++) {
      ringDust.push({
        a: Math.random() * VIZ_TAU,
        r: 0.48 + Math.pow(Math.random(), 0.8) * 1.35,
        z: Math.random(),
        sp: 0.02 + Math.random() * 0.045,
        sz: 0.4 + Math.random() * 1.1,
        col: Math.random() < 0.55 ? VIZ.cyan : Math.random() < 0.6 ? VIZ.gold : VIZ.violet
      });
    }
    streaks = [];
    const streakN = quality === 'low' ? 26 : 64;
    for (let i = 0; i < streakN; i++) {
      streaks.push({
        a: Math.random() * VIZ_TAU,
        r: 0.35 + Math.random() * 1.9,
        sp: 0.18 + Math.random() * 0.45,
        z: 0.2 + Math.random() * 0.8,
        col: Math.random() < 0.65 ? VIZ.cyan : VIZ.gold
      });
    }
    bhParticles = [];
    const bhN = quality === 'low' ? 130 : quality === 'high' ? 360 : 250;
    for (let i = 0; i < bhN; i++) {
      bhParticles.push({
        a: Math.random() * VIZ_TAU,
        r: Math.pow(Math.random(), 0.85),
        z: Math.random(),
        sp: 0.35 + Math.random() * 1.1,
        sz: 0.6 + Math.random() * 1.7
      });
    }
    bhJets = [];
    for (let i = 0; i < 34; i++) {
      bhJets.push({
        side: i % 2 ? 1 : -1,
        off: (Math.random() - 0.5) * 0.7,
        d: Math.random(),
        sp: 0.12 + Math.random() * 0.35,
        sz: 0.5 + Math.random() * 1.4
      });
    }
  }

  function resize() {
    DPR = Math.min(2, devicePixelRatio || 1);
    const r = canvas.getBoundingClientRect();
    W = Math.max(1, r.width); H = Math.max(1, r.height);
    canvas.width = Math.floor(W * DPR); canvas.height = Math.floor(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    if (!mini) sizeCounts();
    shocks = []; sparks = []; shooters = [];
    const cx = W / 2, cy = H / 2;
    bgVignette = ctx.createRadialGradient(cx, cy, Math.min(W, H) * 0.22, cx, cy, Math.max(W, H) * 0.76);
    bgVignette.addColorStop(0, 'rgba(0,0,0,0)');
    bgVignette.addColorStop(0.62, 'rgba(0,0,0,0.12)');
    bgVignette.addColorStop(1, 'rgba(0,0,0,0.62)');
  }

  function spawnBeat(cx, cy, R, b) {
    for (let i = 0; i < 2; i++) shocks.push({ r: R * (0.32 + i * 0.06), a: 0.55 + b.level * 0.35, sp: Math.random() * 0.6, col: i ? VIZ.cyan : VIZ.gold });
    const n = quality === 'low' ? 7 : 18;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * VIZ_TAU;
      const sp = R * (0.16 + Math.random() * 0.7);
      sparks.push({
        x: cx + Math.cos(a) * R * 0.28, y: cy + Math.sin(a) * R * 0.2,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.72,
        life: 0.5 + Math.random() * 0.7, max: 1.2,
        col: Math.random() < 0.6 ? VIZ.gold : VIZ.cyan,
        sz: 0.8 + Math.random() * 2.1
      });
    }
  }

  function drawSparks(dt) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i];
      s.x += s.vx * dt; s.y += s.vy * dt;
      s.vx *= 0.986; s.vy *= 0.986;
      s.life -= dt;
      if (s.life <= 0) { sparks.splice(i, 1); continue; }
      const a = Math.min(1, s.life / s.max);
      ctx.strokeStyle = vizA(s.col, a * 0.8);
      ctx.lineWidth = s.sz * 0.7;
      ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(s.x - s.vx * 0.035, s.y - s.vy * 0.035); ctx.stroke();
      ctx.fillStyle = vizA(s.col, a);
      ctx.beginPath(); ctx.arc(s.x, s.y, s.sz * a, 0, VIZ_TAU); ctx.fill();
    }
    ctx.restore();
  }

  function drawOrbit(t, b, wave, cx, cy, R, dt) {
    vizRibbons(ctx, W, H, t, b);
    // radial star streaks — depth
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const s of streaks) {
      s.r += dt * (0.12 + s.sp) * (0.5 + b.level * 1.7);
      if (s.r > 2.7) { s.r = 0.28 + Math.random() * 0.2; s.a = Math.random() * VIZ_TAU; }
      const x = cx + Math.cos(s.a) * R * s.r;
      const y = cy + Math.sin(s.a) * R * s.r * 0.6;
      const len = R * (0.03 + s.z * 0.09) * (0.5 + b.level);
      ctx.strokeStyle = vizA(s.col, 0.035 + s.z * 0.13);
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - Math.cos(s.a) * len, y - Math.sin(s.a) * len * 0.6);
      ctx.stroke();
    }
    ctx.restore();

    // dust disk on the orbital plane
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const p of ringDust) {
      p.a += dt * p.sp * (0.55 + b.level * 1.5);
      const rr = R * p.r;
      const x = cx + Math.cos(p.a) * rr;
      const y = cy + Math.sin(p.a) * rr * 0.58;
      const al = (0.05 + p.z * 0.36) * (0.6 + b.level * 0.55);
      ctx.fillStyle = vizA(p.col, al);
      ctx.beginPath(); ctx.arc(x, y, p.sz * (1 + b.beat * 0.25), 0, VIZ_TAU); ctx.fill();
    }
    ctx.restore();

    // constellation on the outer orbit
    const orbN = quality === 'low' ? 26 : 46;
    const pts = [];
    for (let i = 0; i < orbN; i++) {
      const a = (i / orbN) * VIZ_TAU + t * 0.045;
      const rr = R * (1.12 + 0.1 * Math.sin(i * 2.3 + t * 0.2));
      pts.push({
        x: cx + Math.cos(a) * rr,
        y: cy + Math.sin(a) * rr * 0.82,
        z: 0.35 + 0.65 * Math.abs(Math.sin(i * 1.7 + t * 0.6)),
        tw: 0.5 + 0.5 * Math.sin(t * 2.1 + i)
      });
    }
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < pts.length; i++) {
      for (let j = i + 1; j < pts.length; j++) {
        const dx = pts[i].x - pts[j].x, dy = pts[i].y - pts[j].y;
        const d2 = dx * dx + dy * dy;
        if (d2 < R * R * 0.16) {
          const a = (1 - Math.sqrt(d2) / (R * 0.4)) * (0.08 + b.treble * 0.22);
          ctx.strokeStyle = vizA(VIZ.cyan, a * 0.7);
          ctx.lineWidth = 0.7;
          ctx.beginPath(); ctx.moveTo(pts[i].x, pts[i].y); ctx.lineTo(pts[j].x, pts[j].y); ctx.stroke();
        }
      }
    }
    for (const p of pts) {
      ctx.fillStyle = vizA(VIZ.violet, 0.18 + p.z * 0.5);
      ctx.beginPath(); ctx.arc(p.x, p.y, 1.2 + p.z * 1.9, 0, VIZ_TAU); ctx.fill();
    }
    ctx.restore();

    // outer spectrum corona — a quiet halo of light that reacts to the mix
    ctx.save();
    ctx.translate(cx, cy);
    ctx.globalCompositeOperation = 'lighter';
    const corona = quality === 'low' ? 56 : 96;
    ctx.strokeStyle = vizA(VIZ.white, 0.06);
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.ellipse(0, 0, R * 1.32, R * 1.32 * 0.72, 0, 0, VIZ_TAU); ctx.stroke();
    for (let i = 0; i < corona; i++) {
      const u = i / corona;
      const a = u * VIZ_TAU + t * 0.03;
      const v = Math.max(0.02, spec[i % spec.length]);
      const rA = R * 1.32;
      const rB = rA + R * (0.03 + v * 0.34);
      const col = u < 0.34 ? VIZ.accent : u < 0.67 ? VIZ.cyan : VIZ.violet;
      ctx.strokeStyle = vizA(col, 0.2 + v * 0.65);
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * rA, Math.sin(a) * rA * 0.72);
      ctx.lineTo(Math.cos(a) * rB, Math.sin(a) * rB * 0.72);
      ctx.stroke();
    }
    ctx.restore();

    // central energy shell — slow counter-rotating superformula
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-t * 0.09);
    ctx.globalCompositeOperation = 'lighter';
    const shellPts = quality === 'low' ? 90 : 160;
    const shellR = R * 0.205 * (1 + b.bass * 0.3);
    ctx.strokeStyle = vizA(VIZ.violet, 0.18 + b.treble * 0.2);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (let i = 0; i <= shellPts; i++) {
      const a = i / shellPts * VIZ_TAU;
      const wob = 1 + 0.15 * Math.sin(6 * a + t * 0.6) + 0.045 * Math.sin(11 * a - t * 0.4);
      const rr = shellR * wob;
      const x = Math.cos(a) * rr, y = Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath(); ctx.stroke();
    ctx.restore();

    // central star (behind the rings so they stay readable)
    const core = R * 0.075 * (1 + b.bass * 0.5 + b.beat * 0.15);
    const halo = ctx.createRadialGradient(cx, cy, 0, cx, cy, core * 5.4);
    halo.addColorStop(0, vizA(VIZ.white, 0.72));
    halo.addColorStop(0.14, vizA(VIZ.gold, 0.6));
    halo.addColorStop(0.4, vizA(VIZ.accent, 0.18 + b.bass * 0.16));
    halo.addColorStop(1, vizA(VIZ.accent, 0));
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = halo;
    ctx.beginPath(); ctx.arc(cx, cy, core * 5.4, 0, VIZ_TAU); ctx.fill();
    ctx.fillStyle = VIZ.white;
    ctx.beginPath(); ctx.arc(cx, cy, core * 0.5, 0, VIZ_TAU); ctx.fill();
    ctx.restore();

    // orbital rings
    ctx.save();
    ctx.translate(cx, cy);
    for (let i = 0; i < 6; i++) {
      const rx = R * (0.38 + i * 0.15);
      const ry = rx * (0.32 + i * 0.012);
      const tilt = -0.36 + i * 0.105;
      ctx.save();
      ctx.rotate(tilt);
      ctx.scale(1, ry / rx);
      // thick translucent band, then the crisp orbit line
      ctx.strokeStyle = vizA(i % 2 ? VIZ.cyan : VIZ.accent, 0.035 + b.level * 0.02);
      ctx.lineWidth = 10 + i * 2;
      ctx.beginPath(); ctx.arc(0, 0, rx, 0, VIZ_TAU); ctx.stroke();
      ctx.globalAlpha = 0.8;
      ctx.strokeStyle = vizA(i === 0 ? VIZ.gold : (i % 2 ? VIZ.cyan : VIZ.accent), 0.2 + (i === 0 ? 0.22 : 0.08) + b.bass * 0.06);
      ctx.lineWidth = 1 + (i === 0 ? b.bass * 1.7 : 0.2);
      ctx.beginPath(); ctx.arc(0, 0, rx, 0, VIZ_TAU); ctx.stroke();
      const seg = t * (0.28 + i * 0.04) + i * 1.7;
      ctx.globalAlpha = 0.75 + b.mid * 0.25;
      ctx.strokeStyle = i % 2 ? VIZ.cyan : VIZ.gold;
      ctx.lineWidth = 2 + b.beat * 1.8;
      ctx.beginPath(); ctx.arc(0, 0, rx, seg, seg + 0.55 + b.treble * 0.45); ctx.stroke();
      // a second short arc on the opposite side for symmetry
      ctx.globalAlpha = 0.3;
      ctx.beginPath(); ctx.arc(0, 0, rx, seg + Math.PI * 0.82, seg + Math.PI * 0.82 + 0.28); ctx.stroke();
      ctx.restore();
    }
    ctx.restore();

    vizGrid(ctx, W, H, t, b, cx, cy, R);

    // orbiters + trails
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const o of orbiters) {
      const rx = R * (0.38 + o.ring * 0.15);
      const ry = rx * (0.32 + o.ring * 0.012);
      const tilt = -0.36 + o.ring * 0.105;
      const a = o.ph + t * o.sp * (1 + b.mid * 0.9);
      for (let k = 7; k >= 0; k--) {
        const aa = a - k * 0.04;
        const x0 = Math.cos(aa) * rx, y0 = Math.sin(aa) * ry;
        const x = cx + x0 * Math.cos(tilt) - y0 * Math.sin(tilt);
        const y = cy + x0 * Math.sin(tilt) + y0 * Math.cos(tilt);
        const al = (1 - k / 8) * (0.3 + b.treble * 0.35);
        ctx.fillStyle = vizA(o.col, al);
        ctx.beginPath(); ctx.arc(x, y, Math.max(0.5, o.size * (1 - k / 9)), 0, VIZ_TAU); ctx.fill();
      }
      const x0 = Math.cos(a) * rx, y0 = Math.sin(a) * ry;
      const x = cx + x0 * Math.cos(tilt) - y0 * Math.sin(tilt);
      const y = cy + x0 * Math.sin(tilt) + y0 * Math.cos(tilt);
      const gg = ctx.createRadialGradient(x, y, 0, x, y, o.size * 9);
      gg.addColorStop(0, vizA(o.col, 0.62 + b.beat * 0.3));
      gg.addColorStop(1, vizA(o.col, 0));
      ctx.fillStyle = gg;
      ctx.beginPath(); ctx.arc(x, y, o.size * 9, 0, VIZ_TAU); ctx.fill();
      ctx.fillStyle = VIZ.white;
      ctx.beginPath(); ctx.arc(x, y, o.size * 0.6, 0, VIZ_TAU); ctx.fill();
    }
    ctx.restore();

    // anamorphic lens flare — a thin horizontal streak across the observatory
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const flare = ctx.createLinearGradient(0, 0, W, 0);
    flare.addColorStop(0, vizA(VIZ.accent, 0));
    flare.addColorStop(0.4, vizA(VIZ.accent, 0.05));
    flare.addColorStop(0.5, vizA(VIZ.white, 0.15 + b.beat * 0.1));
    flare.addColorStop(0.6, vizA(VIZ.cyan, 0.05));
    flare.addColorStop(1, vizA(VIZ.cyan, 0));
    ctx.fillStyle = flare;
    ctx.fillRect(0, cy - 1, W, 2);
    ctx.globalAlpha = 0.16;
    ctx.fillRect(0, cy - 12, W, 24);
    ctx.restore();

    // waveform ring with a quiet reference circle
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = vizA(VIZ.gold, 0.23);
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(cx, cy, R * 0.31, 0, VIZ_TAU); ctx.stroke();
    ctx.restore();
    vizWaveRing(ctx, cx, cy, R * 0.31 * (1 + b.bass * 0.05), wave, R * 0.032, vizA(VIZ.gold, 0.85), VIZ.cyan, 1.7 + b.beat * 2.2, 0.85);
    vizShocks(ctx, shocks, cx, cy, R, dt);
  }

  function drawSpectrum(t, b, wave, cx, cy, R, dt) {
    vizRibbons(ctx, W, H, t, b);
    const bars = quality === 'low' ? 64 : quality === 'high' ? 144 : 108;
    const rot = t * 0.075;
    const r0 = R * 0.5;
    const cols = [VIZ.accent, VIZ.gold, VIZ.violet, VIZ.cyan, VIZ.blue, VIZ.accent];
    ctx.save();
    ctx.translate(cx, cy);
    ctx.globalCompositeOperation = 'lighter';
    // inner ring and ticks
    ctx.strokeStyle = vizA(VIZ.white, 0.09);
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(0, 0, R * 0.42, 0, VIZ_TAU); ctx.stroke();
    for (let i = 0; i < 72; i++) {
      const a = i / 72 * VIZ_TAU + rot * 0.5;
      const r1 = R * 0.43, r2 = R * (i % 6 === 0 ? 0.47 : 0.45);
      ctx.strokeStyle = vizA(VIZ.white, i % 6 === 0 ? 0.2 : 0.08);
      ctx.beginPath(); ctx.moveTo(Math.cos(a) * r1, Math.sin(a) * r1); ctx.lineTo(Math.cos(a) * r2, Math.sin(a) * r2); ctx.stroke();
    }
    for (let i = 0; i < bars; i++) {
      const u = i / bars;
      const a = u * VIZ_TAU + rot - Math.PI / 2;
      const v = Math.max(0.02, spec[i % spec.length]);
      const len = R * (0.1 + v * 0.95);
      const rA = r0 + Math.max(1, b.bass * 2);
      const rB = rA + len;
      const ci = Math.floor(u * cols.length) % cols.length;
      const c1 = cols[ci], c2 = cols[(ci + 1) % cols.length];
      const col = vizMix(c1, c2, (u * cols.length) % 1);
      const lw = Math.max(1.4, (VIZ_TAU * r0 / bars) * 0.46);
      ctx.strokeStyle = col;
      ctx.globalAlpha = 0.14 + v * 0.4;
      ctx.lineWidth = lw * 2.8;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * rA, Math.sin(a) * rA);
      ctx.lineTo(Math.cos(a) * rB, Math.sin(a) * rB);
      ctx.stroke();
      ctx.globalAlpha = 0.5 + v * 0.5;
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * rA, Math.sin(a) * rA);
      ctx.lineTo(Math.cos(a) * rB, Math.sin(a) * rB);
      ctx.stroke();
      ctx.globalAlpha = 0.16;
      ctx.lineWidth = lw * 0.8;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * (rA - 2), Math.sin(a) * (rA - 2));
      ctx.lineTo(Math.cos(a) * (rA - len * 0.32), Math.sin(a) * (rA - len * 0.32));
      ctx.stroke();
      if (v > 0.55) {
        const px1 = Math.cos(a) * (rB + 3), py1 = Math.sin(a) * (rB + 3);
        ctx.globalAlpha = 0.55;
        ctx.fillStyle = VIZ.white;
        ctx.beginPath(); ctx.arc(px1, py1, 1.1 + v * 1.7, 0, VIZ_TAU); ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
    // central sphere
    const core = R * 0.115 * (1 + b.bass * 0.45);
    const halo = ctx.createRadialGradient(0, 0, 0, 0, 0, core * 6);
    halo.addColorStop(0, vizA(VIZ.white, 0.9));
    halo.addColorStop(0.2, vizA(VIZ.gold, 0.7));
    halo.addColorStop(0.5, vizA(VIZ.accent, 0.2 + b.level * 0.25));
    halo.addColorStop(1, vizA(VIZ.accent, 0));
    ctx.fillStyle = halo;
    ctx.beginPath(); ctx.arc(0, 0, core * 6, 0, VIZ_TAU); ctx.fill();
    ctx.fillStyle = VIZ.white;
    ctx.beginPath(); ctx.arc(0, 0, core * 0.42, 0, VIZ_TAU); ctx.fill();
    ctx.restore();
    vizWaveRing(ctx, cx, cy, R * 0.3, wave, R * 0.04, vizA(VIZ.gold, 0.75), VIZ.cyan, 1.4 + b.beat * 1.8, 0.7);
    vizShocks(ctx, shocks, cx, cy, R, dt);
  }

  function drawDust(t, b, wave, cx, cy, R, dt) {
    // nebula clouds + galaxy
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < dust.length; i++) {
      const p = dust[i];
      p.a += dt * p.sp * (0.35 + b.level * 2.1 + b.beat * 1.6);
      const rr = R * p.r * (1 + b.beat * 0.055 + Math.sin(t * 0.5 + p.ph) * 0.012);
      const x = cx + Math.cos(p.a) * rr + px * 10 * p.z;
      const y = cy + Math.sin(p.a) * rr * 0.78 + py * 7 * p.z;
      const inner = p.r < 0.5;
      const mid = p.r < 0.95;
      const col = inner ? VIZ.gold : mid ? VIZ.violet : VIZ.cyan;
      const al = (0.1 + p.z * 0.68) * (0.48 + b.level * 0.7);
      ctx.fillStyle = vizA(col, al);
      const sz = 0.5 + p.z * 2.0 * (1 + b.beat * 0.35);
      ctx.beginPath(); ctx.arc(x, y, sz, 0, VIZ_TAU); ctx.fill();
      if (p.z > 0.88) {
        const gg = ctx.createRadialGradient(x, y, 0, x, y, sz * 7);
        gg.addColorStop(0, vizA(col, 0.24));
        gg.addColorStop(1, vizA(col, 0));
        ctx.fillStyle = gg;
        ctx.beginPath(); ctx.arc(x, y, sz * 7, 0, VIZ_TAU); ctx.fill();
      }
    }
    ctx.restore();

    // core: rotating superformula star
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(t * 0.05);
    const pts = quality === 'low' ? 96 : 180;
    const coreR = R * 0.23 * (1 + b.bass * 0.6 + b.beat * 0.12);
    const haloR = coreR * 3.5;
    const outer = ctx.createRadialGradient(0, 0, 0, 0, 0, haloR);
    outer.addColorStop(0, vizA(VIZ.gold, 0.28 + b.bass * 0.18));
    outer.addColorStop(0.45, vizA(VIZ.ember, 0.12 + b.mid * 0.08));
    outer.addColorStop(1, vizA(VIZ.accent, 0));
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = outer;
    ctx.beginPath(); ctx.arc(0, 0, haloR, 0, VIZ_TAU); ctx.fill();
    const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, coreR);
    grad.addColorStop(0, vizA(VIZ.white, 0.98));
    grad.addColorStop(0.22, vizA(VIZ.gold, 0.9));
    grad.addColorStop(0.58, vizA(VIZ.ember, 0.55 + b.bass * 0.2));
    grad.addColorStop(1, vizA(VIZ.accent, 0.08));
    const shape = () => {
      ctx.beginPath();
      for (let i = 0; i <= pts; i++) {
        const a = i / pts * VIZ_TAU;
        const wob = 1 + 0.2 * Math.sin(5 * a + t * 0.9) + 0.09 * Math.sin(9 * a - t * 0.5);
        const rr = coreR * wob;
        const x = Math.cos(a) * rr, y = Math.sin(a) * rr;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.closePath();
    };
    ctx.fillStyle = grad;
    shape(); ctx.fill();
    ctx.strokeStyle = vizA(VIZ.gold, 0.2 + b.beat * 0.18);
    ctx.lineWidth = 9 + b.beat * 5;
    shape(); ctx.stroke();
    ctx.strokeStyle = vizA(VIZ.gold, 0.8 + b.beat * 0.2);
    ctx.lineWidth = 1.3 + b.beat * 1.4;
    shape(); ctx.stroke();
    // inner counter-rotating ghost
    ctx.save();
    ctx.rotate(-t * 0.14);
    ctx.scale(0.58, 0.58);
    ctx.strokeStyle = vizA(VIZ.violet, 0.45 + b.treble * 0.3);
    ctx.lineWidth = 1.4;
    shape(); ctx.stroke();
    ctx.restore();
    // star spikes
    ctx.strokeStyle = vizA(VIZ.white, 0.35 + b.beat * 0.25);
    ctx.lineWidth = 1;
    for (let k = 0; k < 4; k++) {
      const a = k * Math.PI / 4 + t * 0.02;
      const len = coreR * (2.3 + b.beat * 1.1);
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * coreR * 0.3, Math.sin(a) * coreR * 0.3);
      ctx.lineTo(Math.cos(a) * len, Math.sin(a) * len);
      ctx.stroke();
    }
    ctx.fillStyle = VIZ.white;
    ctx.beginPath(); ctx.arc(0, 0, coreR * 0.24, 0, VIZ_TAU); ctx.fill();
    ctx.restore();

    // waveform ribbon along the lower third
    if (wave) {
      const baseY = cy + R * 1.12;
      const grad2 = ctx.createLinearGradient(cx - R, baseY, cx + R, baseY);
      grad2.addColorStop(0, vizA(VIZ.cyan, 0));
      grad2.addColorStop(0.26, vizA(VIZ.cyan, 0.7));
      grad2.addColorStop(0.5, vizA(VIZ.gold, 0.95));
      grad2.addColorStop(0.74, vizA(VIZ.violet, 0.7));
      grad2.addColorStop(1, vizA(VIZ.violet, 0));
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let pass = 0; pass < 2; pass++) {
        ctx.strokeStyle = grad2;
        ctx.globalAlpha = pass ? 0.85 : 0.16;
        ctx.lineWidth = pass ? 1.5 + b.beat * 1.8 : 9 + b.beat * 6;
        ctx.beginPath();
        for (let i = 0; i <= 180; i++) {
          const u = i / 180;
          const idx = Math.floor(u * (wave.length - 1));
          const v = (wave[idx] - 128) / 128;
          const x = cx - R * (1.15 - u * 2.3);
          const y = baseY + v * H * 0.075 + Math.sin(u * 9 + t * 1.1) * H * 0.008;
          if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      ctx.globalAlpha = 0.2;
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let i = 0; i <= 120; i++) {
        const u = i / 120, idx = Math.floor(u * (wave.length - 1));
        const v = (wave[idx] - 128) / 128;
        const x = cx - R * (0.95 - u * 1.9);
        const y = baseY + 18 + v * H * 0.045;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.restore();
    }

    // shooting stars
    if (!reduce && Math.random() < dt * 0.9 && shooters.length < 4) {
      shooters.push({ x: cx + (Math.random() - 0.5) * W * 0.9, y: cy - H * 0.35, vx: (Math.random() - 0.5) * 240, vy: 260 + Math.random() * 220, life: 0.8, max: 0.8 });
    }
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = shooters.length - 1; i >= 0; i--) {
      const s = shooters[i];
      s.x += s.vx * dt; s.y += s.vy * dt; s.life -= dt;
      if (s.life <= 0) { shooters.splice(i, 1); continue; }
      const a = s.life / s.max;
      const grad3 = ctx.createLinearGradient(s.x, s.y, s.x - s.vx * 0.12, s.y - s.vy * 0.12);
      grad3.addColorStop(0, vizA(VIZ.white, a));
      grad3.addColorStop(1, vizA(VIZ.cyan, 0));
      ctx.strokeStyle = grad3;
      ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(s.x - s.vx * 0.12, s.y - s.vy * 0.12); ctx.stroke();
    }
    ctx.restore();

    vizShocks(ctx, shocks, cx, cy, R, dt);
  }

  function drawBlackhole(t, b, wave, cx, cy, R, dt) {
    const rh = R * 0.30 * (1 + b.bass * 0.025);
    const inner = rh * 1.45, outer = R * 1.35;
    const tilt = -0.14;

    // relativistic jets behind the disk
    ctx.save();
    ctx.translate(cx, cy);
    ctx.globalCompositeOperation = 'lighter';
    for (const side of [-1, 1]) {
      const len = R * 1.95 * (0.75 + b.level * 0.5 + b.beat * 0.22);
      const grad = ctx.createLinearGradient(0, 0, 0, side * len);
      grad.addColorStop(0, vizA(VIZ.white, 0.24 + b.bass * 0.1 + b.beat * 0.12));
      grad.addColorStop(0.18, vizA(VIZ.cyan, 0.14));
      grad.addColorStop(0.55, vizA(VIZ.violet, 0.055));
      grad.addColorStop(1, vizA(VIZ.violet, 0));
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(-rh * 0.12, 0);
      ctx.lineTo(-rh * 0.62, side * len);
      ctx.lineTo(rh * 0.62, side * len);
      ctx.lineTo(rh * 0.12, 0);
      ctx.closePath();
      ctx.fill();
    }
    for (const j of bhJets) {
      j.d += dt * j.sp * (0.5 + b.level * 1.6);
      if (j.d > 1) { j.d = 0; j.off = (Math.random() - 0.5) * 0.7; }
      const y = j.side * R * 1.95 * j.d;
      const x = j.off * rh * (0.6 + j.d * 2.6);
      ctx.fillStyle = vizA(j.d < 0.35 ? VIZ.white : VIZ.cyan, (1 - j.d) * (0.28 + b.level * 0.5));
      ctx.beginPath(); ctx.arc(x, y, j.sz * (1 - j.d * 0.5), 0, VIZ_TAU); ctx.fill();
    }
    ctx.restore();

    // accretion disk — a flattened, turbulent plane
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(tilt);
    ctx.scale(1, 0.34 * (1 + b.beat * 0.015));
    ctx.globalCompositeOperation = 'lighter';
    const glow = ctx.createRadialGradient(0, 0, inner * 0.65, 0, 0, outer * 1.05);
    glow.addColorStop(0, vizA(VIZ.white, 0.08));
    glow.addColorStop(0.22, vizA(VIZ.gold, 0.24 + b.bass * 0.16));
    glow.addColorStop(0.55, vizA(VIZ.ember, 0.13 + b.mid * 0.08));
    glow.addColorStop(1, vizA(VIZ.violet, 0));
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(0, 0, outer * 1.05, 0, VIZ_TAU); ctx.fill();
    for (let k = 0; k < 12; k++) {
      const rr = inner + (outer - inner) * (k / 12);
      const u = k / 12;
      const band = spec[Math.min(spec.length - 1, Math.floor(u * 70))] || 0;
      const col = u < 0.28 ? VIZ.gold : u < 0.62 ? VIZ.ember : VIZ.violet;
      ctx.strokeStyle = vizA(col, 0.11 + b.level * 0.1 + b.beat * 0.12 + band * 0.28);
      ctx.lineWidth = 2.5 + (1 - u) * 6 + band * 1.4;
      const rot = t * (0.9 - u * 0.55 + b.bass * 0.25) + k * 1.3;
      for (let s = 0; s < 4; s++) {
        const a0 = rot + s * VIZ_TAU / 4;
        ctx.beginPath();
        ctx.arc(0, 0, rr, a0, a0 + 0.45 + 0.2 * Math.sin(t + k) + band * 0.25);
        ctx.stroke();
      }
    }
    // relativistic beaming — the approaching side is brighter and whiter
    const spotX = (inner + outer) / 2;
    const spot = ctx.createRadialGradient(spotX, 0, 0, spotX, 0, (outer - inner) * 0.62);
    spot.addColorStop(0, vizA(VIZ.white, 0.17 + b.level * 0.14));
    spot.addColorStop(0.35, vizA(VIZ.gold, 0.12 + b.bass * 0.1));
    spot.addColorStop(0.72, vizA(VIZ.cyan, 0.06));
    spot.addColorStop(1, vizA(VIZ.cyan, 0));
    ctx.fillStyle = spot;
    ctx.beginPath(); ctx.arc(spotX, 0, (outer - inner) * 0.62, 0, VIZ_TAU); ctx.fill();
    for (const p of bhParticles) {
      p.a += dt * p.sp * (0.5 + b.level * 4.2 + b.beat * 2.6);
      p.r -= dt * 0.006 * (0.35 + b.level);
      if (p.r < 0.02) p.r = 1;
      const guard = spec[Math.min(spec.length - 1, Math.floor(p.r * 70))] || 0;
      const rr = inner + p.r * (outer - inner);
      const x = Math.cos(p.a) * rr, y = Math.sin(p.a) * rr;
      const beam = 0.5 + 0.5 * Math.max(0, Math.cos(p.a));
      const col = rr < inner + (outer - inner) * 0.3 ? VIZ.white : rr < inner + (outer - inner) * 0.62 ? VIZ.gold : VIZ.violet;
      const al = (0.18 + p.z * 0.55) * (0.55 + beam * 0.65) * (0.42 + b.level * 0.7 + guard * 0.55);
      ctx.strokeStyle = vizA(col, al);
      ctx.lineWidth = p.sz * (0.7 + beam * 0.9 + guard * 0.45);
      const a2 = p.a - 0.035;
      ctx.beginPath(); ctx.moveTo(Math.cos(a2) * rr, Math.sin(a2) * rr); ctx.lineTo(x, y); ctx.stroke();
      if (p.z > 0.9) {
        ctx.fillStyle = vizA(VIZ.white, al);
        ctx.beginPath(); ctx.arc(x, y, p.sz, 0, VIZ_TAU); ctx.fill();
      }
    }
    // waveform wrapped around the disk — the clearest audio link
    if (wave) {
      const baseR = outer * 0.78;
      const amp = R * (0.035 + b.bass * 0.06 + b.beat * 0.03);
      const grad = ctx.createLinearGradient(-baseR, 0, baseR, 0);
      grad.addColorStop(0, vizA(VIZ.gold, 0.15));
      grad.addColorStop(0.25, vizA(VIZ.cyan, 0.8));
      grad.addColorStop(0.5, vizA(VIZ.white, 0.95));
      grad.addColorStop(0.75, vizA(VIZ.gold, 0.8));
      grad.addColorStop(1, vizA(VIZ.violet, 0.15));
      for (let pass = 0; pass < 2; pass++) {
        ctx.strokeStyle = grad;
        ctx.globalAlpha = pass ? 0.8 : 0.14;
        ctx.lineWidth = pass ? 1.4 + b.beat * 1.6 : 7 + b.beat * 5;
        ctx.beginPath();
        for (let i = 0; i <= 180; i++) {
          const a = i / 180 * VIZ_TAU;
          const idx = Math.floor((i % 180) / 180 * (wave.length - 1));
          const v = (wave[idx] - 128) / 128;
          const rr = baseR + v * amp;
          const x = Math.cos(a) * rr, y = Math.sin(a) * rr;
          if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.closePath(); ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
    // hot inner rim
    ctx.strokeStyle = vizA(VIZ.white, 0.55 + b.bass * 0.2);
    ctx.lineWidth = 2.2 + b.beat * 1.4;
    ctx.beginPath(); ctx.arc(0, 0, inner, 0, VIZ_TAU); ctx.stroke();
    ctx.restore();

    // event horizon — the shadow that bends everything around it
    const shadow = ctx.createRadialGradient(cx, cy, rh * 0.25, cx, cy, rh * 1.02);
    shadow.addColorStop(0, 'rgba(0,0,0,1)');
    shadow.addColorStop(0.78, 'rgba(1,2,6,0.98)');
    shadow.addColorStop(1, vizA(VIZ.violet, 0.3));
    ctx.fillStyle = shadow;
    ctx.beginPath(); ctx.arc(cx, cy, rh * 1.02, 0, VIZ_TAU); ctx.fill();

    // photon ring
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const ringGlow = ctx.createRadialGradient(cx, cy, rh * 0.9, cx, cy, rh * 1.32);
    ringGlow.addColorStop(0, vizA(VIZ.white, 0));
    ringGlow.addColorStop(0.55, vizA(VIZ.gold, 0.24 + b.beat * 0.16));
    ringGlow.addColorStop(0.78, vizA(VIZ.white, 0.26 + b.bass * 0.18));
    ringGlow.addColorStop(1, vizA(VIZ.accent, 0));
    ctx.fillStyle = ringGlow;
    ctx.beginPath(); ctx.arc(cx, cy, rh * 1.32, 0, VIZ_TAU); ctx.fill();
    ctx.strokeStyle = vizA(VIZ.white, 0.6 + b.beat * 0.25);
    ctx.lineWidth = 1.3 + b.beat * 1.6;
    ctx.beginPath(); ctx.arc(cx, cy, rh * 1.06, 0, VIZ_TAU); ctx.stroke();
    ctx.globalAlpha = 0.28;
    ctx.lineWidth = 0.8;
    ctx.beginPath(); ctx.arc(cx, cy, rh * 1.16, 0, VIZ_TAU); ctx.stroke();
    ctx.restore();

    // lensed upper arc + front edge of the disk
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(tilt);
    ctx.globalCompositeOperation = 'lighter';
    const arcGrad = ctx.createLinearGradient(-rh * 2, 0, rh * 2, 0);
    arcGrad.addColorStop(0, vizA(VIZ.accent, 0));
    arcGrad.addColorStop(0.25, vizA(VIZ.gold, 0.5));
    arcGrad.addColorStop(0.5, vizA(VIZ.white, 0.75));
    arcGrad.addColorStop(0.75, vizA(VIZ.cyan, 0.45));
    arcGrad.addColorStop(1, vizA(VIZ.violet, 0));
    ctx.strokeStyle = arcGrad;
    ctx.lineWidth = 2.2 + b.beat * 1.5;
    ctx.beginPath(); ctx.arc(0, 0, rh * 1.28, Math.PI * 1.04, Math.PI * 1.96); ctx.stroke();
    ctx.globalAlpha = 0.4;
    ctx.beginPath(); ctx.arc(0, 0, rh * 1.62, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.save();
    ctx.scale(1, 0.34);
    const front = ctx.createLinearGradient(-rh * 2, 0, rh * 2, 0);
    front.addColorStop(0, vizA(VIZ.gold, 0));
    front.addColorStop(0.3, vizA(VIZ.gold, 0.8));
    front.addColorStop(0.5, vizA(VIZ.white, 0.95));
    front.addColorStop(0.7, vizA(VIZ.cyan, 0.7));
    front.addColorStop(1, vizA(VIZ.violet, 0));
    ctx.strokeStyle = front;
    ctx.lineWidth = 4 + b.beat * 2;
    ctx.beginPath(); ctx.arc(0, 0, rh * 1.32, 0.05, Math.PI - 0.05); ctx.stroke();
    ctx.restore();
    ctx.restore();

    // lensed starlight ring
    ctx.save();
    ctx.translate(cx, cy);
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 70; i++) {
      const a = i / 70 * VIZ_TAU + t * 0.018;
      const rr = rh * (1.45 + 0.08 * Math.sin(i * 2.1 + t));
      const tw = 0.4 + 0.6 * Math.abs(Math.sin(t * 1.7 + i));
      ctx.fillStyle = vizA(i % 7 === 0 ? VIZ.cyan : VIZ.white, 0.12 + tw * 0.45);
      ctx.beginPath(); ctx.arc(Math.cos(a) * rr, Math.sin(a) * rr * (0.9 + 0.1 * Math.sin(a)), 1 + tw * 1.2, 0, VIZ_TAU); ctx.fill();
    }
    ctx.restore();

    // a low, warm flash on the beat
    if (b.beat > 0.02) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const flash = ctx.createRadialGradient(cx, cy, rh * 1.15, cx, cy, outer * 1.18);
      flash.addColorStop(0, vizA(VIZ.white, 0.09 * b.beat));
      flash.addColorStop(0.35, vizA(VIZ.gold, 0.06 * b.beat));
      flash.addColorStop(1, vizA(VIZ.accent, 0));
      ctx.fillStyle = flash;
      ctx.beginPath(); ctx.arc(cx, cy, outer * 1.18, 0, VIZ_TAU); ctx.fill();
      ctx.restore();
    }

    vizShocks(ctx, shocks, cx, cy, R, dt, 0.34);
  }

  function drawMini(t, b) {
    ctx.clearRect(0, 0, W, H);
    const n = 32, gap = W / n;
    const data = AE.data || null;
    const sr = AE.ctx ? AE.ctx.sampleRate : 48000;
    const fft = AE.analyser ? AE.analyser.fftSize : 2048;
    vizFreq(data, n, sr, fft, miniSpec, t, true);
    const grad = ctx.createLinearGradient(0, H, 0, 0);
    grad.addColorStop(0, vizA(VIZ.ember, 0.55));
    grad.addColorStop(0.55, VIZ.accent);
    grad.addColorStop(1, VIZ.gold);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < n; i++) {
      const v = Math.max(0.035, miniSpec[i]);
      const h = Math.max(2, v * (H - 6));
      const x = i * gap + gap * 0.22;
      const w = Math.max(2, gap * 0.56);
      ctx.globalAlpha = 0.55 + v * 0.45;
      ctx.fillStyle = grad;
      ctx.fillRect(x, H - h - 2, w, h);
      ctx.globalAlpha = 0.65;
      ctx.fillStyle = i % 5 === 0 ? VIZ.white : VIZ.gold;
      ctx.fillRect(x, H - h - 4, w, 1.3);
      // کلاهک قله با میرای آرام؛ نوار کوچک مثل یک متر واقعی رفتار می‌کند
      miniPeaks[i] = Math.max(v, miniPeaks[i] - 0.014);
      if (miniPeaks[i] > v + 0.03) {
        ctx.globalAlpha = 0.55;
        ctx.fillStyle = vizA(VIZ.white, 0.8);
        ctx.fillRect(x, H - Math.max(3, miniPeaks[i] * (H - 6)) - 3, w, 1.2);
      }
    }
    ctx.globalAlpha = 0.34;
    ctx.fillStyle = vizA(VIZ.accent, 0.6);
    ctx.fillRect(0, H - 1.5, W, 1.5);
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  function draw(now) {
    if (reduce) now = t0 + 1200;
    const t = (now - t0) / 1000;
    const dt = clamp((now - last) / 1000, 0, 0.05);
    last = now;
    const b = AE.bands();
    const data = AE.data || null;
    if (AE.analyser && AE.wave) { try { AE.analyser.getByteTimeDomainData(AE.wave); } catch (e) {} }
    const wave = AE.wave || null;
    const sr = AE.ctx ? AE.ctx.sampleRate : 48000;
    const fft = AE.analyser ? AE.analyser.fftSize : 2048;
    px += (tpx - px) * 0.05; py += (tpy - py) * 0.05;

    if (mini) {
      drawMini(t, b);
      if (!reduce) raf = requestAnimationFrame(draw);
      return;
    }

    const cx = W / 2 + px * 8, cy = H / 2 + py * 5;
    const R = preset === 'blackhole'
      ? Math.min(W * 0.36, H * 0.42)
      : Math.min(W, H) * (preset === 'dust' ? 0.3 : 0.33);
    vizFreq(data, 128, sr, fft, spec, t, true);
    if (b.beat > 0.68 && beatPrev < 0.6) spawnBeat(cx, cy, R, b);
    beatPrev = b.beat;

    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.clearRect(0, 0, W, H);
    vizBackdrop(ctx, W, H, t, b, cx, cy, stars, px, py);
    if (preset === 'spectrum') drawSpectrum(t, b, wave, cx, cy, R, dt);
    else if (preset === 'dust') drawDust(t, b, wave, cx, cy, R, dt);
    else if (preset === 'blackhole') drawBlackhole(t, b, wave, cx, cy, R, dt);
    else drawOrbit(t, b, wave, cx, cy, R, dt);
    drawSparks(dt);
    ctx.save();
    ctx.fillStyle = bgVignette;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
    if (!reduce) raf = requestAnimationFrame(draw);
  }

  function onPointer(e) {
    const r = canvas.getBoundingClientRect();
    if (!r.width || !r.height) return;
    tpx = ((e.clientX - r.left) / r.width - 0.5) * 2;
    tpy = ((e.clientY - r.top) / r.height - 0.5) * 2;
  }
  function onLeave() { tpx = 0; tpy = 0; }
  function onVis() { if (!document.hidden && !reduce) { last = performance.now(); cancelAnimationFrame(raf); raf = requestAnimationFrame(draw); } }

  resize();
  const ro = new ResizeObserver(resize); ro.observe(canvas);
  if (!mini) {
    canvas.addEventListener('pointermove', onPointer, { passive: true });
    canvas.addEventListener('pointerleave', onLeave);
    document.addEventListener('visibilitychange', onVis);
  }
  if (reduce) draw(performance.now());
  else raf = requestAnimationFrame(draw);
  return () => {
    cancelAnimationFrame(raf); ro.disconnect();
    if (!mini) {
      canvas.removeEventListener('pointermove', onPointer);
      canvas.removeEventListener('pointerleave', onLeave);
      document.removeEventListener('visibilitychange', onVis);
    }
  };
}

/* --------------------------------------------------------------- dialogs UI --- */
function setupDialogs() {
  const d = $('modal');
  d.addEventListener('click', e => {
    if (e.target === d && d.dataset.static !== '1') closeDialog();
    if (e.target.closest('[data-close]')) closeDialog();
  });
}
