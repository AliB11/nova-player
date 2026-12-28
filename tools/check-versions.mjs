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

/* نصاب ویندوز می‌تواند از نسخهٔ اپ عقب‌تر باشد، اما:
   - همهٔ ارجاع‌ها باید یک نسخه را نشان دهند،
   - همان فایل باید در installers/ موجود باشد،
   - و نسخه‌اش نباید از نسخهٔ اپ جلوتر باشد. */
const exeRefs = new Map();
for (const file of ['download/index.html', 'README.md']) {
  if (!existsSync(join(root, file))) continue;
  // فقط لینک‌های واقعی (href="…" یا ](…)) سنجیده می‌شوند، نه نام فایل در متن/مثال ساخت
  for (const m of read(file).matchAll(/(?:href="|]\()[^)\s"]*?NovaPlayer-Setup-(\d+\.\d+\.\d+)\.exe/g)) {
    if (!exeRefs.has(m[1])) exeRefs.set(m[1], []);
    exeRefs.get(m[1]).push(file);
  }
}
if (exeRefs.size > 1) {
  errors.push(`ارجاع‌ها به نسخه‌های مختلف نصاب ویندوز: ${[...exeRefs.keys()].join(', ')}`);
}
const cmpVer = (a, b) => {
  const pa = a.split('.').map(Number), pb = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) if (pa[i] !== pb[i]) return pa[i] - pb[i];
  return 0;
};
for (const [exeVer, files] of exeRefs) {
  if (!existsSync(join(root, 'installers', `NovaPlayer-Setup-${exeVer}.exe`))) {
    errors.push(`${files.join(', ')}: installers/NovaPlayer-Setup-${exeVer}.exe وجود ندارد`);
  }
  if (cmpVer(exeVer, version) > 0) {
    errors.push(`نصاب ویندوز ${exeVer} از نسخهٔ اپ ${version} جلوتر است`);
  }
}
if (!existsSync(join(root, 'installers', 'NovaPlayer.apk'))) errors.push('installers/NovaPlayer.apk وجود ندارد');

if (errors.length) {
  console.error(`check-versions: ${errors.length} مورد`);
  for (const e of errors) console.error(' - ' + e);
  process.exit(1);
}
const exeList = [...exeRefs.keys()].join(', ') || '—';
console.log(`check-versions: اپ ${version} (${vCode ? 'versionCode ' + vCode[1] : 'versionCode?'}) همگام است؛ نصاب ویندوز: ${exeList}`);
