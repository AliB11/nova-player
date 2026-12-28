# AGENTS — قواعد کار روی نُوا پلیر

این فایل برای هر عامل انسانی یا AI است که روی این مخزن تغییر می‌دهد. اگر با این قواعد تعارض داشت، `design/README.md` و تصمیم‌های ثبت‌شدهٔ مالک مقدم‌اند.

## تصویر کلی

نُوا پلیر یک پلیر موسیقی آفلاین فارسی است که به سه شکل منتشر می‌شود:

1. **وب/PWA**: یک فایل `index.html` بدون فریم‌ورک.
2. **اندروید**: WebView + سرویس پخش پیش‌زمینه (Kotlin).
3. **ویندوز**: Electron + نصاب NSIS.

نسخهٔ فعلی ۲.۴.۳ با طراحی «رصدخانه» است. تم تیره پیش‌فرض و تم روشن کامل است.

## قانون طلایی: منبع حقیقت

```
src/app.html + src/js/*.js + design/tokens.css + design/kit.css + static/
        │
        └── node build-app.mjs ──► index.html
                                   android/app/src/main/assets/index.html
                                   desktop/index.html
                                   android/.../assets/static/
                                   desktop/static/
```

- **هرگز** `index.html`، `android/app/src/main/assets/index.html`، `desktop/index.html` یا کپی‌های `static/` را دستی ویرایش نکنید. تولیدشده‌اند و در build بعدی بازنویسی می‌شوند.
- تغییر واقعی را در `src/`، `design/` یا `static/` بدهید و بعد build کنید.
- فایل‌های تازه در `src/js/` با نام مرتب (`00-`، `10-`، …) اضافه شوند؛ `build-app.mjs` آن‌ها را به ترتیب الفبایی الحاق می‌کند.

## دستورها

```bash
node build-app.mjs            # ساخت و همگام‌سازی سه خروجی + static
node build-app.mjs --check    # خطا اگر خروجی با منبع همگام نیست
node design/check.mjs         # توکن/تم/کنتراست/truncation gate
node build-download.mjs       # ساخت public/ برای Vercel
npm run check                 # design + parity + syntax
npm run serve                 # build + سرور محلی روی 8080
```

APK:

```bash
cd android && ./gradlew assembleRelease
```

EXE:

```bash
cd desktop && npm install && npm run dist
```

CI همین بررسی‌ها را اجرا می‌کند: design gate، syntax همهٔ `src/js`، `build-app --check`، `cmp` سه خروجی و `diff -r static`، سپس Gradle.

## قواعد طراحی

- **رنگ فقط از توکن**: هیچ رنگ خام در `kit.css` یا مارک‌آپ. رنگ‌های مجاز در `design/tokens.css` تعریف شده‌اند. `design/check.mjs` رنگ خام را می‌گیرد.
- **بدون** شیشه، backdrop-blur، گرادیان تزئینی، گلوی، شعاع نامتقارن، آیکون emoji و متن گرادیانی.
- لهجهٔ کهربایی فقط برای اقدام اصلی/وضعیت فعال؛ بقیهٔ رابط خنثی.
- هدف لمسی حداقل ۴۴px، فوکوس واضح، دیالوگ بومی `<dialog>`، `aria-live` برای toast، احترام به `prefers-reduced-motion`.
- RTL کامل؛ فونت Vazirmatn محلی؛ بدون ellipsis برای متن کاربر؛ بدون قفل زوم؛ قابل استفاده از ۳۲۰px.
- جلد آلبوم تنها منبع رنگ پویاست. ویژوالایزر در مسیر مستقل است و نباید پس‌زمینهٔ کل رابط شود.
- تصمیم‌های ظاهری و دلیل‌شان در `design/README.md` ثبت می‌شوند، نه در کامیت‌های پراکنده.

## قواعد داده

- کلید ذخیره‌سازی `nova-v3` است. مهاجرت از `nova-v2` در `migrateV2`/`sanitizeStore` انجام می‌شود؛ هر فیلد تازه باید مقدار پیش‌فرض امن داشته باشد.
- `STORE`: `settings`, `favorites`, `playlists`, `stats`, `session`, `eq`, `hidden`, `ui`.
- کلید آیتم‌ها:
  - محلی: `local:<fileBase>|<size>|<mtime>`
  - گوشی: `device:<MEDIA_BASE>/media/<id>`
  - سینتی: جدا از کتابخانه
- فایل‌های محلی در IndexedDB (`nova-files-v1`، استورهای `meta` و `blobs`) نگه‌داری می‌شوند. حذف باید هر دو را پاک کند.
- صف با کلید و `context` کار می‌کند، نه با ایندکس خالص. `next/prev` فقط داخل context حرکت می‌کند.
- `saveStore()` را بعد از تغییر وضعیت صدا بزنید؛ `saveSession()` wrapper را برای نشست نگه دارید.

## قواعد رابط/رویداد

- روتر hash است (`#/home`, `#/library/songs`, `#/album/...`, `#/now`, …). صفحه‌ها تابع `pageX()` برمی‌گردانند که HTML می‌دهد؛ `UI.after` برای اتصال رویدادهای همان صفحه است.
- از event delegation سراسری در `40-init.js` استفاده کنید (`data-action`) تا صفحه‌های دوباره‌رندرشده رویداد از دست ندهند.
- هر صفحه باید empty/loading/error/permission داشته باشد؛ صفحه‌ای که job ندارد حذف شود.
- بعد از route، focus به `.main` می‌رود؛ outline آن عمداً حذف شده است. فوکوس داخلی باید دیده شود.
- پل اندروید را با `hasBridge(name)` چک کنید؛ در وب نباید خطا بدهد.

## تست پیش از تحویل

حداقل:

```bash
npm run check
node build-download.mjs
```

و در مرورگر:

- همهٔ routeها در ۳۲۰/۳۹۰/۷۶۸/۱۴۴۰ و هر دو تم بدون خطای console و بدون overflow افقی.
- import فایل → reload → باقی ماندن فایل.
- ساخت پلی‌لیست → افزودن → جابه‌جایی → پخش → next داخل context.
- صف: play next/add/reorder/remove/clear/save.
- جستجو، آلبوم/خواننده/پوشه، ترانه، ویژوالایزر.
- Android bridge با stub و بررسی `android/.../assets` پس از build.

## انتشار

1. نسخه را هم‌زمان در `package.json`، `desktop/package.json`، `android/app/build.gradle.kts` (`versionCode` + `versionName`) و `src/js/00-core.js` (`APP_VER`) به‌روز کنید؛ `node tools/check-versions.mjs` (داخل `npm run check`) اختلاف را می‌گیرد.
2. `CHANGELOG.md` را بنویسید؛ `README.md` و صفحهٔ دانلود را هم‌راستا نگه دارید.
3. APK را با همان کلید امضای ۱.۵+ بسازید و در `installers/NovaPlayer.apk` بگذارید.
4. EXE را با نام `installers/NovaPlayer-Setup-<version>.exe` بگذارید.
5. `node build-app.mjs && node build-download.mjs` را اجرا کنید.
6. `docs/ci-build-log.md` و `installers/NovaPlayer.apk` توسط CI هم به‌روز می‌شوند؛ آن‌ها را دستی بازنویسی نکنید.
7. `npm run check` و `npm test` باید سبز باشند؛ نسخه‌های قدیمی نصاب را در مخزن نگه ندارید (Releases یا LFS).

## دامنهٔ ۲.۴

خارج از دامنه: Android Auto/Chromecast، ویرایش تگ، پخش ابری/حساب، iOS، چند صف هم‌زمان، rule engine پلی‌لیست هوشمند، تم سفارشی. اگر لازم شد، ابتدا در `design/README.md`/issue ثبت شود.
