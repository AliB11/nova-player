/* ============================================================================
   Nova Player 2.0 — pages
   ============================================================================ */

function pageHead(title, sub, actions = '') {
  return `<div class="page-head"><div class="page-head__text"><h1>${esc(title)}</h1>${sub ? `<p class="page-head__sub">${esc(sub)}</p>` : ''}</div>${actions ? `<div class="page-head__actions">${actions}</div>` : ''}</div>`;
}
function libraryStats() {
  const all = libraryItems();
  return {
    all,
    local: all.filter(i => i.type === 'local'),
    device: all.filter(i => i.type === 'device'),
    playlists: STORE.playlists,
    missing: allMissingKeys()
  };
}
function addFilesBtn(primary, compact) {
  const label = compact ? '<span class="btn__label">افزودن فایل</span>' : 'افزودن فایل';
  return `<button class="btn ${primary ? 'btn--primary' : 'btn--secondary'}${compact ? ' btn--quiet' : ''}" type="button" data-action="add-files" aria-label="افزودن فایل"${compact ? ' title="افزودن فایل"' : ''}>${icon('plus')}${label}</button>`;
}
function scanBtn(compact) {
  if (!hasBridge('getAudioLibrary') && !hasBridge('requestLibraryRefresh')) return '';
  const label = compact ? '<span class="btn__label">اسکن گوشی</span>' : 'اسکن گوشی';
  return `<button class="btn btn--secondary${compact ? ' btn--quiet' : ''}" type="button" data-action="scan-device" aria-label="اسکن گوشی"${compact ? ' title="اسکن گوشی"' : ''}>${icon('scan')}${label}</button>`;
}
function backLink(label) {
  return `<button class="back-link" type="button" data-action="back">${icon('chevron')}<span>${esc(label || 'بازگشت')}</span></button>`;
}
function heroBlock({ eyebrow, title, meta, art, actions = '', round = false, back = 'بازگشت' }) {
  return `${backLink(back)}
    <div class="hero">
      <div class="hero__art${round ? ' artist-art' : ''}">${art}</div>
      <div class="hero__body">
        <div class="hero__eyebrow">${esc(eyebrow)}</div>
        <h1>${esc(title)}</h1>
        <div class="hero__meta">${meta || ''}</div>
      </div>
      ${actions ? `<div class="hero__actions">${actions}</div>` : ''}
    </div>`;
}
function songsList(items) {
  if (!items.length) return '';
  return `<div class="list">${items.map(it => rowHTML(it)).join('')}</div>`;
}
function groupBy(items, fn) {
  const map = new Map();
  for (const it of items) {
    const k = fn(it);
    if (!map.has(k)) map.set(k, []);
    map.get(k).push(it);
  }
  return map;
}
function shuffleArray(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
function liveFilterLib(q) {
  const box = $('libList');
  if (!box) return;
  const n = norm(q);
  let shown = 0;
  box.querySelectorAll('.row, .album-card, .queue-row').forEach(el => {
    const hit = !n || norm(el.textContent || '').includes(n);
    el.hidden = !hit;
    if (hit) shown++;
  });
  const note = $('libEmptyNote');
  if (note) note.hidden = !(n && shown === 0);
}
function moreRow(total, shown, label) {
  if (total <= shown) return '';
  return `<div class="search-more"><span class="meta muted">نمایش ${fa(shown)} از ${fa(total)} ${label}</span><button class="btn btn--secondary" type="button" data-action="search-more">نمایش بقیه</button></div>`;
}
const EQ_PRESET_FA = { flat: 'تخت', bass: 'بیس', vocal: 'آواز', rock: 'راک', pop: 'پاپ', jazz: 'جاز', classical: 'کلاسیک', electronic: 'الکترونیک', treble: 'تریبل', custom: 'سفارشی' };
function playContext(shuffle) {
  const keys = UI.contextKeys;
  if (!keys.length) { toast('چیزی برای پخش نیست'); return; }
  const list = shuffle ? shuffleArray(keys) : keys;
  PLAYER.playKeys(list, list[0], UI.contextLabel || 'کتابخانه');
}

/* ------------------------------------------------------------------ home --- */
function pageHome() {
  const { all, local, device } = libraryStats();
  const allSorted = sortItems(all);
  extendContext(allSorted.map(i => i.key), 'کتابخانه');
  const current = PLAYER.item();
  const recent = all.slice().sort((a, b) => ((STORE.stats[b.key] || {}).last || 0) - ((STORE.stats[a.key] || {}).last || 0));
  const recentItems = (recent.some(i => (STORE.stats[i.key] || {}).last) ? recent : allSorted)
    .filter(i => !current || i.key !== current.key).slice(0, 8);
  const favs = all.filter(i => STORE.favorites.includes(i.key)).slice(0, 8);
  const added = all.filter(i => Number(i.addedAt) > 0).sort((a, b) => (Number(b.addedAt) || 0) - (Number(a.addedAt) || 0)).slice(0, 8);
  const subtitle = all.length ? `${fa(all.length)} آهنگ · ${fa(local.length)} فایل محلی${device.length ? ' · ' + fa(device.length) + ' آهنگ گوشی' : ''}` : 'هنوز آهنگی اضافه نشده';
  if (!all.length) {
    return pageHead('خانه', subtitle) + `<div class="surface">${emptyHTML('کتابخانه هنوز خالی است', 'فایل‌های صوتی را اضافه کن یا کتابخانه گوشی را اسکن کن. فایل‌های وب در حافظه اپ می‌مانند.', `${addFilesBtn(true)}<button class="btn btn--secondary" type="button" data-action="add-folder">افزودن پوشه</button>${scanBtn()}`)}</div>`;
  }
  const actions = `${addFilesBtn(false)}${scanBtn()}<button class="btn btn--primary" type="button" data-action="play-context">${icon('play', 'icon--solid')}پخش کتابخانه</button>`;
  let html = pageHead('خانه', subtitle, actions);
  if (current) {
    const playing = PLAYER.playing;
    html += `<section class="section section--first"><div class="continue-card" data-row="${esc(current.key)}" tabindex="0" role="group" aria-label="ادامهٔ ${esc(current.name)}">
      <div class="continue-card__art">${artHTML(current, 'cover')}</div>
      <div class="continue-card__body">
        <div class="continue-card__eyebrow">${playing ? 'در حال پخش' : 'ادامهٔ پخش'}</div>
        <div class="continue-card__title">${esc(current.name)}</div>
        <div class="continue-card__meta">${esc(current.artist || '')}${current.album ? ' · ' + esc(current.album) : ''}</div>
        <div class="continue-card__bar" aria-hidden="true"><span id="homeProgress"></span></div>
      </div>
      <div class="continue-card__actions">
        <button class="btn btn--primary" type="button" data-action="now">${icon('play', 'icon--solid')}صفحه پخش</button>
        <button class="icon-btn" type="button" data-menu="${esc(current.key)}" aria-label="گزینه‌های ${esc(current.name)}">${icon('more')}</button>
      </div>
    </div></section>`;
  }
  if (recentItems.length) {
    html += `<section class="section"><div class="section-head"><div class="section-head__title"><h2>اخیراً پخش‌شده</h2></div><button class="section-head__action" type="button" data-action="show-recent">همه ›</button></div><div class="shelf">${recentItems.map(trackCard).join('')}</div></section>`;
  }
  if (added.length) {
    html += `<section class="section"><div class="section-head"><div class="section-head__title"><h2>تازه افزوده‌شده</h2></div><button class="section-head__action" type="button" data-action="show-added">همه تازه‌ها ›</button></div><div class="shelf">${added.map(trackCard).join('')}</div></section>`;
  }
  if (favs.length) {
    html += `<section class="section"><div class="section-head"><div class="section-head__title"><h2>علاقه‌مندی‌ها</h2></div><a class="section-head__action" href="#/library/favorites">همه ›</a></div><div class="shelf">${favs.map(trackCard).join('')}</div></section>`;
  }
  if (STORE.playlists.length) {
    html += `<section class="section"><div class="section-head"><div class="section-head__title"><h2>پلی‌لیست‌ها</h2></div><a class="section-head__action" href="#/playlists">مدیریت ›</a></div><div class="shelf shelf--cards">${STORE.playlists.slice(0, 8).map(playlistCard).join('')}</div></section>`;
  }
  if (hasBridge() && (!hasBridge('hasAudioPermission') || !AndroidBridge.hasAudioPermission())) {
    html += `<section class="section"><div class="callout callout--warning">${icon('alert')}<span>برای دیدن آهنگ‌های گوشی، دسترسی صدا لازم است.</span></div><div class="inline" style="margin-block-start:var(--space-2)"><button class="btn btn--primary" type="button" data-action="permission">اجازه می‌دهم</button><button class="btn btn--secondary" type="button" data-action="app-settings">تنظیمات اندروید</button></div></section>`;
  }
  return html;
}

/* --------------------------------------------------------------- library --- */
function sortGroupEntries(entries, labelOf, itemsOf) {
  const sort = STORE.ui.sort || 'title';
  const dir = STORE.ui.sortDir === -1 ? -1 : 1;
  const text = (a, b) => String(a || '').localeCompare(String(b || ''), 'fa', { numeric: true, sensitivity: 'base' });
  const metric = items => {
    if (sort === 'added') return Math.max(0, ...items.map(it => Number(it.addedAt) || 0));
    if (sort === 'recent') return Math.max(0, ...items.map(it => Number((STORE.stats[it.key] || {}).last) || 0));
    if (sort === 'plays') return items.reduce((sum, it) => sum + (Number((STORE.stats[it.key] || {}).plays) || 0), 0);
    if (sort === 'duration') return items.reduce((sum, it) => sum + itemContentDur(it), 0);
    return 0;
  };
  return entries.slice().sort((ga, gb) => {
    const a = itemsOf(ga), b = itemsOf(gb);
    let d = 0;
    if (['added', 'recent', 'plays', 'duration'].includes(sort)) d = metric(a) - metric(b);
    else if (sort === 'artist') d = text(a[0]?.artist, b[0]?.artist);
    else if (sort === 'folder') d = text(a[0]?.folder, b[0]?.folder);
    else d = text(labelOf(ga), labelOf(gb));
    if (!d) d = text(labelOf(ga), labelOf(gb));
    return d * dir;
  });
}

function pageLibrary(tab) {
  const allowed = ['songs', 'favorites', 'albums', 'artists', 'folders'];
  if (!allowed.includes(tab)) tab = 'songs';
  STORE.ui.libraryTab = tab; saveStore();
  const base = libraryItems();
  const all = sortItems(tab === 'favorites' ? base.filter(i => STORE.favorites.includes(i.key)) : base);
  const counts = libraryStats();
  const favCount = base.filter(i => STORE.favorites.includes(i.key)).length;
  extendContext(all.map(i => i.key), tab === 'favorites' ? 'علاقه‌مندی‌ها' : 'کتابخانه');
  const actions = `<button class="btn btn--primary" type="button" data-action="play-context" ${all.length ? '' : 'disabled'}>${icon('play', 'icon--solid')}پخش</button><button class="btn btn--secondary" type="button" data-action="shuffle-context" ${all.length ? '' : 'disabled'}>${icon('shuffle')}تصادفی</button>`;
  let html = pageHead('کتابخانه', tab === 'favorites' ? `${fa(all.length)} آهنگ مورد علاقه` : `${fa(all.length)} آهنگ · ${fa(counts.playlists.length)} پلی‌لیست`, actions);
  html += `<div class="tabs" role="tablist" aria-label="نمای کتابخانه">
    ${[['songs', 'آهنگ‌ها'], ['favorites', 'علاقه‌مندی‌ها'], ['albums', 'آلبوم‌ها'], ['artists', 'خواننده‌ها'], ['folders', 'پوشه‌ها']].map(([k, n]) => {
      const c = k === 'songs' ? base.length : k === 'favorites' ? favCount : k === 'albums' ? new Set(base.map(i => albumKeyOf(i))).size : k === 'artists' ? new Set(base.map(i => i.artist || 'بدون خواننده')).size : new Set(base.map(i => i.folder || 'فایل‌های من')).size;
      return `<a class="tab ${tab === k ? 'is-active' : ''}" role="tab" aria-selected="${tab === k ? 'true' : 'false'}" href="#/library/${k}">${n}<span class="tab__count">${fa(c)}</span></a>`;
    }).join('')}</div>`;
  const dirLabel = STORE.ui.sortDir === -1 ? 'نزولی' : 'صعودی';
  const selectLabel = UI.selectMode ? 'پایان انتخاب' : 'انتخاب';
  html += `<div class="lib-controls">
    <label class="search-field">${icon('search')}<input id="libSearch" type="search" placeholder="جستجو در کتابخانه…" aria-label="جستجو در کتابخانه"></label>
    <div class="lib-controls__group">
      <label class="select-field"><span class="select-field__label">مرتب‌سازی</span>
        <select class="select" id="sortSel" aria-label="مرتب‌سازی">
          ${[['title', 'نام'], ['artist', 'خواننده'], ['album', 'آلبوم'], ['folder', 'پوشه'], ['added', 'زمان افزودن'], ['recent', 'آخرین پخش'], ['plays', 'تعداد پخش'], ['duration', 'مدت']].map(([v, n]) => `<option value="${v}" ${STORE.ui.sort === v ? 'selected' : ''}>${n}</option>`).join('')}
        </select>${icon('chevron')}
      </label>
      <button class="icon-btn icon-btn--control" type="button" data-action="sort-dir" aria-label="${dirLabel}" title="${dirLabel}"><span class="icon-btn__rot" style="transform:rotate(${STORE.ui.sortDir === -1 ? '90' : '-90'}deg)">${icon('chevron')}</span></button>
      <button class="btn btn--secondary btn--quiet${UI.selectMode ? ' is-active' : ''}" type="button" data-action="select-mode" aria-label="${selectLabel}" title="${selectLabel}">${icon('check')}<span class="btn__label">${selectLabel}</span></button>
      ${addFilesBtn(false, true)}${scanBtn(true)}
    </div>
  </div>`;
  html += selectionBar();
  if (!all.length) {
    const empty = tab === 'favorites'
      ? emptyHTML('هنوز آهنگی را دوست نداشته‌ای', 'از منوی هر آهنگ گزینهٔ «افزودن به علاقه‌مندی‌ها» را بزن یا قلب صفحهٔ پخش را لمس کن.', `<a class="btn btn--secondary" href="#/library/songs">همه آهنگ‌ها</a>`)
      : emptyHTML('کتابخانه خالی است', 'فایل‌ها را اضافه کن یا کتابخانه گوشی را اسکن کن.', `${addFilesBtn(true)}<button class="btn btn--secondary" type="button" data-action="add-folder">افزودن پوشه</button>${scanBtn()}`);
    html += `<div class="surface">${empty}</div>`;
    UI.after = () => {
      const s = $('libSearch'); if (s) s.addEventListener('keydown', e => { if (e.key === 'Enter' && s.value.trim()) navigate('search?q=' + encodeURIComponent(s.value.trim())); });
    };
    return html;
  }
  html += `<div id="libList">`;
  if (tab === 'songs' || tab === 'favorites') {
    html += songsList(all);
  } else if (tab === 'albums') {
    const groups = groupBy(all, albumKeyOf);
    const entries = sortGroupEntries([...groups.values()], g => g[0].album || 'بدون آلبوم', g => g);
    html += `<div class="card-grid">${entries.map(g => albumCard(g[0], { count: g.length })).join('')}</div>`;
  } else if (tab === 'artists') {
    const groups = groupBy(all, i => i.artist || 'بدون خواننده');
    const entries = sortGroupEntries([...groups.values()], g => g[0].artist || 'بدون خواننده', g => g);
    html += `<div class="card-grid">${entries.map(g => {
      const name = g[0].artist || 'بدون خواننده';
      return `<a class="album-card" href="#/artist/${encodeURIComponent(name)}"><span class="album-card__art artist-art">${artHTML(g[0], 'cover')}</span><span class="album-card__title">${esc(name)}</span><span class="album-card__meta">${fa(g.length)} آهنگ</span></a>`;
    }).join('')}</div>`;
  } else {
    const groups = groupBy(all, i => i.folder || 'فایل‌های من');
    const entries = sortGroupEntries([...groups.entries()].map(([name, items]) => ({ name, items })), g => g.name, g => g.items);
    html += `<div class="list">${entries.map(g => `<a class="row" href="#/folder/${encodeURIComponent(g.name)}" data-link><span class="row__art">${icon('folder')}</span><span class="row__body"><span class="row__title">${esc(g.name)}</span><span class="row__meta">${fa(g.items.length)} آهنگ</span></span><span class="row__duration">›</span></a>`).join('')}</div>`;
  }
  html += `</div><p class="meta muted" id="libEmptyNote" hidden>موردی با این عبارت در این نما پیدا نشد؛ Enter را بزن تا همه‌جا جستجو شود.</p>`;
  UI.after = () => {
    const s = $('libSearch');
    if (s) {
      s.addEventListener('input', () => liveFilterLib(s.value));
      s.addEventListener('keydown', e => { if (e.key === 'Enter' && s.value.trim()) { e.preventDefault(); navigate('search?q=' + encodeURIComponent(s.value.trim())); } });
    }
    const sort = $('sortSel');
    if (sort) sort.addEventListener('change', () => {
      STORE.ui.sort = sort.value;
      STORE.ui.sortDir = ['added', 'recent', 'plays', 'duration'].includes(sort.value) ? -1 : 1;
      saveStore(); render();
    });
  };
  return html;
}

function albumsFor(key) {
  const i = String(key).lastIndexOf('|');
  const album = i >= 0 ? key.slice(0, i) : key;
  const artist = i >= 0 ? key.slice(i + 1) : '';
  return libraryItems().filter(it => (it.album || 'بدون آلبوم') === album && (it.artist || 'بدون خواننده') === artist);
}
function pageAlbum(key) {
  const items = albumsFor(key);
  if (!items.length) return pageHead('آلبوم', '') + `<div class="surface">${emptyHTML('آلبوم پیدا نشد', 'شاید آهنگ‌های آن حذف شده‌اند.', `<a class="btn btn--secondary" href="#/library/albums">بازگشت</a>`)}</div>`;
  const first = items[0];
  const sorted = sortItems(items);
  extendContext(sorted.map(i => i.key), first.album || 'آلبوم');
  const actions = `<button class="btn btn--primary" type="button" data-action="play-context">${icon('play', 'icon--solid')}پخش</button><button class="btn btn--secondary" type="button" data-action="shuffle-context">${icon('shuffle')}تصادفی</button>`;
  return heroBlock({
    eyebrow: 'آلبوم', title: first.album || 'بدون آلبوم',
    meta: `${esc(first.artist || 'بدون خواننده')} · ${fa(sorted.length)} آهنگ`,
    art: artHTML(first, 'cover'), actions
  }) + songsList(sorted);
}
function pageArtist(key) {
  const artist = key;
  const items = libraryItems().filter(it => (it.artist || 'بدون خواننده') === artist);
  if (!items.length) return pageHead('خواننده', '') + `<div class="surface">${emptyHTML('خواننده پیدا نشد', 'شاید آهنگ‌های آن حذف شده‌اند.', `<a class="btn btn--secondary" href="#/library/artists">بازگشت</a>`)}</div>`;
  const sorted = sortItems(items);
  extendContext(sorted.map(i => i.key), artist || 'خواننده');
  return heroBlock({
    eyebrow: 'خواننده', title: artist || 'بدون خواننده',
    meta: `${fa(sorted.length)} آهنگ`,
    art: artHTML(sorted[0], 'cover'), round: true,
    actions: `<button class="btn btn--primary" type="button" data-action="play-context">${icon('play', 'icon--solid')}پخش</button><button class="btn btn--secondary" type="button" data-action="shuffle-context">${icon('shuffle')}تصادفی</button>`
  }) + songsList(sorted);
}
function pageFolder(path) {
  const items = libraryItems().filter(it => (it.folder || 'فایل‌های من') === path);
  if (!items.length) return pageHead('پوشه', '') + `<div class="surface">${emptyHTML('پوشه خالی است', 'آهنگی در این پوشه نیست.', `<a class="btn btn--secondary" href="#/library/folders">بازگشت</a>`)}</div>`;
  const sorted = sortItems(items);
  extendContext(sorted.map(i => i.key), path);
  return heroBlock({
    eyebrow: 'پوشه', title: path,
    meta: `${fa(sorted.length)} آهنگ`,
    art: icon('folder'),
    actions: `<button class="btn btn--primary" type="button" data-action="play-context">${icon('play', 'icon--solid')}پخش</button><button class="btn btn--secondary" type="button" data-action="shuffle-context">${icon('shuffle')}تصادفی</button>`
  }) + songsList(sorted);
}

/* ------------------------------------------------------------- playlists --- */
function pagePlaylists() {
  const actions = `<button class="btn btn--primary" type="button" data-action="new-playlist">${icon('plus')}پلی‌لیست جدید</button>`;
  let html = pageHead('پلی‌لیست‌ها', `${fa(STORE.playlists.length)} پلی‌لیست`, actions);
  if (!STORE.playlists.length) return html + `<div class="surface">${emptyHTML('هنوز پلی‌لیستی نساخته‌ای', 'از آهنگ‌های کتابخانه پلی‌لیست بساز و آن‌ها را به ترتیب دلخواه بچین.', `<button class="btn btn--primary" type="button" data-action="new-playlist">پلی‌لیست جدید</button>`)}</div>`;
  return html + `<div class="card-grid">${STORE.playlists.map(playlistCard).join('')}</div>`;
}
function pagePlaylist(id) {
  const pl = STORE.playlists.find(p => p.id === id);
  if (!pl) return pageHead('پلی‌لیست', '') + `<div class="surface">${emptyHTML('پلی‌لیست پیدا نشد', 'ممکن است حذف شده باشد.', `<a class="btn btn--secondary" href="#/playlists">همه پلی‌لیست‌ها</a>`)}</div>`;
  UI.currentPlaylistId = pl.id;
  const items = pl.keys.map(k => MAP.get(k)).filter(Boolean);
  const missing = missingPlaylistKeys(pl);
  extendContext(items.map(i => i.key), pl.name);
  const actions = `<button class="btn btn--primary" type="button" data-action="play-context" ${items.length ? '' : 'disabled'}>${icon('play', 'icon--solid')}پخش</button><button class="btn btn--secondary" type="button" data-action="shuffle-context" ${items.length ? '' : 'disabled'}>${icon('shuffle')}تصادفی</button><button class="btn btn--secondary" type="button" data-action="add-songs" data-pl="${esc(pl.id)}">${icon('plus')}افزودن آهنگ</button><button class="btn btn--secondary" type="button" data-action="edit-playlist" data-pl="${esc(pl.id)}">${icon('edit')}ویرایش</button><button class="icon-btn" type="button" data-action="playlist-menu" data-pl="${esc(pl.id)}" aria-label="گزینه‌های پلی‌لیست">${icon('more')}</button>`;
  let html = heroBlock({
    eyebrow: 'پلی‌لیست', title: pl.name,
    meta: `${fa(pl.keys.length)} آهنگ${missing.length ? ' · ' + fa(missing.length) + ' در دسترس نیست' : ''} · ${fmt(playlistDur(pl))}`,
    art: playlistMosaic(pl), actions, back: 'همه پلی‌لیست‌ها'
  });
  if (missing.length) {
    html += `<div class="callout callout--warning" style="margin-block-end:var(--space-3)">${icon('alert')}<span>${fa(missing.length)} آهنگ از حافظه پاک یا جابه‌جا شده‌اند. می‌توانی آن‌ها را از پلی‌لیست حذف کنی.</span><button class="btn btn--danger" type="button" data-action="repair-missing" data-pl="${esc(pl.id)}">حذف گمشده‌ها</button></div>`;
  }
  if (!items.length && !missing.length) {
    html += `<div class="surface">${emptyHTML('این پلی‌لیست خالی است', 'از کتابخانه آهنگ اضافه کن یا همین حالا پلی‌لیست را با آهنگ‌های کتابخانه بساز.', `<button class="btn btn--primary" type="button" data-action="add-songs" data-pl="${esc(pl.id)}">افزودن آهنگ</button>`)}</div>`;
  }
  if (UI.editPlaylist) {
    html += `<div class="surface" style="padding:var(--space-3) var(--space-4);margin-block-end:var(--space-3)"><div class="inline inline--between"><span class="chip chip--accent">حالت ویرایش · جابه‌جایی با کشیدن یا دکمه‌ها</span><button class="btn btn--primary" type="button" data-action="edit-done">پایان ویرایش</button></div></div>`;
    html += `<div class="list">${items.map((it, idx) => `<div class="row row--edit" data-pl-key="${esc(it.key)}" draggable="true">
      <span class="drag-handle">${icon('drag')}</span><span class="row__art">${artHTML(it, 'cover')}</span>
      <span class="row__body"><span class="row__title">${esc(it.name)}</span><span class="row__meta">${esc(it.artist || '')}</span></span>
      <span class="inline"><button class="icon-btn" type="button" data-action="pl-move" data-key="${esc(it.key)}" data-dir="-1" aria-label="بالا">${icon('chevron')}</button><button class="icon-btn" type="button" data-action="pl-move" data-key="${esc(it.key)}" data-dir="1" aria-label="پایین" style="transform:rotate(180deg)">${icon('chevron')}</button><button class="icon-btn" type="button" data-action="remove-from-playlist" data-pl="${esc(pl.id)}" data-key="${esc(it.key)}" aria-label="حذف از پلی‌لیست">${icon('close')}</button></span></div>`).join('')}</div>`;
    UI.after = () => {
      let dragKey = null;
      document.querySelectorAll('[data-pl-key]').forEach(row => {
        row.addEventListener('dragstart', () => { dragKey = row.dataset.plKey; row.classList.add('is-selected'); });
        row.addEventListener('dragend', () => { dragKey = null; row.classList.remove('is-selected'); });
        row.addEventListener('dragover', e => e.preventDefault());
        row.addEventListener('drop', e => {
          e.preventDefault();
          const target = row.dataset.plKey;
          if (!dragKey || dragKey === target) return;
          const from = pl.keys.indexOf(dragKey), to = pl.keys.indexOf(target);
          if (from < 0 || to < 0) return;
          pl.keys.splice(to, 0, pl.keys.splice(from, 1)[0]);
          pl.updatedAt = Date.now(); saveStore(); render();
        });
      });
    };
  } else {
    html += songsList(items);
    if (missing.length) {
      html += `<div class="list" style="margin-block-start:var(--space-3)">${missing.map(k => `<div class="row"><span class="row__art">${icon('alert')}</span><span class="row__body"><span class="row__title">آهنگ در دسترس نیست</span><span class="row__meta">${esc(k)}</span></span><button class="btn btn--secondary" type="button" data-action="remove-missing-key" data-pl="${esc(pl.id)}" data-key="${esc(k)}">حذف از پلی‌لیست</button></div>`).join('')}</div>`;
    }
  }
  return html;
}
function addSongsDialog(pl) {
  const all = sortItems(libraryItems());
  const body = all.length ? `<div class="search-field" style="margin-block-end:var(--space-3)">${icon('search')}<input id="addSongSearch" type="search" placeholder="جستجو…" aria-label="جستجو در آهنگ‌ها"></div>
    <div class="list" id="addSongList" style="max-height:50dvh;overflow:auto">${all.map(it => { const inPl = pl.keys.includes(it.key); return `<label class="row row--select"><input class="row__checkbox" type="checkbox" value="${esc(it.key)}" ${inPl ? 'checked disabled' : ''}><span class="row__art">${artHTML(it, 'cover')}</span><span class="row__body"><span class="row__title">${esc(it.name)}</span><span class="row__meta">${esc(it.artist || '')}${inPl ? ' · در پلی‌لیست' : ''}</span></span></label>`; }).join('')}</div>` : emptyHTML('کتابخانه خالی است', 'اول آهنگ اضافه کن.');
  openDialog('افزودن آهنگ به «' + pl.name + '»', body, `<button class="btn btn--secondary" type="button" data-close>انصراف</button><button class="btn btn--primary" type="button" id="addSongsOk">افزودن</button>`);
  const search = $('addSongSearch');
  if (search) search.addEventListener('input', () => {
    const q = norm(search.value);
    document.querySelectorAll('#addSongList .row').forEach(row => {
      row.style.display = row.textContent.toLowerCase().includes(q) ? '' : 'none';
    });
  });
  $('addSongsOk').addEventListener('click', () => {
    const checked = [...document.querySelectorAll('#addSongList input:checked')].map(i => i.value);
    let n = 0;
    for (const k of checked) { if (MAP.has(k) && !pl.keys.includes(k)) { pl.keys.push(k); n++; } }
    pl.updatedAt = Date.now(); saveStore(); closeDialog(); render();
    toast(n ? fa(n) + ' آهنگ اضافه شد' : 'آهنگی انتخاب نشد');
  });
}

/* ----------------------------------------------------------------- files --- */
function pageFiles() {
  const s = libraryStats();
  const hidden = (STORE.hidden || []).length;
  extendContext(s.all.map(i => i.key), 'کتابخانه');
  const actions = `${addFilesBtn(false)}<button class="btn btn--secondary" type="button" data-action="add-folder">گردآوری پوشه</button>${scanBtn()}`;
  const devicePerm = hasBridge() && hasBridge('hasAudioPermission') && AndroidBridge.hasAudioPermission();
  const deviceMeta = !hasBridge() ? 'فقط در اپ اندروید'
    : UI.deviceState === 'loading' ? 'در حال خواندن کتابخانه…'
    : UI.deviceState === 'error' ? UI.deviceError
    : devicePerm ? `${fa(s.device.length)} آهنگ · دسترسی فعال`
    : 'دسترسی صدا لازم است';
  let html = pageHead('فایل‌ها', 'منابع صدا، فضای ذخیره‌سازی و سلامت کتابخانه', actions);
  html += `<div class="stat-strip" style="margin-block-end:var(--space-6)">
    <div class="stat"><div class="stat__value">${fa(s.all.length)}</div><div class="stat__label">آهنگ در دسترس</div></div>
    <div class="stat"><div class="stat__value">${fa(s.local.length)}</div><div class="stat__label">فایل محلی</div></div>
    <div class="stat"><div class="stat__value">${fa(s.device.length)}</div><div class="stat__label">آهنگ گوشی</div></div>
    <div class="stat"><div class="stat__value" id="storageStat">—</div><div class="stat__label">فضای استفاده‌شده</div></div>
    <div class="stat"><div class="stat__value">${fa(s.missing.length)}</div><div class="stat__label">آهنگ گم‌شده</div></div>
  </div>`;
  html += `<section class="section" style="margin-block-start:0"><div class="section-head"><h2>منابع</h2></div><div class="list">
    <div class="row"><span class="row__art">${icon('folder')}</span><span class="row__body"><span class="row__title">فایل‌های این دستگاه</span><span class="row__meta">${fa(s.local.length)} فایل · در حافظه پایدار اپ</span></span><button class="btn btn--secondary" type="button" data-action="add-files">افزودن</button></div>
    <div class="row"><span class="row__art">${icon('scan')}</span><span class="row__body"><span class="row__title">کتابخانه گوشی</span><span class="row__meta">${deviceMeta}</span></span>${hasBridge() ? `<button class="btn btn--secondary" type="button" data-action="scan-device">${UI.deviceState === 'loading' ? 'در حال خواندن' : 'اسکن'}</button>` : ''}</div>
  </div></section>`;
  if (s.missing.length) {
    html += `<section class="section"><div class="section-head"><h2>سلامت کتابخانه</h2><button class="btn btn--secondary" type="button" data-action="repair-missing">بررسی گم‌شده‌ها</button></div><div class="callout callout--warning">${icon('alert')}<span>${fa(s.missing.length)} کلید در پلی‌لیست‌ها به آهنگی اشاره می‌کند که در دسترس نیست. می‌توانی آن‌ها را از پلی‌لیست حذف کنی یا فایل را دوباره اضافه کنی.</span></div></section>`;
  }
  html += `<section class="section"><div class="section-head"><h2>پشتیبان و انتقال</h2></div><div class="settings-card">
    <div class="setting-row"><div class="setting-row__text"><div class="setting-row__label">پشتیبان‌گیری از تنظیمات و پلی‌لیست‌ها</div><div class="setting-row__hint">JSON · فایل‌های صوتی شامل نمی‌شوند</div></div><div class="setting-row__control"><button class="btn btn--secondary" type="button" data-action="export-backup">خروجی</button><button class="btn btn--secondary" type="button" data-action="import-backup">ورود</button></div></div>
    <div class="setting-row"><div class="setting-row__text"><div class="setting-row__label">ورود M3U</div><div class="setting-row__hint">پلی‌لیست را از پلیر دیگری بیاور</div></div><div class="setting-row__control"><button class="btn btn--secondary" type="button" data-action="import-m3u">انتخاب فایل</button></div></div>
    <div class="setting-row"><div class="setting-row__text"><div class="setting-row__label">آهنگ‌های پنهان‌شده</div><div class="setting-row__hint">${fa(hidden)} آهنگ پنهان است</div></div><div class="setting-row__control"><button class="btn btn--secondary" type="button" data-action="reset-hidden">بازنشانی</button></div></div>
  </div></section>`;
  UI.after = async () => {
    const info = await storageInfo();
    const el = $('storageStat');
    if (el) el.textContent = bytesFmt(info.usage);
  };
  return html;
}

/* ---------------------------------------------------------------- search --- */
function pageSearch(q) {
  const query = q.trim();
  const actions = '';
  let html = pageHead('جستجو', 'در آهنگ‌ها، آلبوم‌ها، خواننده‌ها و پلی‌لیست‌ها', actions);
  html += `<form class="search-field search-form" data-search-form>${icon('search')}<input id="searchInput" type="search" value="${esc(query)}" placeholder="نام آهنگ، خواننده یا آلبوم…" aria-label="جستجو"></form>`;
  if (UI.searchQuery !== query) { UI.searchQuery = query; UI.searchMore = false; }
  if (!query) {
    if (STORE.ui.recentSearches.length) {
      html += `<section class="section"><div class="section-head"><h2>جستجوهای اخیر</h2><button class="btn btn--secondary" type="button" data-action="clear-recent-searches">پاک کردن همه</button></div><div class="inline">${STORE.ui.recentSearches.map(s => `<span class="chip chip--accent chip--removable"><button class="chip__label" type="button" data-search-chip="${esc(s)}">${esc(s)}</button><button class="chip__x" type="button" data-search-forget="${esc(s)}" aria-label="حذف «${esc(s)}» از جستجوهای اخیر">${icon('close')}</button></span>`).join('')}</div></section>`;
    } else {
      html += `<div class="surface">${emptyHTML('چه چیزی را جستجو می‌کنی؟', 'نام آهنگ، خواننده، آلبوم یا پلی‌لیست را بنویس.', '')}</div>`;
    }
    UI.after = () => { const i = $('searchInput'); if (i) i.focus(); };
    return html;
  }
  const nq = norm(query);
  const songs = sortItems(libraryItems().filter(it => norm(`${it.name} ${it.artist} ${it.album} ${it.folder}`).includes(nq)));
  const albums = [...groupBy(songs.length ? songs : libraryItems(), albumKeyOf).values()].filter(g => norm(`${g[0].album} ${g[0].artist}`).includes(nq));
  const artists = [...new Set((songs.length ? songs : libraryItems()).filter(i => norm(i.artist || '').includes(nq)).map(i => i.artist || 'بدون خواننده'))];
  const pls = STORE.playlists.filter(p => norm(p.name).includes(nq));
  extendContext(songs.map(i => i.key), 'نتایج جستجو');
  UI.after = () => { const i = $('searchInput'); if (i) i.focus(); };
  if (!songs.length && !albums.length && !artists.length && !pls.length) {
    return html + `<div class="surface">${emptyHTML('چیزی پیدا نشد', 'عبارت دیگری را امتحان کن.', `<button class="btn btn--secondary" type="button" data-search-chip="">پاک کردن</button>`)}</div>`;
  }
  html += `<div class="stack stack--lg">`;
  const songLimit = UI.searchMore ? songs.length : 60;
  const albumLimit = UI.searchMore ? albums.length : 12;
  const artistLimit = UI.searchMore ? artists.length : 20;
  if (songs.length) html += `<section><div class="section-head"><div class="section-head__title"><h2>آهنگ‌ها</h2><span class="section-head__count">${fa(songs.length)}</span></div></div>${songsList(songs.slice(0, songLimit))}${moreRow(songs.length, songLimit, 'آهنگ')}</section>`;
  if (albums.length) html += `<section><div class="section-head"><div class="section-head__title"><h2>آلبوم‌ها</h2><span class="section-head__count">${fa(albums.length)}</span></div></div><div class="card-grid">${albums.slice(0, albumLimit).map(g => albumCard(g[0], { count: g.length })).join('')}</div>${moreRow(albums.length, albumLimit, 'آلبوم')}</section>`;
  if (artists.length) html += `<section><div class="section-head"><div class="section-head__title"><h2>خواننده‌ها</h2><span class="section-head__count">${fa(artists.length)}</span></div></div><div class="inline">${artists.slice(0, artistLimit).map(a => `<a class="chip chip--accent" href="#/artist/${encodeURIComponent(a)}">${esc(a)}</a>`).join('')}</div>${moreRow(artists.length, artistLimit, 'خواننده')}</section>`;
  if (pls.length) html += `<section><div class="section-head"><div class="section-head__title"><h2>پلی‌لیست‌ها</h2><span class="section-head__count">${fa(pls.length)}</span></div></div><div class="card-grid">${pls.map(playlistCard).join('')}</div></section>`;
  html += `</div>`;
  return html;
}

/* ------------------------------------------------------------------- now --- */
function pageNow() {
  const it = PLAYER.item();
  if (!it) return pageHead('در حال پخش', '') + `<div class="surface">${emptyHTML('چیزی در حال پخش نیست', 'از کتابخانه یا پلی‌لیست یک آهنگ انتخاب کن.', `<a class="btn btn--primary" href="#/library/songs">رفتن به کتابخانه</a>`)}</div>`;
  const fav = STORE.favorites.includes(it.key);
  const html = `<div class="inline inline--between now-nav">
      <button class="icon-btn" type="button" data-action="back" aria-label="بازگشت">${icon('chevron')}</button>
      <span class="chip">پخش از: ${esc(PLAYER.context || 'کتابخانه')}</span>
      <button class="icon-btn" type="button" data-menu="${esc(it.key)}" aria-label="گزینه‌ها">${icon('more')}</button>
    </div>
    <div class="now-playing">
      <div class="now-playing__art">${artHTML(it, 'cover')}</div>
      <div class="now-playing__panel">
        <div class="now-playing__head"><h1 class="now-playing__title">${esc(it.name)}</h1><div class="now-playing__meta">${esc(it.artist || '')}${it.album ? ' · ' + esc(it.album) : ''}</div></div>
        <div class="now-playing__seek">
          <input class="seek" id="npSeek" type="range" min="0" max="1000" step="1" value="0" aria-label="موقعیت پخش">
          <div class="now-playing__times"><span class="machine" id="npCur">۰:۰۰</span><span class="machine" id="npDur">۰:۰۰</span></div>
        </div>
        <div class="player__controls">
          <button class="transport-btn" id="npShuffle" type="button" aria-label="پخش تصادفی">${icon('shuffle')}</button>
          <button class="transport-btn" id="npPrev" type="button" aria-label="قبلی">${icon('prev', 'icon--solid')}</button>
          <button class="play-btn" id="npPlay" type="button" aria-label="پخش">${icon('play', 'icon--solid')}</button>
          <button class="transport-btn" id="npNext" type="button" aria-label="بعدی">${icon('next', 'icon--solid')}</button>
          <button class="transport-btn" id="npRepeat" type="button" aria-label="تکرار">${icon('repeat')}</button>
        </div>
        <canvas class="mini-viz" id="miniViz" aria-hidden="true"></canvas>
        <div class="now-playing__tools">
          <button class="icon-btn ${fav ? 'is-favorite' : ''}" id="npFav" type="button" aria-label="علاقه‌مندی">${icon('heart')}</button>
          <button class="icon-btn" type="button" data-action="queue" aria-label="صف">${icon('queue')}</button>
          <button class="icon-btn" type="button" data-action="lyrics" aria-label="متن ترانه">${icon('lyrics')}</button>
          <button class="icon-btn" type="button" data-action="visuals" aria-label="تماشا">${icon('visuals')}</button>
        </div>
      </div>
    </div>`;
  UI.after = () => {
    const seek = $('npSeek');
    if (seek) {
      seek.addEventListener('pointerdown', () => { UI.seekDragging = true; });
      seek.addEventListener('input', () => { UI.seekPreview = (Number(seek.value) / 1000) * PLAYER.dur(); $('npCur').textContent = fmt(UI.seekPreview); });
      const commit = () => { UI.seekDragging = false; PLAYER.seek((Number(seek.value) / 1000) * PLAYER.dur()); updatePlayerUI(); };
      seek.addEventListener('change', commit);
      seek.addEventListener('pointerup', commit);
    }
    $('npPlay').addEventListener('click', () => PLAYER.toggle());
    $('npPrev').addEventListener('click', () => PLAYER.prev());
    $('npNext').addEventListener('click', () => PLAYER.next(false));
    $('npShuffle').addEventListener('click', () => PLAYER.toggleShuffle());
    $('npRepeat').addEventListener('click', () => PLAYER.cycleRepeat());
    $('npFav').addEventListener('click', () => PLAYER.favorite());
    const mini = $('miniViz');
    if (mini) currentCleanup = startCanvas(mini, '', true);
  };
  return html;
}

/* ----------------------------------------------------------------- queue --- */
function pageQueue() {
  if (!PLAYER.queue.length) return pageHead('صف پخش', '') + `<div class="surface">${emptyHTML('صف خالی است', 'از کتابخانه «پخش بعدی» یا «افزودن به صف» را انتخاب کن.', `<a class="btn btn--primary" href="#/library/songs">رفتن به کتابخانه</a>`)}</div>`;
  const current = PLAYER.queue[PLAYER.qIndex];
  const up = PLAYER.queue.slice(PLAYER.qIndex + 1);
  let html = pageHead('صف پخش', `پخش از «${PLAYER.context || 'کتابخانه'}» · ${fa(PLAYER.queue.length)} آهنگ`, `<button class="btn btn--secondary" type="button" data-action="save-queue">${icon('playlist')}ذخیره به‌عنوان پلی‌لیست</button><button class="btn btn--danger" type="button" data-action="clear-queue">پاک کردن صف</button>`);
  html += `<div class="queue-stack"><section class="section section--first"><div class="section-head"><div class="section-head__title"><h2>در حال پخش</h2></div></div><div class="list">${current ? `<div class="queue-row is-current"><span class="queue-row__index queue-row__index--icon">${icon('volume')}</span><span class="queue-row__body"><span class="queue-row__title">${esc(MAP.get(current)?.name || '—')}</span><span class="queue-row__meta">${esc(MAP.get(current)?.artist || '')}</span></span><span class="queue-row__index machine">${fmt(itemContentDur(MAP.get(current)))}</span></div>` : ''}</div></section>`;
  if (up.length) {
    html += `<section class="section"><div class="section-head"><div class="section-head__title"><h2>بعدی</h2><span class="section-head__count">${fa(up.length)} آهنگ</span></div></div><div class="list" id="queueList">${up.map((k, n) => {
      const it = MAP.get(k);
      return `<div class="queue-row" data-qindex="${PLAYER.qIndex + 1 + n}" draggable="true">
        <span class="drag-handle">${icon('drag')}</span>
        <span class="queue-row__body"><span class="queue-row__title">${esc(it.name)}</span><span class="queue-row__meta">${esc(it.artist || '')}</span></span>
        <span class="queue-row__actions"><button class="icon-btn" type="button" data-action="queue-move" data-index="${PLAYER.qIndex + 1 + n}" data-dir="-1" aria-label="بالا" ${n === 0 ? 'disabled' : ''}>${icon('chevron')}</button><button class="icon-btn" type="button" data-action="queue-move" data-index="${PLAYER.qIndex + 1 + n}" data-dir="1" aria-label="پایین" style="transform:rotate(180deg)" ${n === up.length - 1 ? 'disabled' : ''}>${icon('chevron')}</button><button class="icon-btn" type="button" data-action="queue-remove" data-index="${PLAYER.qIndex + 1 + n}" aria-label="حذف از صف">${icon('close')}</button></span></div>`;
    }).join('')}</div></section>`;
  }
  html += `</div>`;
  UI.after = () => {
    let dragIndex = null;
    document.querySelectorAll('[data-qindex]').forEach(row => {
      row.addEventListener('dragstart', () => { dragIndex = Number(row.dataset.qindex); row.classList.add('is-selected'); });
      row.addEventListener('dragend', () => { dragIndex = null; row.classList.remove('is-selected'); });
      row.addEventListener('dragover', e => e.preventDefault());
      row.addEventListener('drop', e => {
        e.preventDefault();
        const to = Number(row.dataset.qindex);
        if (dragIndex == null || dragIndex === to) return;
        PLAYER.queueMove(dragIndex, to);
      });
    });
  };
  return html;
}

/* -------------------------------------------------------------- settings --- */
function settingRow(label, hint, control) {
  return `<div class="setting-row"><div class="setting-row__text"><div class="setting-row__label">${label}</div>${hint ? `<div class="setting-row__hint">${hint}</div>` : ''}</div><div class="setting-row__control">${control}</div></div>`;
}
function pageSettings() {
  const hz = STORE.settings.hz;
  const speeds = [0.5, 0.75, 1, 1.25, 1.5, 2];
  const xfs = [0, 2, 5, 10];
  let html = pageHead('تنظیمات', 'صدا، ظاهر، کتابخانه و داده‌ها');
  html += `<section class="settings-section"><h2>پخش</h2><div class="settings-card">
    ${settingRow('کوک موسیقی', `${fa(hz)} هرتز · کوک فعلی`, `<div class="segmented">${[432, 440, 528].map(v => `<button class="segmented__item ${hz === v ? 'is-active' : ''}" type="button" data-theme-set-hz="${v}">${fa(v)}</button>`).join('')}</div><input class="input hz-input" id="hzCustom" type="number" min="400" max="560" value="${hz}" aria-label="کوک سفارشی">`)}
    ${settingRow('سرعت پخش', `${fa(String(STORE.speed).replace('.', '٫'))}× · همراه با کوک`, `<div class="segmented">${speeds.map(v => `<button class="segmented__item ${STORE.speed === v ? 'is-active' : ''}" type="button" data-speed="${v}">${fa(String(v).replace('.', '٫'))}×</button>`).join('')}</div>`)}
    ${settingRow('کراس‌فید', 'محو شدن پایان قطعه', `<div class="segmented">${xfs.map(v => `<button class="segmented__item ${STORE.crossfade === v ? 'is-active' : ''}" type="button" data-xf="${v}">${v ? fa(v) + ' ثانیه' : 'خاموش'}</button>`).join('')}</div>`)}
    ${settingRow('تایمر خواب', SLEEP.mode === 'track' ? 'پایان قطعه جاری' : SLEEP.mode ? fa(SLEEP.mode) + ' دقیقه' : 'خاموش', `<div class="segmented">${[0, 10, 30, 60].map(v => `<button class="segmented__item ${String(SLEEP.mode || 0) === String(v) ? 'is-active' : ''}" type="button" data-sleep="${v}">${v ? fa(v) + ' دقیقه' : 'خاموش'}</button>`).join('')}<button class="segmented__item ${SLEEP.mode === 'track' ? 'is-active' : ''}" type="button" data-sleep="track">پایان قطعه</button></div>`)}
    ${settingRow('صفحه روشن بماند', 'در اندروید هنگام پخش', `<label class="switch"><input type="checkbox" id="wakeToggle" ${STORE.wakeLock !== false ? 'checked' : ''}><span class="switch__label">فعال</span></label>`)}
  </div></section>`;
  html += `<section class="settings-section"><h2>صدا</h2><div class="settings-card">
    ${settingRow('اکولایزر ۵ باند', `پریست: ${EQ_PRESET_FA[STORE.eq.preset] || 'سفارشی'}`, `<div class="segmented segmented--wrap">${Object.keys(EQ_PRESET_FA).map(p => `<button class="segmented__item ${STORE.eq.preset === p ? 'is-active' : ''}" type="button" data-eq="${p}">${EQ_PRESET_FA[p]}</button>`).join('')}</div>`)}
    <div class="setting-row setting-row--stack"><div class="setting-row__text"><div class="setting-row__label">باندها</div><div class="setting-row__hint">۱۰۰ · ۲۵۰ · ۱k · ۴k · ۸k</div></div>
      <div class="eq-grid" style="width:100%">${EQ_FREQS.map((f, i) => `<div class="eq-band"><span class="eq-val">${STORE.eq.gains[i] > 0 ? '+' : ''}${fa(STORE.eq.gains[i])}</span><input type="range" min="-12" max="12" step="1" value="${STORE.eq.gains[i]}" data-eq-band="${i}" aria-label="باند ${f} هرتز"><span>${f >= 1000 ? fa(f / 1000) + 'k' : fa(f)}</span></div>`).join('')}</div>
    </div>
    ${settingRow('تقویت بیس', 'لرزش و گرمای بیشتر', `<label class="switch"><input type="checkbox" id="bassToggle" ${STORE.bass ? 'checked' : ''}><span class="switch__label">فعال</span></label>`)}
    ${settingRow('صدا', `${fa(Math.round(STORE.volume * 100))}٪`, `<input class="volume" id="setVol" type="range" min="0" max="1" step="0.01" value="${STORE.volume}" aria-label="صدا"><button class="btn btn--secondary" type="button" data-action="mute">${STORE.muted ? 'وصل صدا' : 'بی‌صدا'}</button>`)}
  </div></section>`;
  html += `<section class="settings-section"><h2>ظاهر</h2><div class="settings-card">
    ${settingRow('تم', 'تیره پیش‌فرض · روشن هم موجود است', `<div class="segmented">${[['dark', 'تیره'], ['light', 'روشن'], ['system', 'سیستم']].map(([v, n]) => `<button class="segmented__item ${STORE.settings.theme === v ? 'is-active' : ''}" type="button" data-theme-set="${v}">${n}</button>`).join('')}</div>`)}
    ${settingRow('کیفیت نمایش', 'ویژوالایزر و انیمیشن', `<div class="segmented">${[['low', 'سبک'], ['med', 'متوسط'], ['high', 'زیبا']].map(([v, n]) => `<button class="segmented__item ${STORE.settings.quality === v ? 'is-active' : ''}" type="button" data-quality="${v}">${n}</button>`).join('')}</div>`)}
  </div></section>`;
  html += `<section class="settings-section"><h2>کتابخانه</h2><div class="settings-card">
    ${settingRow('افزودن فایل', 'MP3 · WAV · OGG · M4A · FLAC', `<button class="btn btn--secondary" type="button" data-action="add-files">افزودن</button>`)}
    ${settingRow('کتابخانه گوشی', hasBridge() ? 'MediaStore اندروید' : 'فقط در اندروید', hasBridge() ? `<button class="btn btn--secondary" type="button" data-action="scan-device">اسکن</button>` : '—')}
    ${settingRow('آهنگ‌های پنهان‌شده', `${fa((STORE.hidden || []).length)} آهنگ پنهان`, `<button class="btn btn--secondary" type="button" data-action="reset-hidden">بازنشانی</button>`)}
    ${settingRow('فضای ذخیره‌سازی', 'فایل‌های محلی در IndexedDB', `<span class="meta muted" id="settingsStorageStat">—</span>`)}
  </div></section>`;
  html += `<section class="settings-section"><h2>داده‌ها</h2><div class="settings-card">
    ${settingRow('پشتیبان‌گیری', 'JSON · بدون فایل صوتی', `<button class="btn btn--secondary" type="button" data-action="export-backup">خروجی</button><button class="btn btn--secondary" type="button" data-action="import-backup">ورود</button>`)}
    ${settingRow('M3U', 'ورود پلی‌لیست از پلیرهای دیگر', `<button class="btn btn--secondary" type="button" data-action="import-m3u">ورود</button>`)}
  </div></section>`;
  html += `<p class="meta muted" style="text-align:center;margin-block-start:var(--space-8)">نُوا پلیر ${fa(APP_VER)} · ساخته‌شده با Web Audio API و Canvas</p>`;
  UI.after = async () => {
    const hzInput = $('hzCustom');
    if (hzInput) {
      let hzTimer = 0;
      const applyHz = () => {
        const v = Number(hzInput.value);
        if (v >= 400 && v <= 560) { if (v !== STORE.settings.hz) setHz(v); }
        else if (hzInput.value !== '') toast('مقدار بین ۴۰۰ تا ۵۶۰ هرتز باشد');
      };
      hzInput.addEventListener('input', () => { clearTimeout(hzTimer); hzTimer = setTimeout(applyHz, 400); });
      hzInput.addEventListener('change', () => { clearTimeout(hzTimer); applyHz(); });
      hzInput.addEventListener('blur', () => { clearTimeout(hzTimer); applyHz(); if (!(Number(hzInput.value) >= 400 && Number(hzInput.value) <= 560)) hzInput.value = STORE.settings.hz; });
    }
    document.querySelectorAll('[data-eq-band]').forEach(inp => inp.addEventListener('input', () => {
      const i = Number(inp.dataset.eqBand);
      STORE.eq.gains[i] = Number(inp.value); STORE.eq.preset = 'custom';
      saveStore(); AE.init(); AE.setEQ(STORE.eq.gains);
      const val = inp.parentElement.querySelector('.eq-val'); if (val) val.textContent = (STORE.eq.gains[i] > 0 ? '+' : '') + fa(STORE.eq.gains[i]);
    }));
    const bass = $('bassToggle'); if (bass) bass.addEventListener('change', () => setBass(bass.checked));
    const wake = $('wakeToggle'); if (wake) wake.addEventListener('change', () => { STORE.wakeLock = wake.checked; saveStore(); updateWakeLock(); });
    const vol = $('setVol'); if (vol) vol.addEventListener('input', () => { STORE.volume = Number(vol.value); STORE.muted = false; saveStore(); AE.init(); AE.setVol(STORE.volume); updatePlayerUI(); });
    const info = await storageInfo(); const el = $('settingsStorageStat'); if (el) el.textContent = bytesFmt(info.usage);
  };
  return html;
}

/* ---------------------------------------------------------------- lyrics --- */
function pageLyrics() {
  const it = PLAYER.item();
  if (!it) return pageHead('متن ترانه', '') + `<div class="surface">${emptyHTML('چیزی در حال پخش نیست', 'اول یک آهنگ را پخش کن.', `<a class="btn btn--primary" href="#/library/songs">رفتن به کتابخانه</a>`)}</div>`;
  if (LYRICS.key !== it.key) { LYRICS.lines = []; LYRICS.key = it.key; LYRICS.source = ''; }
  return `<div class="inline inline--between" style="margin-block-end:var(--space-4)"><button class="btn btn--secondary" type="button" data-action="back">${icon('chevron')}بازگشت</button><span class="chip">${esc(LYRICS.source || 'متن ترانه')}</span></div>
    ${pageHead(it.name, it.artist || '')}<div class="mini-lyrics">${lyricsHTML()}</div>`;
}

/* --------------------------------------------------------------- visuals --- */
function pageVisuals() {
  const it = PLAYER.item();
  const name = it ? it.name : 'بدون قطعه';
  const artist = it ? (it.artist || 'کتابخانه') : 'برای شروع، یک آهنگ پخش کن';
  const live = PLAYER.playing ? 'در حال پخش' : 'آماده';
  let html = `<h1 class="visually-hidden">تماشا</h1><div class="viz-head">
    <button class="icon-btn" type="button" data-action="back" aria-label="بازگشت">${icon('chevron')}</button>
    <div class="viz-head__meta"><span class="chip">${esc(name)}</span><span class="viz-live ${PLAYER.playing ? 'is-on' : ''}"><span class="viz-live__dot"></span>${live}</span></div>
    <div class="viz-head__actions"><div class="segmented">${[['orbit', 'مدار'], ['blackhole', 'سیاهچاله'], ['spectrum', 'طیف'], ['dust', 'غبار']].map(([v, n]) => `<button class="segmented__item ${UI.vizPreset === v ? 'is-active' : ''}" type="button" data-viz="${v}">${n}</button>`).join('')}</div><button class="icon-btn" type="button" data-action="viz-full" aria-label="تمام‌صفحه">${icon('expand')}</button></div>
  </div>
  <div class="visuals-stage" id="vizStage"><canvas id="vizCanvas" aria-hidden="true"></canvas><div class="viz-badge"><span class="viz-badge__title">${esc(name)}</span><span class="viz-badge__meta">${esc(artist)}</span></div></div>
  <p class="meta muted" style="text-align:center;margin-block-start:var(--space-3)">${it ? 'ویژوالایزر با موسیقی در حال پخش زنده است؛ نشانگر را حرکت بده تا عمق تصویر تغییر کند.' : 'برای دیدن ویژوالایزر زنده، یک آهنگ پخش کن.'}</p>`;
  UI.after = () => {
    const c = $('vizCanvas');
    if (c) currentCleanup = startCanvas(c, UI.vizPreset, false);
  };
  return html;
}
