<div align="center">

# 🌌 نُوا پلیر

**موزیک‌پلیر با اکولایزر کیهانی ۵ لایه — تمام‌صفحه، خلاقانه و فارسی**

وب‌اپ تک‌فایلی (HTML + JS خالص) + اپ اندروید WebView با خروجی APK

</div>

<div align="center">

| دسکتاپ | موبایل |
|:---:|:---:|
| ![desktop](docs/desktop.png) | ![mobile](docs/mobile.png) |

**⬇️ دانلود نسخه نصبی:**
[![Android](https://img.shields.io/badge/Android-APK-3DDC84?logo=android&logoColor=white)](installers/NovaPlayer.apk)
[![Windows](https://img.shields.io/badge/Windows-Setup-0078D4?logo=windows&logoColor=white)](installers/NovaPlayer-Setup-1.0.0.exe)

</div>

## ✨ ویژگی‌ها

### اکولایزر ۵ لایه روی بوم زنده (۶۰fps)
| لایه | توضیح |
|---|---|
| 🕸 شبکه هذلولی فضا-زمان | موج‌برداری با بیس، خم‌شدن به سمت ماوس/لمس |
| 🛸 ابرفرمول بیگانه | شکل ارگانیک معادله Superformula با تغییر تقارن بر اساس فرکانس بم |
| 🌀 ماندالای مقدس | حلقه‌های هم‌مرکز با چرخش معکوس و تپش فرکانس میانی |
| 🧠 شبکه سیناپس سه‌بعدی | نقاط در حال چرخش با اتصالات نورانی، انبساط با زیر |
| ✨ گردباد ذرات کیهانی | صدها ذره در میدان مارپیچی با شتاب بر اساس ریتم |

### پلیر خلاقانه
- 🎛 **کنسول اسطرلابی**: سیک دایره‌ای با کشیدن روی حلقه + گوی مرکزی پخش با فرم ارگانیک متحرک
- 🎚 ماتریس خاموش/روشن مستقل هر ۵ لایه
- 🎨 ۴ تم رنگی: کوانتومی فیروزه‌ای، ماگمای خورشیدی، زیست‌تاب زمردی، فرابنفش کیهانی
- 👁 حالت خلسه: مخفی‌سازی کامل کنترل‌ها برای تماشای خالص
- 🔊 تقویت بیس (Bass Boost)، کنترل صدا، پخش تصادفی، تکرار

### موسیقی
- 🎹 **۳ قطعه الکترونیک فضایی تولیدشده داخل خود اپ** با نوسان‌سازهای Web Audio API — بدون هیچ فایل خارجی، کاملاً آفلاین
- 📂 بارگذاری MP3/WAV/OGG از طریق دکمه یا کشیدن و رها کردن + لیست پخش
- 📊 آنالیز لحظه‌ای فرکانس با `AnalyserNode` و تشخیص ضرب

## 🚀 اجرای نسخه وب

`index.html` را در مرورگر باز کنید — یا با یک سرور محلی:

```bash
python -m http.server 8080
# سپس http://localhost:8080
```

## 📱 ساخت APK اندروید

پیش‌نیازها: JDK 17 و Android SDK (پلتفرم ۳۵ + Build-Tools 35.0.1)

```bash
cd android
./gradlew assembleRelease
# خروجی: android/app/build/outputs/apk/release/app-release.apk
```

> کلید امضای release فقط به‌صورت محلی استفاده می‌شود و در مخزن نیست؛ اگر `release.keystore` کنار پروژه نباشد، خروجی به‌طور خودکار با کلید debug امضا می‌شود (قابل نصب).

### نصب روی گوشی
1. `NovaPlayer.apk` را به گوشی منتقل کنید
2. روی فایل بزنید و «نصب از منابع ناشناس» را اجازه دهید
3. **نُوا پلیر** را اجرا کنید و دکمه پخش را لمس کنید 🎵

## 🖥 ساخت نصاب ویندوز

اپ ویندوز با **Electron** ساخته می‌شود و خروجی آن نصاب NSIS است:

```bash
cd desktop
npm install
npm run dist
# خروجی: desktop/dist/NovaPlayer-Setup-1.0.0.exe
```

در اپ ویندوز کلید **F11** حالت تمام‌صفحه را تغییر می‌دهد.

## 🗂 ساختار پروژه

```
├── index.html              # وب‌اپ کامل (HTML + CSS + JS خالص)
├── android/                # اپ اندروید WebView (Kotlin)
│   └── app/src/main/assets/index.html
├── desktop/                # اپ ویندوز Electron (نصاب NSIS)
├── installers/             # نسخه‌های نصبی آماده (APK + EXE)
├── docs/                   # اسکرین‌شات‌ها و آیکون
├── LICENSE                 # MIT
└── README.md
```

## 🛠 فناوری‌ها

`Web Audio API` · `Canvas 2D` · `Superformula` · `Kotlin` · `WebView` · `Gradle Kotlin DSL`

## 📄 لایسنس

MIT — [LICENSE](LICENSE)
