/* ============================================================================
   Nova Player 2.0 — audio, queue, session, lyrics, media session
   ============================================================================ */

const EQ_FREQS = [100, 250, 1000, 4000, 8000];
const EQ_PRESETS = {
  flat: [0, 0, 0, 0, 0], bass: [8, 5, 0, 0, 2], vocal: [-3, 0, 5, 4, 0],
  treble: [-2, 0, 1, 5, 8], rock: [5, 2, -2, 4, 6], pop: [2, 4, 1, -1, 3],
  jazz: [3, 2, 0, 2, 3], classical: [4, 2, -1, 1, 3], electronic: [7, 3, -2, 1, 5],
  custom: null
};
const AE = {
  ctx: null, master: null, fade: null, bass: null, eq: [], analyser: null,
  mediaSrc: null, data: null, wave: null, bassHist: [], histIdx: 0, beat: 0, lastBeat: 0, idleT: 0,
  init() {
    if (this.ctx) return;
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return;
    const x = this.ctx = new C();
    this.bass = x.createBiquadFilter();
    this.bass.type = 'lowshelf';
    this.bass.frequency.value = 160;
    this.bass.gain.value = STORE.bass ? 9.5 : 0;
    this.eq = EQ_FREQS.map((f, i) => {
      const b = x.createBiquadFilter();
      b.type = i === 0 ? 'lowshelf' : i === EQ_FREQS.length - 1 ? 'highshelf' : 'peaking';
      b.frequency.value = f;
      b.Q.value = 0.9;
      b.gain.value = clamp(Number(STORE.eq.gains[i]) || 0, -12, 12);
      return b;
    });
    this.fade = x.createGain(); this.fade.gain.value = 1;
    this.master = x.createGain(); this.master.gain.value = STORE.muted ? 0 : clamp(Number(STORE.volume) || 0, 0, 1);
    this.analyser = x.createAnalyser();
    this.analyser.fftSize = 2048;
    // پاسخ تندتر باندها و تشخیص ضرب (۰٫۸ قبلی حملهٔ صدا را بیش از حد نرم می‌کرد)
    this.analyser.smoothingTimeConstant = 0.72;
    this.bass.connect(this.eq[0]);
    for (let i = 0; i < this.eq.length - 1; i++) this.eq[i].connect(this.eq[i + 1]);
    this.eq[this.eq.length - 1].connect(this.fade);
    this.fade.connect(this.master);
    this.master.connect(this.analyser);
    this.analyser.connect(x.destination);
    this.data = new Uint8Array(this.analyser.frequencyBinCount);
    this.wave = new Uint8Array(this.analyser.fftSize);
    this.bassHist = new Array(40).fill(0);
  },
  ensure(audio) {
    if (!this.ctx) return;
    if (this.mediaSrc) return;
    try {
      this.mediaSrc = this.ctx.createMediaElementSource(audio);
      this.mediaSrc.connect(this.bass);
    } catch (e) {}
  },
  resume() { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {}); },
  setVol(v) { if (this.master) this.master.gain.setTargetAtTime(clamp(v, 0, 1), this.ctx.currentTime, 0.05); },
  setBass(on) { if (this.bass) this.bass.gain.setTargetAtTime(on ? 9.5 : 0, this.ctx.currentTime, 0.12); },
  setEQ(gains) {
    if (!this.eq.length) return;
    const now = this.ctx.currentTime;
    gains.forEach((g, i) => { if (this.eq[i]) this.eq[i].gain.setTargetAtTime(clamp(Number(g) || 0, -12, 12), now, 0.05); });
  },
  fadeTo(v, tc) { if (this.fade) this.fade.gain.setTargetAtTime(v, this.ctx.currentTime, tc || 0.12); },
  fadeReset() { if (this.fade) { this.fade.gain.cancelScheduledValues(this.ctx.currentTime); this.fade.gain.setValueAtTime(1, this.ctx.currentTime); } },
  scheduleFadeOut(when, dur) {
    if (!this.fade) return;
    const g = this.fade.gain, now = this.ctx.currentTime;
    g.cancelScheduledValues(now);
    g.setValueAtTime(g.value, now);
    g.linearRampToValueAtTime(0, Math.max(now + 0.05, when + dur));
  },
  bands() {
    if (!this.analyser || !this.data) return { sub: 0, bass: 0, mid: 0, treble: 0, level: 0, beat: 0 };
    this.analyser.getByteFrequencyData(this.data);
    const sr = this.ctx.sampleRate, bin = sr / this.analyser.fftSize;
    const avg = (f0, f1) => {
      const a = clamp(Math.round(f0 / bin), 1, this.data.length - 1);
      const b = clamp(Math.round(f1 / bin), 1, this.data.length - 1);
      let s = 0;
      for (let i = a; i <= b; i++) s += this.data[i];
      return s / ((b - a + 1) * 255);
    };
    const sub = avg(25, 60) * 1.5, bass = avg(60, 250) * 1.35, mid = avg(250, 2000) * 1.6, treble = avg(2000, 9000) * 2.6;
    const h = this.bassHist.reduce((a, b) => a + b, 0) / this.bassHist.length;
    this.bassHist[this.histIdx = (this.histIdx + 1) % this.bassHist.length] = bass;
    if (bass > h * 1.32 && bass > 0.22) this.beat = 1;
    else this.beat *= 0.92;
    return { sub, bass, mid, treble, level: (sub + bass + mid + treble) / 4, beat: this.beat };
  }
};

const audio = $('audioEl');
let mediaKey = '', mediaUrl = '', playToken = 0;
let mediaRetries = 0, lastGoodPos = 0, retryResumePos = 0, retryTimer = 0;

function applyRateToAudio() {
  if (!audio.src) return;
  try { audio.playbackRate = effectiveRate(); } catch (e) {}
  try { audio.preservesPitch = false; audio.webkitPreservesPitch = false; audio.mozPreservesPitch = false; } catch (e) {}
}

async function loadMedia(it) {
  if (!it) throw new Error('no item');
  if (it.type === 'local') {
    if (!it.file) await ensureLocalBlob(it);
    if (!it.file) throw new Error('missing file');
  }
  if (mediaKey === it.key && audio.src) {
    // همان قطعه ولی المنت در حالت خراب (error یا readyState صفر): بازسازی کامل بدون پرش
    if (!audio.error && audio.readyState > 0) return;
    mediaKey = '';
  }
  let src = '';
  if (it.type === 'device' || it.type === 'imported') src = it.uri;
  else if (it.type === 'local') src = URL.createObjectURL(it.file);
  if (!src) throw new Error('no source');
  if (mediaUrl && mediaUrl.startsWith('blob:')) { try { URL.revokeObjectURL(mediaUrl); } catch (e) {} }
  mediaUrl = src.startsWith('blob:') ? src : '';
  if (it._url && it._url !== src) { try { URL.revokeObjectURL(it._url); } catch (e) {} }
  if (src.startsWith('blob:')) it._url = src;
  mediaKey = it.key;
  audio.src = src;
  audio.load();
  applyRateToAudio();
  AE.init();
  AE.ensure(audio);
  return;
}

function setupMediaEvents() {
  audio.addEventListener('loadedmetadata', () => {
    const it = PLAYER.item();
    if (!it || mediaKey !== it.key) return;
    if (isFinite(audio.duration) && audio.duration > 0) {
      it.rawDur = audio.duration;
      it.dur = audio.duration;
      if (it.type === 'local' && it.dbKey) {
        // Keep duration in the IDB metadata so the row is right before the first play next time.
        openDB().then(db => {
          const tx = db.transaction('meta', 'readwrite');
          const st = tx.objectStore('meta');
          const rq = st.get(it.dbKey);
          rq.onsuccess = () => { if (rq.result) { rq.result.dur = audio.duration; st.put(rq.result); } };
        }).catch(() => {});
      }
    }
    if (PLAYER.pendingPos != null && mediaKey === it.key) {
      // pendingPos همان زمان محتواست (ثانیه‌های audio.currentTime)؛ نباید دوباره بر نرخ تقسیم شود
      try { audio.currentTime = clamp(PLAYER.pendingPos, 0, Math.max(0, audio.duration - 0.05)); } catch (e) {}
      PLAYER.pendingPos = null;
    }
    updatePlayerUI();
    PLAYER.syncService();
  });
  audio.addEventListener('ended', () => { if (PLAYER.playing) PLAYER.onEnd(); });
  audio.addEventListener('error', () => {
    if (!audio.src || !PLAYER.playing) return;
    const it = PLAYER.item();
    if (!it || mediaKey !== it.key) return;
    const code = (audio.error && audio.error.code) || 0;
    // aborted: معمولاً هنگام عوض‌کردن src رخ می‌دهد و نباید باعث پرش شود
    if (code === 1) return;
    if (code === 4) {
      PLAYER.pause();
      toast('این قطعه قابل پخش نیست');
      return;
    }
    if (audio.readyState === 0) return;
    if (mediaRetries < 2) {
      mediaRetries++;
      const durSafe = isFinite(audio.duration) ? audio.duration : 0;
      let resume = lastGoodPos > 0.5 ? lastGoodPos : (isFinite(audio.currentTime) ? audio.currentTime : 0);
      // نزدیک پایان قطعه، ادامه از همان نقطه یعنی پرش به انتها؛ از شروع پخش کن
      if (durSafe > 2 && resume > durSafe - 1.5) resume = 0;
      retryResumePos = Math.max(0, resume);
      toast(mediaRetries === 1 ? 'پخش قطع شد؛ از همان‌جا ادامه می‌دهم…' : 'تلاش دوباره برای ادامهٔ قطعه…');
      clearTimeout(retryTimer);
      retryTimer = setTimeout(() => {
        if (!PLAYER.playing || PLAYER.item()?.key !== it.key) return;
        // اگر پخش خودش سالم ادامه یافته، دیگر reload نکن (عامل پرش/قطع قبلی)
        if (!audio.error && audio.readyState >= 2 && !audio.paused && !audio.ended) return;
        mediaKey = '';
        PLAYER.pendingPos = Math.max(0, retryResumePos);
        PLAYER.playCurrent(true);
      }, 500);
      return;
    }
    // هرگز بی‌خبر به قطعهٔ بعد نپر؛ متوقف کن و پیام بده
    PLAYER.pause();
    toast('پخش این قطعه قطع شد؛ با دکمهٔ بعدی ادامه بده');
  });
  audio.addEventListener('timeupdate', () => {
    if (!audio.seeking && PLAYER.playing && mediaKey === PLAYER.item()?.key && isFinite(audio.currentTime)) {
      lastGoodPos = audio.currentTime;
      // فقط پس از چند ثانیه پخش سالم، اجازهٔ تلاش دوباره را از نو بده
      if (mediaRetries > 0 && audio.currentTime > retryResumePos + 4) mediaRetries = 0;
    }
  });
  audio.addEventListener('waiting', () => { $('pArt').classList.add('is-buffering'); });
  audio.addEventListener('canplay', () => { $('pArt').classList.remove('is-buffering'); });
  audio.addEventListener('stalled', () => { $('pArt').classList.add('is-buffering'); });
}

const PLAYER = {
  queue: [], qIndex: -1, context: '', playing: false, pendingPos: null, _ending: 0, _lastKey: '', _lastAt: 0, _xfArmed: false, _ignoreEndUntil: 0,
  _resumeAfterFocus: false, _ducked: false,
  item() { return MAP.get(this.queue[this.qIndex]) || null; },
  dur() { const it = this.item(); return it ? itemContentDur(it) / effectiveRate() : 0; },
  pos() {
    const it = this.item();
    if (!it) return 0;
    if (mediaKey === it.key) return (audio.currentTime || 0) / effectiveRate();
    return this.pendingPos != null ? this.pendingPos / effectiveRate() : 0;
  },
  contentPos() {
    const it = this.item();
    if (!it) return 0;
    if (mediaKey === it.key) return audio.currentTime || 0;
    return this.pendingPos != null ? this.pendingPos : 0;
  },
  playKeys(keys, startKey, context) {
    const seen = new Set();
    let list = (keys || []).filter(k => MAP.has(k) && !seen.has(k) && seen.add(k));
    if (!list.length) { toast('چیزی برای پخش نیست'); return; }
    let start = list.indexOf(startKey);
    if (start < 0) start = 0;
    if (STORE.shuffle && list.length > 1) {
      const first = list[start];
      const rest = list.filter((k, i) => i !== start);
      for (let i = rest.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [rest[i], rest[j]] = [rest[j], rest[i]]; }
      list = [first, ...rest];
      start = 0;
    }
    this.queue = list;
    this.qIndex = start;
    this.context = context || 'کتابخانه';
    this.pendingPos = null;
    this.playCurrent();
  },
  async playCurrent(keepRetry) {
    const it = this.item();
    if (!it) return;
    if (!keepRetry) { mediaRetries = 0; lastGoodPos = 0; retryResumePos = 0; }
    this._resumeAfterFocus = false;
    const switchingTrack = !keepRetry && mediaKey !== it.key;
    const token = ++playToken;
    AE.init(); AE.resume();
    bridgeCall('requestAudioFocus');
    this.playing = true;
    this._ending = 0;
    // رویداد ended قدیمی فقط هنگام تعویض واقعی قطعه نادیده گرفته شود (نه resume همان قطعه)
    this._ignoreEndUntil = switchingTrack ? Date.now() + 800 : 0;
    this._xfArmed = false;
    AE.fadeReset();
    if (this._ducked) AE.fadeTo(0.25, 0.05);
    this.countPlay(it);
    updatePlayerUI();
    this.syncService();
    updateWakeLock();
    updateMediaSession();
    saveSession();
    try {
      await loadMedia(it);
      if (token !== playToken) return;
      if (this.pendingPos != null && mediaKey === it.key) {
        // المنت از قبل بارگذاری شده و loadedmetadata دوباره firing نمی‌شود؛ موقعیت همین‌جا اعمال شود
        try { audio.currentTime = clamp(this.pendingPos, 0, Math.max(0, (isFinite(audio.duration) ? audio.duration : 0) - 0.05)); } catch (e) {}
        this.pendingPos = null;
      } else if (this.pendingPos == null && mediaKey === it.key && isFinite(audio.duration) && audio.duration > 0 &&
        (audio.ended || audio.currentTime >= audio.duration - 0.25)) {
        // پخش دوبارهٔ همان قطعه پس از پایان؛ بدون reset، play() بلافاصله ended می‌دهد و پرش/قطع می‌سازد
        try { audio.currentTime = 0; } catch (e) {}
      }
      audio.playbackRate = effectiveRate();
      await audio.play();
      if (token !== playToken) return;
    } catch (e) {
      if (token !== playToken) return;
      toast('پخش این قطعه ممکن نشد');
      this.playing = false;
      updatePlayerUI();
      this.syncService();
      saveSession();
    }
  },
  toggle() {
    if (!this.item()) {
      const list = sortItems(libraryItems());
      if (list.length) this.playKeys(list.map(x => x.key), list[0].key, 'کتابخانه');
      else toast('اول چند فایل یا آهنگ اضافه کن');
      return;
    }
    if (this.playing) { this.pause(); return; }
    this.playCurrent();
  },
  pause(opts) {
    const keepFocus = !!(opts && opts.keepFocus);
    ++playToken;
    this._xfArmed = false;
    this._ducked = false;
    this.playing = false;
    try { audio.pause(); } catch (e) {}
    AE.fadeReset();
    updatePlayerUI();
    this.syncService();
    if (!keepFocus) bridgeCall('abandonAudioFocus');
    updateWakeLock();
    updateMediaSession();
    saveSession();
  },
  next(auto) {
    if (!this.queue.length) return;
    if (this.repeatOne(auto)) return;
    if (this.qIndex + 1 < this.queue.length) { this.qIndex++; this.pendingPos = null; this.playCurrent(); return; }
    if (STORE.repeat === 1) { this.qIndex = 0; this.pendingPos = null; this.playCurrent(); return; }
    if (auto) { this.pause(); this.seekContent(0); return; }
    // دکمهٔ بعدی در انتهای صف نباید مثل اسلایدبار عمل کند
    toast('آخرین قطعهٔ صف است');
  },
  prev() {
    if (!this.queue.length) return;
    // دکمهٔ قبلی همیشه قطعهٔ قبلی را می‌آورد؛ عقب‌بردن داخل قطعه کار اسلایدبار است
    if (this.qIndex > 0) { this.qIndex--; this.pendingPos = null; this.playCurrent(); return; }
    if (STORE.repeat === 1) { this.qIndex = this.queue.length - 1; this.pendingPos = null; this.playCurrent(); return; }
    toast('اولین قطعهٔ صف است');
  },
  repeatOne(auto) {
    if (STORE.repeat === 2 && auto) { this.seekContent(0); if (!this.playing) this.playCurrent(); return true; }
    return false;
  },
  seek(pWall) {
    const it = this.item();
    if (!it) return;
    this._xfArmed = false;
    AE.fadeReset();
    pWall = clamp(pWall, 0, Math.max(0, this.dur() - 0.05));
    if (mediaKey === it.key) {
      try { audio.currentTime = pWall * effectiveRate(); } catch (e) {}
    } else {
      this.pendingPos = pWall * effectiveRate();
    }
    updatePlayerUI();
    updateMediaSession();
    this.syncService();
  },
  seekContent(t) {
    if (!isFinite(t)) return;
    this.seek(t / effectiveRate());
  },
  onEnd() {
    if (!audio.ended) return;
    // ended زودهنگام (وقفهٔ فوکوس یا باگ WebView) نباید به قطعهٔ بعد بپرد؛ پایان واقعی یعنی currentTime انتهای مدت
    const durNow = isFinite(audio.duration) ? audio.duration : 0;
    if (durNow > 2 && audio.currentTime < durNow - 1.5) return;
    const now = Date.now();
    if (now < this._ignoreEndUntil) return;
    const it = this.item();
    if (!it || mediaKey !== it.key || audio.readyState < 2) return;
    if (now - this._ending < 600) return;
    this._ending = now;
    this.playing = false;
    if (SLEEP.mode === 'track') { SLEEP.clear(); this.pause(); this.seekContent(0); return; }
    if (this.repeatOne(true)) { this.playing = true; return; }
    const last = this.qIndex === this.queue.length - 1;
    if (last && STORE.repeat === 0) { this.pause(); bridgeCall('stopPlaybackService'); this.seekContent(0); return; }
    this.next(true);
  },
  countPlay(it) {
    const k = it.key, now = Date.now();
    if (k === this._lastKey && now - this._lastAt < 30000) return;
    this._lastKey = k; this._lastAt = now;
    const s = STORE.stats[k] || (STORE.stats[k] = { plays: 0, last: 0 });
    s.plays++; s.last = now;
    saveStore();
  },
  queueAdd(keys) {
    const add = (keys || []).filter(k => MAP.has(k) && !this.queue.includes(k));
    if (!add.length) return;
    if (!this.queue.length) { this.playKeys(keys, keys[0], this.context || 'کتابخانه'); return; }
    this.queue.push(...add);
    toast(fa(add.length) + ' آهنگ به صف اضافه شد');
    saveSession();
  },
  playNext(keys) {
    const add = (keys || []).filter(k => MAP.has(k));
    if (!add.length) return;
    if (!this.queue.length) { this.playKeys(add, add[0], 'کتابخانه'); return; }
    const insert = add.filter(k => !this.queue.includes(k));
    if (!insert.length) { toast('این آهنگها همین حالا در صف هستند'); return; }
    this.queue.splice(this.qIndex + 1, 0, ...insert);
    toast(insert.length === 1 ? 'در صف پخش بعدی قرار گرفت' : fa(insert.length) + ' آهنگ بعد از قطعه جاری قرار گرفت');
    saveSession();
  },
  queueMove(from, to) {
    if (from === to || from < 0 || to < 0 || from >= this.queue.length || to >= this.queue.length) return;
    const [k] = this.queue.splice(from, 1);
    this.queue.splice(to, 0, k);
    if (from === this.qIndex) this.qIndex = to;
    else if (from < this.qIndex && to >= this.qIndex) this.qIndex--;
    else if (from > this.qIndex && to <= this.qIndex) this.qIndex++;
    saveSession();
    render();
  },
  queueRemove(i) {
    if (i < 0 || i >= this.queue.length) return;
    const was = i === this.qIndex;
    const wasPlaying = this.playing;
    this.queue.splice(i, 1);
    if (i < this.qIndex) this.qIndex--;
    if (!this.queue.length) { this.pause(); this.qIndex = -1; this.context = ''; saveSession(); render(); return; }
    if (was) {
      this.qIndex = clamp(this.qIndex, 0, this.queue.length - 1);
      this.pendingPos = null;
      // حذف آهنگ جاری نباید پخش را از حالت توقف روشن کند
      if (wasPlaying) this.playCurrent();
      else { updatePlayerUI(); updateMediaSession(); this.syncService(); }
    }
    saveSession(); render();
  },
  clearQueue() {
    this.pause();
    bridgeCall('stopPlaybackService');
    this.queue = []; this.qIndex = -1; this.context = '';
    saveSession(); render(); toast('صف پاک شد');
  },
  toggleShuffle() {
    STORE.shuffle = !STORE.shuffle;
    if (STORE.shuffle && this.queue.length > 1) {
      const cur = this.queue[this.qIndex];
      const before = this.queue.slice(0, this.qIndex + 1);
      const rest = this.queue.slice(this.qIndex + 1);
      for (let i = rest.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [rest[i], rest[j]] = [rest[j], rest[i]]; }
      this.queue = before.concat(rest);
      this.qIndex = before.length - 1;
    }
    saveStore(); updatePlayerUI(); toast('پخش تصادفی: ' + (STORE.shuffle ? 'فعال' : 'غیرفعال'));
  },
  cycleRepeat() {
    STORE.repeat = (STORE.repeat + 1) % 3;
    saveStore(); updatePlayerUI();
    toast('تکرار: ' + ['خاموش', 'همه', 'یکی'][STORE.repeat]);
  },
  favorite() {
    const it = this.item(); if (!it) return;
    const i = STORE.favorites.indexOf(it.key);
    if (i >= 0) STORE.favorites.splice(i, 1); else STORE.favorites.push(it.key);
    saveStore(); updatePlayerUI();
    if (route && ['library', 'playlist', 'home', 'search'].includes(route.name)) render();
    toast(i >= 0 ? 'از علاقه‌مندی‌ها حذف شد' : 'به علاقه‌مندی‌ها اضافه شد');
  },
  syncService() {
    const it = this.item();
    if (!hasBridge('startPlaybackService')) return;
    bridgeCall(
      'startPlaybackService',
      it ? it.name : '',
      it ? (it.artist || '') : '',
      this.playing,
      it ? (it.album || '') : '',
      it ? (Number(it.albumId) || 0) : 0,
      it ? itemContentDur(it) : 0,
      it ? this.contentPos() : 0,
      effectiveRate()
    );
  },
  saveSession() {
    const it = this.item();
    let pos = it ? this.contentPos() : 0;
    // پایان قطعه (یا نزدیک آن) به‌عنوان موقعیت ذخیره نشود؛ وگرنه بازیابی بعدی همان‌جا پرش می‌کند
    const total = it ? itemContentDur(it) : 0;
    if (total > 2 && pos >= total - 1.5) pos = 0;
    STORE.session = it ? {
      queue: this.queue.slice(), index: this.qIndex,
      posContent: pos, context: this.context || 'کتابخانه', at: Date.now()
    } : null;
    saveStore();
  }
};

function saveSession() { PLAYER.saveSession(); }

function restoreSession() {
  const s = STORE.session;
  if (!s || !Array.isArray(s.queue)) return;
  const q = s.queue.filter(k => MAP.has(k));
  if (!q.length) return;
  PLAYER.queue = q;
  PLAYER.qIndex = clamp(Number(s.index) || 0, 0, q.length - 1);
  PLAYER.context = s.context || 'کتابخانه';
  PLAYER.pendingPos = Number(s.posContent) || 0;
  const restored = PLAYER.item();
  const restoredDur = restored ? itemContentDur(restored) : 0;
  if (restoredDur > 2 && PLAYER.pendingPos >= restoredDur - 1.5) PLAYER.pendingPos = 0;
  PLAYER.playing = false;
}

/* -------------------------------------------------------------- playback --- */
function setSpeed(v) {
  STORE.speed = clamp(Number(v) || 1, 0.5, 2);
  PLAYER._xfArmed = false; AE.fadeReset();
  applyRateToAudio(); saveStore(); updatePlayerUI();
  if (PLAYER.item()) PLAYER.syncService();
  if (route && route.name === 'settings') render();
  toast('سرعت پخش: ' + fa(String(STORE.speed).replace('.', '٫')) + '×');
}
function setHz(hz) {
  STORE.settings.hz = clamp(Math.round(Number(hz) || 432), 400, 560);
  PLAYER._xfArmed = false; AE.fadeReset();
  applyRateToAudio(); saveStore(); updatePlayerUI();
  if (PLAYER.item()) PLAYER.syncService();
  if (route && route.name === 'settings') render();
  toast('کوک: ' + fa(STORE.settings.hz) + ' هرتز');
}
function setEQPreset(name) {
  const gains = EQ_PRESETS[name];
  if (!gains) { STORE.eq.preset = 'custom'; saveStore(); updatePlayerUI(); return; }
  STORE.eq = { preset: name, gains: gains.slice() };
  saveStore(); AE.setEQ(STORE.eq.gains);
  if (route && route.name === 'settings') render();
}
function setBass(on) {
  STORE.bass = on; saveStore(); AE.init(); AE.setBass(on); updatePlayerUI();
  if (route && route.name === 'settings') render();
}
function applyVolume() {
  AE.init();
  AE.setVol(STORE.muted ? 0 : clamp(Number(STORE.volume) || 0, 0, 1));
  const s = $('pVol'); if (s) s.value = STORE.volume;
  updatePlayerUI();
}
function toggleMute() {
  STORE.muted = !STORE.muted; saveStore(); applyVolume();
  toast(STORE.muted ? 'بی‌صدا' : 'صدا فعال شد');
}

const SLEEP = {
  mode: null, endAt: 0, timer: null,
  set(mode) {
    this.clear();
    if (!mode || mode === '0') { toast('تایمر خواب خاموش شد'); return; }
    this.mode = mode;
    if (mode === 'track') { toast('تایمر خواب: پایان قطعه جاری'); return; }
    const mins = Number(mode);
    this.endAt = Date.now() + mins * 60000;
    this.timer = setTimeout(() => { this.clear(); PLAYER.pause(); toast('تایمر خواب: پخش متوقف شد'); }, mins * 60000);
    toast('تایمر خواب: ' + fa(mins) + ' دقیقه');
  },
  clear() { if (this.timer) clearTimeout(this.timer); this.timer = null; this.mode = null; this.endAt = 0; }
};
setInterval(() => { if (SLEEP.mode && SLEEP.mode !== 'track' && SLEEP.endAt && Date.now() >= SLEEP.endAt) { SLEEP.clear(); PLAYER.pause(); } }, 10000);

/* ---------------------------------------------------------------- lyrics --- */
const LYRICS = { lines: [], key: '', loading: false, source: '' };
function parseLRC(text) {
  const out = [];
  const src = String(text || '');
  const om = src.match(/\[offset:\s*([+-]?\d+)\s*\]/i);
  const offset = om ? Number(om[1]) / 1000 : 0;
  for (const line of src.split('\n')) {
    const m = line.match(/\[(\d+):(\d+(?:\.\d+)?)\]\s*(.*)/);
    if (m) out.push({ t: Math.max(0, Number(m[1]) * 60 + Number(m[2]) + offset), text: m[3] });
  }
  return out;
}
async function fetchLyrics() {
  const it = PLAYER.item();
  if (!it || LYRICS.loading) return;
  LYRICS.loading = true;
  updatePlayerUI();
  const key = it.key;
  const stale = () => !PLAYER.item() || PLAYER.item().key !== key;
  try {
    if (it.type === 'device' && it.path && hasBridge('getLrc')) {
      try {
        const j = JSON.parse(AndroidBridge.getLrc(it.path) || '{}');
        if (j.text) {
          const lines = parseLRC(j.text);
          if (lines.length) { LYRICS.lines = lines; LYRICS.key = key; LYRICS.source = 'فایل LRC کنار آهنگ'; return; }
        }
      } catch (e) {}
    }
    const artist = encodeURIComponent(it.artist || '');
    const track = encodeURIComponent(it.name || '');
    const dur = Math.round(itemContentDur(it));
    let data = null;
    const urls = [
      `https://lrclib.net/api/get?artist_name=${artist}&track_name=${track}${dur ? '&duration=' + dur : ''}`,
      `https://lrclib.net/api/search?track_name=${track}${artist ? '&artist_name=' + artist : ''}`
    ];
    for (const u of urls) {
      const r = await fetch(u, { headers: { Accept: 'application/json' } });
      if (stale()) return;
      if (!r.ok) continue;
      const j = await r.json();
      if (stale()) return;
      data = Array.isArray(j) ? (j[0] || null) : j;
      if (data && (data.syncedLyrics || data.plainLyrics)) break;
      data = null;
    }
    if (!data) { LYRICS.lines = []; LYRICS.source = 'متن ترانه‌ای پیدا نشد'; return; }
    if (stale()) return;
    const synced = data.syncedLyrics ? parseLRC(data.syncedLyrics) : [];
    const plain = data.plainLyrics ? data.plainLyrics.split('\n').map(t => ({ t: 0, text: t })).filter(x => x.text.trim()) : [];
    LYRICS.lines = synced.length ? synced : plain;
    LYRICS.key = key;
    LYRICS.source = 'LRCLIB' + (synced.length ? ' · همگام‌شده' : '');
  } catch (e) {
    LYRICS.lines = []; LYRICS.source = 'دریافت ممکن نشد (اینترنت لازم است)';
  } finally {
    LYRICS.loading = false;
    if (route && route.name === 'now') updatePlayerUI();
  }
}
function lyricsHTML() {
  if (LYRICS.key !== (PLAYER.item() ? PLAYER.item().key : '') || !LYRICS.lines.length) {
    return `<div class="empty"><div class="empty__title">${LYRICS.loading ? 'در حال دریافت…' : 'متنی برای این قطعه نیست'}</div><p class="empty__text">${esc(LYRICS.source || 'متن ترانه همگام‌شده را از LRCLIB بگیر یا کنار فایل LRC بگذار.')}</p><div class="empty__actions"><button class="btn btn--primary" type="button" data-action="fetch-lyrics">${icon('lyrics')}${LYRICS.loading ? 'در حال دریافت' : 'دریافت متن'}</button></div></div>`;
  }
  return `<div class="lyrics-list">${LYRICS.lines.map((l, i) => `<button class="lyric-line" type="button" data-lyric="${i}">${esc(l.text || '♪')}</button>`).join('')}</div>`;
}
let _lyricIdx = -1;
function updateLyricsHighlight() {
  if (!LYRICS.lines.length) return;
  const p = PLAYER.contentPos();
  let idx = -1;
  for (let i = 0; i < LYRICS.lines.length; i++) { if (LYRICS.lines[i].t <= p) idx = i; else break; }
  document.querySelectorAll('.lyric-line').forEach(el => el.classList.toggle('is-active', Number(el.dataset.lyric) === idx));
  if (route && route.name === 'lyrics') {
    const cur = document.querySelector('.lyric-line.is-active');
    // فقط وقتی خط فعال عوض شود و در حال پخش باشیم؛ وگرنه کاربر نمی‌تواند متن را اسکرول کند
    if (cur && PLAYER.playing && idx !== _lyricIdx) {
      _lyricIdx = idx;
      try { cur.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch (e) {}
    }
  } else _lyricIdx = -1;
}

/* --------------------------------------------------------- media session --- */
function updateMediaSession() {
  // در اپ اندروید، MediaSession بومی سرویس پخش مرجع است؛ دو سشن هم‌زمان نسازیم
  if (hasBridge('startPlaybackService')) return;
  if (!('mediaSession' in navigator)) return;
  const it = PLAYER.item();
  if (!it) { try { navigator.mediaSession.metadata = null; } catch (e) {} return; }
  try {
    const cover = artOf(it);
    const coverType = cover && /^data:(image\/[a-z0-9.+-]+)/i.test(cover) ? RegExp.$1 : 'image/jpeg';
    navigator.mediaSession.metadata = new MediaMetadata({
      title: it.name || 'نُوا',
      artist: it.artist || 'نُوا',
      album: it.album || '',
      artwork: cover ? [{ src: cover, sizes: '128x128', type: coverType }] : []
    });
    navigator.mediaSession.playbackState = PLAYER.playing ? 'playing' : 'paused';
    if (navigator.mediaSession.setPositionState) {
      const d = itemContentDur(it), p = clamp(PLAYER.contentPos(), 0, d || 0);
      if (d > 0) navigator.mediaSession.setPositionState({ duration: d, playbackRate: effectiveRate(), position: p });
    }
  } catch (e) {}
}
function setupMediaSession() {
  if (hasBridge('startPlaybackService')) return;
  if (!('mediaSession' in navigator)) return;
  try {
    navigator.mediaSession.setActionHandler('play', () => { if (!PLAYER.playing) PLAYER.toggle(); });
    navigator.mediaSession.setActionHandler('pause', () => { if (PLAYER.playing) PLAYER.pause(); });
    navigator.mediaSession.setActionHandler('previoustrack', () => PLAYER.prev());
    navigator.mediaSession.setActionHandler('nexttrack', () => PLAYER.next(false));
    navigator.mediaSession.setActionHandler('stop', () => PLAYER.pause());
    navigator.mediaSession.setActionHandler('seekbackward', d => PLAYER.seekContent(PLAYER.contentPos() - (d.seekTime || 10)));
    navigator.mediaSession.setActionHandler('seekforward', d => PLAYER.seekContent(PLAYER.contentPos() + (d.seekTime || 10)));
    navigator.mediaSession.setActionHandler('seekto', d => { if (d.seekTime != null) PLAYER.seekContent(d.seekTime); });
  } catch (e) {}
}

/* ------------------------------------------------------------- wake lock --- */
let _wakeLock = null;
async function updateWakeLock() {
  const on = !!(PLAYER.playing && STORE.wakeLock !== false);
  bridgeCall('setKeepScreenOn', on);
  try {
    if (on && navigator.wakeLock) {
      if (!_wakeLock) {
        _wakeLock = await navigator.wakeLock.request('screen');
        if (_wakeLock) _wakeLock.addEventListener('release', () => { _wakeLock = null; });
      }
    } else if (_wakeLock) { await _wakeLock.release(); _wakeLock = null; }
  } catch (e) { _wakeLock = null; }
}
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) updateWakeLock();
  saveSession();
});
window.addEventListener('pagehide', () => { saveStoreNow(); PLAYER.saveSession(); });

setInterval(() => { if (PLAYER.item() && PLAYER.playing) PLAYER.saveSession(); }, 20000);

function crossfadeTick() {
  if (!PLAYER.playing || !AE.ctx || !STORE.crossfade) return;
  const d = PLAYER.dur(), p = PLAYER.pos();
  if (d <= 0 || p <= 0) return;
  const remain = d - p;
  const xf = Math.min(Number(STORE.crossfade) || 0, d / 3);
  if (remain > xf || PLAYER._xfArmed) return;
  PLAYER._xfArmed = true;
  const fadeDur = Math.max(0.05, Math.min(xf, remain));
  AE.scheduleFadeOut(AE.ctx.currentTime, fadeDur);
}
setInterval(crossfadeTick, 200);
