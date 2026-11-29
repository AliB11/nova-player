#!/usr/bin/env node
/* نسخه استاتیک سایت دانلود (پوشه public) را می‌سازد.
 *
 *   node build-download.mjs
 *
 * خروجی برای Vercel کافی است: صفحه دانلود + خود APK + نسخه وب پلیر
 * (همه فایل‌های مخزن عمومی، بدون هیچ سرویس خارجی در زمان اجرا).
 */
import { cpSync, mkdirSync, rmSync, copyFileSync, readFileSync } from "node:fs";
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
mkdirSync(join(out, "app"), { recursive: true });
copyFileSync(join(root, "index.html"), join(out, "app", "index.html"));

const apk = readFileSync(join(out, "NovaPlayer.apk"));
const sha = createHash("sha256").update(apk).digest("hex");
console.log(`public/ آماده شد — APK: ${(apk.length / 1048576).toFixed(2)} MB`);
console.log(`SHA-256: ${sha}`);
