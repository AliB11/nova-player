/* ============================================================================
   Nova Player 2.0 — actions, native bridge, boot
   ============================================================================ */

function focusMain() {
  const view = $('view');
  if (!view) return;
  if (!view.hasAttribute('tabindex')) view.setAttribute('tabindex', '-1');
  view.focus({ preventScroll: false });
  view.scrollIntoView({ block: 'start' });
}
function goBack() {
  if (history.length > 1) history.back();
  else navigate('home', true);
}
function bulkAction(action) {
  const keys = [...UI.selection].filter(k => MAP.has(k));
  if (!keys.length) return;
  if (action === 'play') { PLAYER.playKeys(keys, keys[0], 'انتخاب'); }
  else if (action === 'queue') { PLAYER.queueAdd(keys); }
  else if (action === 'fav') {
    for (const k of keys) if (!STORE.favorites.includes(k)) STORE.favorites.push(k);
    saveStore(); toast(fa(keys.length) + ' آهنگ به علاقه‌مندی‌ها اضافه شد'); render();
  } else if (action === 'remove') {
    confirmDialog('حذف از کتابخانه', `${fa(keys.length)} آهنگ از کتابخانه و پلی‌لیست‌ها حذف می‌شود. ادامه می‌دهی؟`, 'حذف', () => removeFromLibrary(keys));
  } else if (action === 'cancel') { UI.selectMode = false; UI.selection.clear(); render(); }
}

function playlistMenu(pl) {
  if (!pl) return;
  const body = `<div class="menu">
    <button class="menu__item" type="button" data-pl-act="play">${icon('play')}پخش پلی‌لیست</button>
    <button class="menu__item" type="button" data-pl-act="edit">${icon('edit')}ویرایش ترتیب</button>
    <button class="menu__item" type="button" data-pl-act="rename">${icon('edit')}تغییر نام</button>
    <button class="menu__item" type="button" data-pl-act="duplicate">${icon('plus')}تکثیر</button>
    <button class="menu__item" type="button" data-pl-act="export">${icon('download')}خروجی M3U</button>
    <div class="menu__sep"></div>
    <button class="menu__item menu__item--danger" type="button" data-pl-act="delete">${icon('trash')}حذف پلی‌لیست</button>
  </div>`;
  const d = openDialog(pl.name, body, `<button class="btn btn--secondary" type="button" data-close>بستن</button>`);
  d.querySelectorAll('[data-pl-act]').forEach(b => b.addEventListener('click', () => {
    const act = b.dataset.plAct;
    closeDialog();
    if (act === 'play') { const keys = pl.keys.filter(k => MAP.has(k)); if (keys.length) PLAYER.playKeys(keys, keys[0], pl.name); }
    else if (act === 'edit') { UI.editPlaylist = true; render(); }
    else if (act === 'rename') promptDialog('تغییر نام پلی‌لیست', 'نام جدید', pl.name, 'ذخیره', name => { pl.name = name; pl.updatedAt = Date.now(); saveStore(); renderSidebarPlaylists(); render(); });
    else if (act === 'duplicate') {
      const copy = { id: 'pl' + Date.now().toString(36), name: pl.name + ' (کپی)', keys: pl.keys.slice(), createdAt: Date.now(), updatedAt: Date.now() };
      STORE.playlists.push(copy); saveStore(); renderSidebarPlaylists(); navigate('playlist/' + encodeURIComponent(copy.id)); toast('پلی‌لیست تکثیر شد');
    } else if (act === 'export') exportM3U(pl);
    else if (act === 'delete') confirmDialog('حذف پلی‌لیست', `«${pl.name}» حذف شود؟ آهنگ‌ها از کتابخانه حذف نمی‌شوند.`, 'حذف', () => {
      STORE.playlists = STORE.playlists.filter(p => p.id !== pl.id); saveStore(); renderSidebarPlaylists(); navigate('playlists', true); render(); toast('پلی‌لیست حذف شد');
    });
  }));
}

function repairMissing(plId) {
  const targets = plId ? STORE.playlists.filter(p => p.id === plId) : STORE.playlists;
  const keys = [...new Set(targets.flatMap(p => missingPlaylistKeys(p)))];
  if (!keys.length) { toast('آهنگ گم‌شده‌ای نیست'); return; }
  const body = `<p class="meta secondary">این کلیدها در پلی‌لیست‌ها هستند اما آهنگشان در دسترس نیست.</p><div class="list" style="margin-block-start:var(--space-3)">${keys.map(k => `<div class="row"><span class="row__art">${icon('alert')}</span><span class="row__body"><span class="row__title">آهنگ در دسترس نیست</span><span class="row__meta">${esc(k)}</span></span></div>`).join('')}</div>`;
  openDialog('آهنگ‌های گم‌شده', body, `<button class="btn btn--secondary" type="button" data-close>بستن</button><button class="btn btn--danger" type="button" id="removeAllMissing">حذف از همه پلی‌لیست‌ها</button>`);
  $('removeAllMissing').addEventListener('click', () => {
    for (const p of STORE.playlists) p.keys = p.keys.filter(k => !keys.includes(k));
    saveStore(); closeDialog(); render(); toast(fa(keys.length) + ' کلید گم‌شده حذف شد');
  });
}

function exportM3U(pl) {
  const lines = ['#EXTM3U'];
  for (const k of pl.keys) {
    const it = MAP.get(k);
    if (!it) continue;
    lines.push(`#EXTINF:${Math.round(itemContentDur(it))},${it.artist || ''} - ${it.name}`);
    lines.push(it.path || it.fileName || it.name);
  }
  const blob = new Blob([lines.join('\r\n')], { type: 'audio/x-mpegurl;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = (pl.name || 'playlist').replace(/[\\/:*?"<>|]/g, '-') + '.m3u';
  document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
  toast('فایل M3U آماده شد');
}

async function importM3U(file) {
  try {
    const text = await file.text();
    const lines = text.split(/\r?\n/);
    const entries = [];
    let meta = null;
    for (const line of lines) {
      if (!line.trim()) continue;
      if (line.startsWith('#EXTINF:')) {
        const m = line.match(/#EXTINF:([^,]*),(.*)/);
        meta = m ? { dur: Number(m[1]) || 0, label: m[2].trim() } : null;
      } else if (!line.startsWith('#')) {
        entries.push({ path: line.trim(), label: meta ? meta.label : '', dur: meta ? meta.dur : 0 });
        meta = null;
      }
    }
    const keys = [];
    let missing = 0;
    for (const e of entries) {
      const base = e.path.split(/[\\/]/).pop().replace(/\.[^.]+$/, '');
      let it = libraryItems().find(x => x.path === e.path || x.fileName === e.path.split(/[\\/]/).pop() || x.name === base || norm(x.name) === norm(base));
      if (!it && e.label) {
        const parts = e.label.split(' - ');
        const artist = parts.length > 1 ? parts.slice(0, -1).join(' - ') : '';
        const title = parts.length > 1 ? parts[parts.length - 1] : e.label;
        it = libraryItems().find(x => norm(x.name) === norm(title) && (!artist || norm(x.artist) === norm(artist)));
      }
      if (it) keys.push(it.key); else missing++;
    }
    if (!keys.length) { toast('هیچ آهنگی از فایل M3U پیدا نشد'); return; }
    const pl = { id: 'pl' + Date.now().toString(36), name: fileBase(file.name) || 'M3U', keys: [...new Set(keys)], createdAt: Date.now(), updatedAt: Date.now() };
    STORE.playlists.push(pl); saveStore(); renderSidebarPlaylists(); navigate('playlist/' + encodeURIComponent(pl.id));
    toast(fa(pl.keys.length) + ' آهنگ وارد شد' + (missing ? ' · ' + fa(missing) + ' پیدا نشد' : ''));
  } catch (e) { toast('فایل M3U معتبر نیست'); }
}

function exportBackup() {
  const data = JSON.stringify({ app: 'nova-player', version: 3, exportedAt: new Date().toISOString(), store: STORE }, null, 2);
  const blob = new Blob([data], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'nova-backup.json';
  document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
  toast('پشتیبان دانلود شد');
}
async function importBackup(file) {
  try {
    const j = JSON.parse(await file.text());
    if (!j || j.app !== 'nova-player' || !j.store) throw new Error('bad');
    const clean = sanitizeStore(j.store);
    Object.assign(STORE, clean);
    STORE.schema = 3;
    saveStoreNow();
    applyTheme();
    AE.init(); AE.setEQ(STORE.eq.gains); AE.setBass(!!STORE.bass);
    applyVolume();
    restoreSession();
    render();
    toast('پشتیبان وارد شد');
  } catch (e) { toast('فایل پشتیبان معتبر نیست'); }
}

async function doAction(action, el) {
  switch (action) {
    case 'add-files': $('fileInput').click(); break;
    case 'add-folder': $('folderInput').click(); break;
    case 'scan-device': scanDeviceLibrary(false); break;
    case 'permission': if (hasBridge('requestAudioPermission')) AndroidBridge.requestAudioPermission(); break;
    case 'app-settings': bridgeCall('openAppSettings'); break;
    case 'play-context': playContext(false); break;
    case 'shuffle-context': playContext(true); break;
    case 'select-mode': UI.selectMode = !UI.selectMode; if (!UI.selectMode) UI.selection.clear(); render(); break;
    case 'sort-dir': STORE.ui.sortDir = STORE.ui.sortDir === -1 ? 1 : -1; saveStore(); render(); toast(STORE.ui.sortDir === -1 ? 'مرتب‌سازی نزولی' : 'مرتب‌سازی صعودی'); break;
    case 'show-added': STORE.ui.sort = 'added'; STORE.ui.sortDir = -1; saveStore(); navigate('library/songs'); break;
    case 'show-recent': STORE.ui.sort = 'recent'; STORE.ui.sortDir = -1; saveStore(); navigate('library/songs'); break;
    case 'new-playlist': createPlaylist(); break;
    case 'back': goBack(); break;
    case 'viz-full': {
      const stage = $('vizStage');
      if (!stage) break;
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
      else if (stage.requestFullscreen) stage.requestFullscreen().catch(() => toast('حالت تمام‌صفحه در این مرورگر ممکن نیست'));
      else toast('حالت تمام‌صفحه در این مرورگر ممکن نیست');
      break;
    }
    case 'now': navigate('now'); break;
    case 'queue': navigate('queue'); break;
    case 'lyrics': navigate('lyrics'); break;
    case 'visuals': navigate('visuals'); break;
    case 'fetch-lyrics': await fetchLyrics(); render(); break;
    case 'save-queue': {
      if (!PLAYER.queue.length) { toast('صف خالی است'); break; }
      promptDialog('ذخیره صف', 'نام پلی‌لیست', 'صف پخش', 'ذخیره', name => {
        const pl = { id: 'pl' + Date.now().toString(36), name, keys: PLAYER.queue.slice(), createdAt: Date.now(), updatedAt: Date.now() };
        STORE.playlists.push(pl); saveStore(); renderSidebarPlaylists(); navigate('playlist/' + encodeURIComponent(pl.id));
      });
      break;
    }
    case 'clear-queue': confirmDialog('پاک کردن صف', 'همه آهنگ‌های صف حذف شوند؟ پخش متوقف می‌شود.', 'پاک کن', () => PLAYER.clearQueue()); break;
    case 'queue-remove': PLAYER.queueRemove(Number(el.dataset.index)); break;
    case 'queue-move': {
      const from = Number(el.dataset.index);
      const to = from + Number(el.dataset.dir);
      if (to > PLAYER.qIndex && to < PLAYER.queue.length) PLAYER.queueMove(from, to);
      break;
    }
    case 'reset-hidden': STORE.hidden = []; saveStore(); if (hasBridge('getAudioLibrary')) scanDeviceLibrary(true); render(); toast('آهنگ‌های پنهان بازنشانی شد'); break;
    case 'export-backup': exportBackup(); break;
    case 'import-backup': $('backupInput').click(); break;
    case 'import-m3u': $('m3uInput').click(); break;
    case 'repair-missing': repairMissing(el.dataset.pl || ''); break;
    case 'remove-missing-key': {
      const pl = STORE.playlists.find(p => p.id === el.dataset.pl);
      if (pl) { pl.keys = pl.keys.filter(k => k !== el.dataset.key); pl.updatedAt = Date.now(); saveStore(); render(); toast('کلید گم‌شده حذف شد'); }
      break;
    }
    case 'add-songs': { const pl = STORE.playlists.find(p => p.id === el.dataset.pl); if (pl) addSongsDialog(pl); break; }
    case 'edit-done': UI.editPlaylist = false; render(); break;
    case 'edit-playlist': UI.editPlaylist = true; render(); break;
    case 'pl-move': {
      const pl = STORE.playlists.find(p => p.id === UI.currentPlaylistId);
      const key = el.dataset.key, dir = Number(el.dataset.dir);
      if (!pl) break;
      const i = pl.keys.indexOf(key), j = i + dir;
      if (i < 0 || j < 0 || j >= pl.keys.length) break;
      pl.keys.splice(j, 0, pl.keys.splice(i, 1)[0]); pl.updatedAt = Date.now(); saveStore(); render();
      break;
    }
    case 'remove-from-playlist': {
      const pl = STORE.playlists.find(p => p.id === el.dataset.pl);
      if (pl) { pl.keys = pl.keys.filter(k => k !== el.dataset.key); pl.updatedAt = Date.now(); saveStore(); render(); }
      break;
    }
    case 'playlist-menu': { const pl = STORE.playlists.find(p => p.id === el.dataset.pl); playlistMenu(pl); break; }
    case 'search-more': UI.searchMore = true; render(); break;
    case 'clear-recent-searches': STORE.ui.recentSearches = []; saveStore(); render(); toast('جستجوهای اخیر پاک شد'); break;
    case 'focus-main': focusMain(); break;
    case 'mute': toggleMute(); break;
    default: break;
  }
}

function setupGlobalEvents() {
  // کاورهای گم‌شده (آلبوم‌های بدون art در MediaStore) به‌جای آیکون شکسته، دیسک/پس‌زمینه نشان دهند
  document.addEventListener('error', e => {
    const img = e.target;
    if (!img || img.tagName !== 'IMG') return;
    const mode = img.dataset.artFallback;
    if (!mode) return;
    if (mode === 'disc') {
      const span = document.createElement('span');
      span.className = img.className || 'art-fallback';
      span.classList.add('art-fallback');
      span.setAttribute('aria-hidden', 'true');
      span.innerHTML = icon('disc');
      img.replaceWith(span);
    } else {
      img.remove();
    }
  }, true);
  document.addEventListener('click', e => {
    const sel = e.target.closest('[data-select]');
    if (sel) { e.preventDefault(); toggleSelection(sel.dataset.select); return; }
    const bulk = e.target.closest('[data-bulk]');
    if (bulk) { e.preventDefault(); bulkAction(bulk.dataset.bulk); return; }
    const menu = e.target.closest('[data-menu]');
    if (menu) { e.preventDefault(); trackActions(menu.dataset.menu, UI.currentPlaylistId); return; }
    const action = e.target.closest('[data-action]');
    if (action) { e.preventDefault(); doAction(action.dataset.action, action); return; }
    const theme = e.target.closest('[data-theme-set]');
    if (theme) { e.preventDefault(); setTheme(theme.dataset.themeSet); return; }
    const hz = e.target.closest('[data-theme-set-hz]');
    if (hz) { e.preventDefault(); setHz(Number(hz.dataset.themeSetHz)); return; }
    const speed = e.target.closest('[data-speed]');
    if (speed) { e.preventDefault(); setSpeed(Number(speed.dataset.speed)); return; }
    const xf = e.target.closest('[data-xf]');
    if (xf) { e.preventDefault(); STORE.crossfade = Number(xf.dataset.xf); saveStore(); render(); toast('کراس‌فید: ' + (STORE.crossfade ? fa(STORE.crossfade) + ' ثانیه' : 'خاموش')); return; }
    const sleep = e.target.closest('[data-sleep]');
    if (sleep) { e.preventDefault(); SLEEP.set(sleep.dataset.sleep); render(); return; }
    const quality = e.target.closest('[data-quality]');
    if (quality) { e.preventDefault(); STORE.settings.quality = quality.dataset.quality; saveStore(); render(); return; }
    const eq = e.target.closest('[data-eq]');
    if (eq) { e.preventDefault(); setEQPreset(eq.dataset.eq); return; }
    const viz = e.target.closest('[data-viz]');
    if (viz) { e.preventDefault(); UI.vizPreset = viz.dataset.viz; if (route.name === 'visuals') render(); return; }
    const forget = e.target.closest('[data-search-forget]');
    if (forget) { e.preventDefault(); const q = forget.dataset.searchForget; STORE.ui.recentSearches = STORE.ui.recentSearches.filter(x => x !== q); saveStore(); render(); return; }
    const chip = e.target.closest('[data-search-chip]');
    if (chip) { e.preventDefault(); const q = chip.dataset.searchChip; if (q) { const r = STORE.ui.recentSearches.filter(x => x !== q); r.unshift(q); STORE.ui.recentSearches = r.slice(0, 8); saveStore(); } navigate(q ? 'search?q=' + encodeURIComponent(q) : 'search'); return; }
    const lyric = e.target.closest('[data-lyric]');
    if (lyric) { e.preventDefault(); const i = Number(lyric.dataset.lyric); if (LYRICS.lines[i]) PLAYER.seekContent(LYRICS.lines[i].t); return; }
    const row = e.target.closest('[data-row]');
    if (row) {
      if (UI.selectMode) { toggleSelection(row.dataset.row); return; }
      if (UI.editPlaylist) return;
      const key = row.dataset.row;
      const it = MAP.get(key);
      if (!it) return;
      const keys = UI.contextKeys.length ? UI.contextKeys : [key];
      PLAYER.playKeys(keys, key, UI.contextLabel || 'کتابخانه');
    }
  });

  document.addEventListener('submit', e => {
    const form = e.target.closest('[data-search-form]');
    if (!form) return;
    e.preventDefault();
    const inp = form.querySelector('input');
    const q = inp ? inp.value.trim() : '';
    if (q) { const r = STORE.ui.recentSearches.filter(x => x !== q); r.unshift(q); STORE.ui.recentSearches = r.slice(0, 8); saveStore(); }
    navigate(q ? 'search?q=' + encodeURIComponent(q) : 'search');
  });

  $('themeBtn').addEventListener('click', () => {
    const current = document.documentElement.dataset.theme;
    setTheme(current === 'dark' ? 'light' : 'dark');
  });
  const gs = $('globalSearch');
  if (gs) gs.addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); const q = gs.value.trim(); if (q) { const r = STORE.ui.recentSearches.filter(x => x !== q); r.unshift(q); STORE.ui.recentSearches = r.slice(0, 8); saveStore(); } navigate(q ? 'search?q=' + encodeURIComponent(q) : 'search'); }
  });
  $('fileInput').addEventListener('change', e => { const f = [...e.target.files]; e.target.value = ''; if (f.length) importAudioFiles(f, 'فایل‌های من'); });
  $('folderInput').addEventListener('change', e => {
    const f = [...e.target.files]; e.target.value = '';
    if (!f.length) return;
    const rel = f[0].webkitRelativePath || '';
    importAudioFiles(f, rel ? dirname(rel) || 'پوشه' : 'پوشه');
  });
  $('m3uInput').addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; if (f) importM3U(f); });
  $('backupInput').addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; if (f) importBackup(f); });

  document.addEventListener('keydown', e => {
    const tag = (e.target && e.target.tagName) || '';
    if (e.key === 'Escape') {
      if ($('modal').open) { closeDialog(); return; }
      if (UI.selectMode) { UI.selectMode = false; UI.selection.clear(); render(); return; }
      if (UI.editPlaylist) { UI.editPlaylist = false; render(); return; }
      if (route.name !== 'home') { goBack(); return; }
      return;
    }
    if ($('modal').open) return;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    // Space/Enter روی دکمه‌ها و لینک‌ها باید رفتار بومی خودشان را داشته باشند
    if ((tag === 'BUTTON' || tag === 'A') && (e.key === ' ' || e.key === 'Enter')) return;
    const rowTarget = e.target.closest && e.target.closest('[data-row]');
    if (rowTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); rowTarget.click(); return; }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); navigate('search'); setTimeout(() => { const s = $('searchInput'); if (s) s.focus(); }, 60); return; }
    const k = e.key;
    if (k === ' ' || k.toLowerCase() === 'k') { e.preventDefault(); PLAYER.toggle(); }
    else if (k === 'ArrowLeft' || k.toLowerCase() === 'j') { e.preventDefault(); PLAYER.seekContent(PLAYER.contentPos() - 10); }
    else if (k === 'ArrowRight' || k.toLowerCase() === 'l') { e.preventDefault(); PLAYER.seekContent(PLAYER.contentPos() + 10); }
    else if (k === 'ArrowUp') { e.preventDefault(); STORE.volume = clamp((STORE.volume || 0) + 0.05, 0, 1); STORE.muted = false; saveStore(); AE.init(); AE.setVol(STORE.volume); updatePlayerUI(); }
    else if (k === 'ArrowDown') { e.preventDefault(); STORE.volume = clamp((STORE.volume || 0) - 0.05, 0, 1); saveStore(); AE.init(); AE.setVol(STORE.volume); updatePlayerUI(); }
    else if (k.toLowerCase() === 'm') $('pMute').click();
    else if (k.toLowerCase() === 's') PLAYER.toggleShuffle();
    else if (k.toLowerCase() === 'r') PLAYER.cycleRepeat();
    else if (k.toLowerCase() === 'f') PLAYER.favorite();
    else if (k.toLowerCase() === 'n') PLAYER.next(false);
    else if (k.toLowerCase() === 'p') PLAYER.prev();
    else if (k.toLowerCase() === 'y') navigate('lyrics');
    else if (k.toLowerCase() === 'v') navigate('visuals');
    else if (k === '/') { e.preventDefault(); navigate('search'); setTimeout(() => { const s = $('searchInput'); if (s) s.focus(); }, 60); }
  });

  window.addEventListener('hashchange', render);
  if (window.matchMedia) {
    const mq = matchMedia('(prefers-color-scheme: dark)');
    if (mq.addEventListener) mq.addEventListener('change', () => { if (STORE.settings.theme === 'system') applyTheme(); });
  }
  window.addEventListener('beforeunload', () => { saveStoreNow(); PLAYER.saveSession(); });
}

/* ---------------------------------------------------------------- native --- */
function setupNativeBridge() {
  let deviceStream = [];
  window.__nativeReady = () => { render(); };
  window.__deviceLibrary = arr => {
    try { addDeviceItems(Array.isArray(arr) ? arr : []); } catch (e) {}
    if (route.name === 'home' || route.name === 'files' || route.name === 'library') render();
  };
  // انتقال تکه‌تکهٔ کتابخانهٔ MediaStore: از یک evaluateJavascript غول‌آسا جلوگیری می‌کند
  window.__deviceLibraryStart = total => {
    deviceStream = [];
    UI.deviceState = 'loading';
    UI.deviceError = '';
    if (route.name === 'files') render();
  };
  window.__deviceLibraryChunk = arr => {
    if (!Array.isArray(arr)) return;
    for (const t of arr) deviceStream.push(t);
  };
  window.__deviceLibraryDone = total => {
    const arr = deviceStream;
    deviceStream = [];
    UI.deviceState = 'ok';
    UI.deviceError = '';
    addDeviceItems(arr);
    if (arr.length) toast(fa(arr.length) + ' آهنگ از گوشی خوانده شد');
    else toast('آهنگی در گوشی پیدا نشد');
    render();
  };
  window.__deviceLibraryError = () => {
    deviceStream = [];
    UI.deviceState = 'error';
    UI.deviceError = 'خواندن کتابخانهٔ گوشی ممکن نشد؛ دوباره اسکن کن';
    toast(UI.deviceError);
    render();
  };
  window.__devicePermResult = ok => {
    if (ok) toast('دسترسی صدا فعال شد؛ در حال خواندن کتابخانه…');
    else { UI.deviceState = 'idle'; toast('دسترسی به آهنگ‌های گوشی داده نشد'); }
    render();
  };
  window.__openAudioUri = (uri, name) => {
    if (!uri) return;
    const raw = String(uri);
    const proxy = MEDIA_BASE + '/external/' + encodeURIComponent(raw);
    const key = 'imported:' + proxy;
    if (!MAP.has(key)) addItem({
      type: 'imported', key, uri: proxy, name: name || 'فایل خارجی', artist: '', album: '',
      folder: 'باز‌شده از سیستم', path: '', art: null, rawDur: 0, dur: 0, addedAt: Date.now()
    });
    PLAYER.playKeys([key], key, 'فایل خارجی');
    navigate('now');
    render();
  };
  window.__nativeAction = (act, value) => {
    if (act === 'playpause') PLAYER.toggle();
    else if (act === 'play') {
      if (!PLAYER.playing) { if (PLAYER.item()) PLAYER.playCurrent(); else PLAYER.toggle(); }
    }
    else if (act === 'pause') { if (PLAYER.playing) PLAYER.pause(); }
    else if (act === 'next') PLAYER.next(false);
    else if (act === 'prev') PLAYER.prev();
    else if (act === 'seek') PLAYER.seekContent(Number(value) || 0);
    else if (act === 'stop') PLAYER.pause();
  };
  window.__audioFocusLost = mode => {
    // سازگاری با فراخوانی قدیمی: true=duck، false/undefined=loss
    const kind = mode === true || mode === 'duck' ? 'duck' : (mode === 'transient' ? 'transient' : 'loss');
    if (kind === 'duck') {
      if (!PLAYER.playing) return;
      PLAYER._ducked = true;
      AE.fadeTo(0.25, 0.3);
      return;
    }
    if (kind === 'transient') {
      if (!PLAYER.playing) return;
      PLAYER._resumeAfterFocus = true;
      PLAYER.pause({ keepFocus: true });
      return;
    }
    // از دست رفتن دائمی فوکوس (یا جدا شدن هدفون): توقف کامل
    PLAYER._resumeAfterFocus = false;
    PLAYER._ducked = false;
    if (PLAYER.playing) PLAYER.pause();
    else AE.fadeReset();
  };
  window.__audioFocusGain = () => {
    const wasDucked = PLAYER._ducked;
    const wasTransient = PLAYER._resumeAfterFocus;
    AE.fadeReset();
    PLAYER._ducked = false;
    if (wasTransient) {
      PLAYER._resumeAfterFocus = false;
      if (!PLAYER.playing && PLAYER.item()) PLAYER.playCurrent();
      return;
    }
    // اگر WebView در حین duck صدای مدیا را خودش pause کرده بود، دوباره ادامه بده
    if (wasDucked && PLAYER.playing) {
      const a = $('audioEl');
      if (a && a.paused && a.src) { try { a.play().catch(() => {}); } catch (e) {} }
    }
  };
  window.__onBack = fromNative => {
    if ($('modal').open) { closeDialog(); return true; }
    if (UI.selectMode) { UI.selectMode = false; UI.selection.clear(); render(); return true; }
    if (UI.editPlaylist) { UI.editPlaylist = false; render(); return true; }
    if (route.name !== 'home') { goBack(); return true; }
    if (fromNative && hasBridge('finishApp')) bridgeCall('finishApp');
    return false;
  };
}

/* ------------------------------------------------------------------ boot --- */
function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  if (location.hostname === 'appassets.androidplatform.net') return;
  const secureWeb = location.protocol === 'https:' ||
    ['localhost', '127.0.0.1'].includes(location.hostname);
  if (!secureWeb || location.protocol === 'file:') return;
  navigator.serviceWorker.register('sw.js', { scope: './' }).catch(() => {});
}

async function boot() {
  applyTheme();
  loadVizTokens();
  setupMediaEvents();
  setupMediaSession();
  setupPlayer();
  setupDialogs();
  setupGlobalEvents();
  setupNativeBridge();
  await loadDeviceCache();
  await loadLocalLibrary();
  restoreSession();
  applyVolume();
  render();
  updatePlayerUI();
  registerServiceWorker();
  setInterval(() => { if (PLAYER.item()) updateMediaSession(); }, 2000);
  if (matchMedia('(display-mode: standalone)').matches && !location.hash) location.replace('#/home');
}
boot();
