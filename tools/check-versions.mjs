#!/usr/bin/env node
/* همگامی نسخه در همهٔ جاهایی که تکرار شده است. بدون وابستگی؛ در npm run check و CI اجرا می‌شود.
   ۱) package.json   ۲) desktop/package.json   ۳) android versionName/versionCode
   ۴) APP_VER در src/js/00-core.js   ۵) manifest.webmanifest (سالم بودن آیکون/start_url)
   ۶) ارجاع‌های نسخه در صفحهٔ دانلود/README */
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = p => readFileSync(join(root, p), 'utf8');
const errors = [];

const pkg = JSON.parse(read('package.json'));
const version = pkg.version;
const m = /^(\d+)\.(\d+)\.(\d+)$/.exec(version || '');
if (!m) errors.push(`package.json: version «${version}» با الگوی x.y.z نمی‌خواند`);

const desktopPkg = JSON.parse(read('desktop/package.json'));
if (desktopPkg.version !== version) {
  errors.push(`desktop/package.json: version ${desktopPkg.version} ≠ package.json ${version}`);
}

const gradle = read('android/app/build.gradle.kts');
const vName = /versionName\s*=\s*"([^"]+)"/.exec(gradle);
const vCode = /versionCode\s*=\s*(\d+)/.exec(gradle);
if (!vName) errors.push('android/app/build.gradle.kts: versionName پیدا نشد');
else if (vName[1] !== version) errors.push(`android versionName ${vName[1]} ≠ ${version}`);
if (!vCode || Number(vCode[1]) < 1) errors.push('android/app/build.gradle.kts: versionCode نامعتبر');

const core = read('src/js/00-core.js');
const appVer = /const APP_VER = '([^']+)'/.exec(core);
if (!appVer) errors.push('src/js/00-core.js: APP_VER پیدا نشد');
else if (appVer[1] !== version) errors.push(`APP_VER ${appVer[1]} ≠ ${version}`);

const manifest = JSON.parse(read('manifest.webmanifest'));
if (!Array.isArray(manifest.icons) || !manifest.icons.length) errors.push('manifest.webmanifest: icons خالی است');
if (manifest.start_url !== './index.html') errors.push('manifest.webmanifest: start_url باید ./index.html باشد');

/* صفحهٔ دانلود و README باید به همین نسخه اشاره کنند و نسخهٔ قدیمی تبلیغ نکنند */
for (const file of ['download/index.html', 'README.md']) {
  if (!existsSync(join(root, file))) continue;
  const text = read(file);
  const refs = new Set([...text.matchAll(/NovaPlayer-Setup-(\d+\.\d+\.\d+)\.exe/g)].map(x => x[1]));
  for (const r of refs) {
    if (r !== version) errors.push(`${file}: به نسخهٔ قدیمی NovaPlayer-Setup-${r}.exe اشاره می‌کند`);
  }
}

if (errors.length) {
  console.error(`check-versions: ${errors.length} مورد`);
  for (const e of errors) console.error(' - ' + e);
  process.exit(1);
}
console.log(`check-versions: همهٔ ارجاع‌های نسخه روی ${version} همگام‌اند`);
