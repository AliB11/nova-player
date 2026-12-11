#!/usr/bin/env node
/* نسخه استاتیک سایت دانلود (پوشه public) را می‌سازد.
 *
 *   node build-download.mjs
 *
 * خروجی برای Vercel کافی است: صفحه دانلود + خود APK + نسخه وب پلیر
 * (همه فایل‌های مخزن عمومی، بدون هیچ سرویس خارجی در زمان اجرا).
 */
import { cpSync, mkdirSync, rmSync, copyFileSync, readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(fileURLToPath(import.meta.url));
const out = join(root, "public");

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

// صفحه دانلود (فارسی، RTL) + کد QR محلی
cpSync(join(root, "download"), out, { recursive: true });

// فایل نصبی — منبع اصلی همان است که در مخزن است
copyFileSync(join(root, "installers", "NovaPlayer.apk"), join(out, "NovaPlayer.apk"));

// نسخه وب پلیر روی مسیر /app/
const appOut = join(out, "app");
mkdirSync(appOut, { recursive: true });
copyFileSync(join(root, "index.html"), join(appOut, "index.html"));

// PWA: Service Worker، مانیفست، آیکون‌ها و فونت باید کنار index.html باشند
copyFileSync(join(root, "sw.js"), join(appOut, "sw.js"));
copyFileSync(join(root, "icon-192.png"), join(appOut, "icon-192.png"));
copyFileSync(join(root, "icon-512.png"), join(appOut, "icon-512.png"));
cpSync(join(root, "static"), join(appOut, "static"), { recursive: true });
const manifest = JSON.parse(readFileSync(join(root, "manifest.webmanifest"), "utf8"));
manifest.icons = [
  { src: "icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
  { src: "icon-512.png", sizes: "512x512", type: "image/png", purpose: "any maskable" }
];
writeFileSync(join(appOut, "manifest.webmanifest"), JSON.stringify(manifest, null, 2) + "\n");

const apk = readFileSync(join(out, "NovaPlayer.apk"));
const sha = createHash("sha256").update(apk).digest("hex");

// نسخه/حجم/هش واقعی را در صفحه دانلود تزریق می‌کنیم (بدون مقدار دستی و بدون fetch)
const gradle = readFileSync(join(root, "android", "app", "build.gradle.kts"), "utf8");
const versionMatch = gradle.match(/versionName\s*=\s*"([^"]+)"/);
const version = versionMatch ? versionMatch[1] : "1.5.0";
const shortVersion = version.split(".").slice(0, 2).join(".");
const faDigits = s => String(s).replace(/\d/g, d => "۰۱۲۳۴۵۶۷۸۹"[d]);
const faVersionShort = faDigits(shortVersion.replace(/\./g, "٫"));
const sizeMbFa = faDigits((apk.length / 1048576).toFixed(2).replace(".", "٫"));
let downloadHtml = readFileSync(join(out, "index.html"), "utf8");
downloadHtml = downloadHtml
  .replaceAll("__APP_VERSION__", version)
  .replaceAll("__APP_VERSION_SHORT_FA__", faVersionShort)
  .replaceAll("__APK_SHA256__", sha)
  .replaceAll("__APK_SIZE_BYTES__", String(apk.length))
  .replaceAll("__APK_SIZE_MB_FA__", sizeMbFa);
writeFileSync(join(out, "index.html"), downloadHtml);

// فایل هش برای بررسی مستقل صحت دانلود
writeFileSync(join(out, "NovaPlayer.apk.sha256"), `${sha}  NovaPlayer.apk\n`);
console.log(`public/ آماده شد — APK: ${(apk.length / 1048576).toFixed(2)} MB`);
console.log(`نسخه: ${version} — SHA-256: ${sha}`);
