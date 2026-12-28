# معماری نُوا پلیر ۲.۴

## ۱. شکل کلی

یک اپ تک‌صفحه‌ای بدون فریم‌ورک است. منبع حقیقت:

```
src/app.html      مارک‌آپ شل، SVG sprite، CSS مخصوص اپ
src/js/00-core.js داده، مهاجرت، IndexedDB، ID3، کتابخانه، پلی‌لیست
src/js/10-audio.js Web Audio، پخش، صف، نشست، متن ترانه
src/js/20-ui.js   روتر، رندر، دیالوگ، toast، ویژوالایزر
src/js/30-pages.js صفحه‌ها (HTML هر مسیر)
src/js/40-init.js رویدادها، پل اندروید، boot
design/tokens.css توکن‌های رنگ/تایپ/فاصله/حرکت
design/kit.css    کیت کنترل‌ها و چیدمان
static/           فونت Vazirmatn، مارک‌ها
```

`build-app.mjs` توکن‌ها و کیت را داخل `<style>` و همهٔ ماژول‌های JS را به ترتیب الفبایی داخل یک `<script>` می‌گذارد و سه خروجی می‌سازد:

- `index.html` (ریشه، Vercel/PWA)
- `android/app/src/main/assets/index.html` (+ `static/`)
- `desktop/index.html` (+ `static/`)

`index.html` و کپی‌ها **تولیدشده** هستند. `node build-app.mjs --check` و CI drift را می‌گیرند.

## ۲. چرخهٔ boot

`40-init.js` در انتها `boot()` را صدا می‌زند:

1. `sanitizeStore` روی `localStorage['nova-v3']`؛ در نبود آن، `migrateV2` روی `nova-v2`.
2. `applyTheme` + `loadVizTokens` + `setupDialogs` + اتصال player bar و ناوبری.
3. `await loadDeviceCache()` (IndexedDB، با مهاجرت یک‌بارهٔ `nova-deviceLib-v1`) و `await loadLocalLibrary()`.
4. `restoreSession()` در صورت وجود نشست معتبر.
5. `render()` یک‌بار برای اولین مسیر، سپس `updatePlayerUI()`.

## ۳. داده

### STORE (`localStorage['nova-v3']`)

| کلید | معنا |
|---|---|
| `settings` | `hz` (۴۰۰–۵۶۰، پیش‌فرض ۴۳۲)، `quality` (low/med/high)، `theme` (dark/light/system) |
| `favorites` | آرایهٔ کلید آهنگ‌ها |
| `playlists` | `{id, name, keys[], createdAt, updatedAt}` |
| `stats` | `{[key]: {plays, last}}` |
| `session` | `{queue[], index, posContent, context, at}` |
| `eq` | `{preset, gains[5]}` |
| `hidden` | کلیدهای حذف/پنهان‌شده |
| `ui` | `{libraryTab, sort, recentSearches[]}` |
| بقیه | `volume`, `muted`, `shuffle`, `repeat`, `bass`, `crossfade`, `speed`, `wakeLock` |

`sanitizeStore` همهٔ ورودی را بازسازی می‌کند تا بکاپ/دادهٔ ناقص اپ را خراب نکند. `migrateV2` کلیدهای `file:` را به `local:` نگاشت می‌کند و session قدیمی را به صف یک‌عضوی تبدیل می‌کند.

### IndexedDB (`nova-files-v1`، نسخهٔ ۲)

- `meta` (keyPath `id`): `{id, key, fileName, name, title, artist, album, size, lastModified, mime, dur, art, folder}`
- `blobs` (keyPath `id`): `{id, blob}`
- `kv` (keyPath `id`): مقادیر جانبی؛ امروز کش کتابخانهٔ گوشی (`device-library`) در آن است تا `localStorage` از سقف ~۵ مگابایت پر نشود.

`idbKvGet`/`idbKvPut` دسترسی به `kv` هستند؛ `idbDeleteFile` مقدار بولی موفقیت برمی‌گرداند تا خطای حذف به کاربر گفته شود.

فایل‌های وب/دسکتاپ بعد از import در IDB می‌مانند. `ensureLocalBlob` هنگام پخش Blob را lazy بار می‌کند. حذف (`removeFromLibrary`) ابتدا آیتم را از `LIB/MAP` برمی‌دارد و رندر می‌کند، سپس رکورد `meta`/`blobs` را از IDB پاک می‌کند؛ شکست حذف به کاربر گزارش می‌شود. `navigator.storage.persist()` در import درخواست می‌شود.

### کلید آیتم‌ها

```
local:<fileBase>|<size>|<mtime>   فایل محلی/وب
device:<MEDIA_BASE>/media/<id>    MediaStore
synth:<n>                          قطعهٔ تولیدی (جدا از LIB)
```

`LIB` و `MAP` (کلید→آیتم) کتابخانهٔ در حافظه‌اند. `libraryItems()` موارد `hidden` را حذف می‌کند. `MAP` مبنای حل کلیدهای پلی‌لیست/صف است؛ کلید ناموجود = فایل گم‌شده.

## ۴. پخش و صف

- `PLAYER.queue` آرایهٔ کلید، `qIndex` ایندکس جاری، `context` برچسب زمینه (کتابخانه/پلی‌لیست/آلبوم/…).
- `PLAYER.playKeys(keys, startKey, context)` صف و زمینه را می‌سازد؛ `playCurrent`, `next`, `prev`, `toggle`, `seek` روی همان صف کار می‌کنند.
- `next/prev` از context بیرون نمی‌زند؛ shuffle با بازچینش صف (قطعهٔ جاری اول می‌ماند) اعمال می‌شود؛ repeat سه‌حالته است (خاموش/همه/یکی).
- `PLAYER.saveSession()` snapshot صف/ایندکس/موقعیت محتوا/context را در STORE می‌نویسد. موقعیت بر حسب زمان محتوا ذخیره می‌شود تا با speed/کوک اشتباه نشود.
- `PLAYER.item()` آیتم جاری را از `MAP` می‌دهد.

### Web Audio

```
<audio id=audioEl> ── MediaElementSource ──► EQ (5 Biquad) ──► BassBoost ──► Analyser ──► destination
```

- `setHz` نسبت `432/440` (یا مقدار سفارشی) را روی `playbackRate` و نمایش مدت اعمال می‌کند؛ `rawDur`/`itemContentDur` جدا نگه داشته می‌شوند.
- `setSpeed` روی `playbackRate` ضرب می‌شود؛ `crossfade` در tick نزدیک پایان قطعه بعدی را آماده می‌کند.
- `SLEEP` تایمر ۱۰/۳۰/۶۰ دقیقه یا پایان قطعه را مدیریت می‌کند.
- `LYRICS` از LRCLIB با کش در حافظه؛ درخواست دیررس قطعهٔ قبلی نادیده گرفته می‌شود.

## ۵. روتر و صفحه‌ها

`route()` hash را به `{name,args,query}` تبدیل می‌کند. مسیرها:

```
#/home
#/library/songs|albums|artists|folders
#/album/:encodedKey   (:encodedKey = encodeURIComponent('آلبوم|خواننده'))
#/artist/:encodedName
#/folder/:encodedPath
#/playlists
#/playlist/:id
#/files
#/search?q=...
#/now
#/queue
#/settings
#/lyrics
#/visuals
```

`render()` خروجی `pageX()` را در `#view` می‌گذارد، ناوبری/نوار پخش را به‌روز می‌کند و `UI.after` را صدا می‌زند. `UI.after` محل اتصال رویدادهای مخصوص صفحه است (seek، drag صف، canvas ویژوالایزر).

رویدادهای عمومی با delegation روی `document` در `40-init.js` مدیریت می‌شوند: `data-action`، `data-row`، `data-key`، جستجو، کلیدهای میانبر و back.

## ۶. لایهٔ اندروید

`MainActivity.kt`:

- WebView با `shouldInterceptRequest` یک سرور same-origin (`https://appassets.androidplatform.net`) می‌سازد: assetها، `/media/<id>` با Range و `/art/<albumId>`.
- MediaStore را در نخ پس‌زمینه می‌خواند و با پروتکل تکه‌تکه (`__deviceLibraryStart/Chunk/Done`) به صفحه push می‌کند (کنترل معکوس؛ صفحه چیزی نمی‌کشد). هر تکه ۱۸۰ آهنگ است تا کتابخانه‌های بزرگ در یک `evaluateJavascript` غول‌آسا گم نشوند.
- در اندروید ۱۰+ مسیر از `RELATIVE_PATH` خوانده می‌شود، نه `DATA`؛ اگر projection اصلی در دسترس نبود، با ستون‌های کمینه دوباره تلاش می‌شود. خطای کامل به `__deviceLibraryError` می‌رود و کتابخانهٔ قبلی حفظ می‌شود.
- مجوز `READ_MEDIA_AUDIO` (33+) / `READ_EXTERNAL_STORAGE` (≤32) و `POST_NOTIFICATIONS` (33+) را می‌خواهد.
- فایل صوتی باز‌شده از اپ دیگر را با `__openAudioUri` به صفحه می‌دهد.
- `onBackPressedDispatcher` اول `window.__onBack()` (روتر) و اگر مصرف نشد، اپ را می‌بندد.

`PlaybackService.kt`: سرویس پیش‌زمینه با کانال کم‌اهمیت، اعلان `NotificationCompat` با actions قبلی/پخش/بعدی و متن/وضعیت از JS. یک **MediaSession بومی** فعال با Metadata (عنوان/خواننده/آلبوم/مدت/کاور) و PlaybackState (وضعیت/موقعیت/سرعت) برای AVRCP خودرو، بلوتوث و صفحه قفل دارد. callbackهای `onPlay/onPause/onSkipToNext/onSkipToPrevious/onSeekTo` با `callJs(...)` به صفحه می‌روند. فوکوس صوتی و توقف با جدا شدن هدفون در Activity است.

> Android Auto browse (MediaBrowserService) خارج از دامنه است؛ اما کنترل‌های AVRCP خودرو/بلوتوث از طریق MediaSession پیاده شده‌اند.

## ۷. وب/PWA و دسکتاپ

- `manifest.webmanifest`: id، نام فارسی، start_url، scope، تم `#0b0d12`، آیکون ۱۹۲/۵۱۲، shortcuts.
- `sw.js`: کش `nova-v14`، پیش‌کش `index.html`، manifest، آیکون‌ها، فونت و مارک؛ fallback آفلاین.
- `build-download.mjs`: `download/` → `public/`، APK، `index.html` → `public/app/`، `sw.js`، آیکون‌ها، `static/`، manifest با دو آیکون، تزریق نسخه/حجم/SHA-256 در صفحهٔ دانلود.
- Electron: `desktop/main.js` پنجرهٔ بدون منوی مزاحم، F11 و کلیدهای مدیا؛ بسته شامل `main.js`, `index.html`, `icon.ico`, `static/**`؛ NSIS با نام `NovaPlayer-Setup-<version>.exe`.

## ۸. امنیت و حریم خصوصی

- CSP سخت در `src/app.html`؛ فقط `self`/`data:`/`blob:`/`https:` برای منابع لازم. اسکریپت inline چون کل اپ تک‌فایل است.
- هیچ حساب/ردیابی/تلومتری. تنها تماس خارجی اختیاری: `lrclib.net` برای متن ترانه.
- فونت/آیکون محلی؛ بدون CDN.
- ورودی کاربر با `esc()` در HTML و `encodeURIComponent` در مسیرها.
- کتابخانه و فایل‌ها روی دستگاه می‌مانند.

## ۹. توسعه

- صفحهٔ تازه: تابع `pageX()` در `30-pages.js`، یک `case` در `render()`، لینک/`data-action` در شل یا منو.
- تنظیم تازه: فیلد در `DEFAULT_STORE`، `sanitizeStore`، کنترل در `pageSettings`، اعمال در `applyTheme`/`boot` یا ماژول مربوط.
- فیلد دادهٔ تازه: مهاجرت + sanitize + مصرف در UI؛ کلیدهای قدیمی را نشکنید.
- ویژوالایزر: `startCanvas(canvas, preset, mini)`؛ پریست تازه = شاخهٔ جدید در `draw()` و دکمه در `pageVisuals`.
- هر تغییر ظاهری باید `design/check.mjs` و بررسی ۳۲۰/۱۴۴۰ و دو تم را پاس کند.

## ۱۰. تأیید

```bash
npm run check          # design gate + همگامی نسخه + drift تولیدشده + node --check + npm test
npm test               # تست‌های واقعی روی کد تولیدی (node:test، بدون وابستگی)
node build-download.mjs
```

`tests/` کد `src/js/00-core.js` را در یک زمینهٔ `node:vm` با DOM حداقلی اجرا می‌کند (توابع خالص،
`sanitizeStore`/`migrateV2`، تحلیل تگ ID3/APIC و روتر). مرورگر واقعی/WebView در CI نیست، پس
کنترل‌های بصری و بومی همچنان دستی‌اند.

CI علاوه بر این‌ها APK می‌سازد و `installers/NovaPlayer.apk` و `docs/ci-build-log.md` را به‌روز می‌کند.
