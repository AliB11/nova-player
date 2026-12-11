package com.nova.equalizer

import android.Manifest
import android.annotation.SuppressLint
import android.content.ContentUris
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.media.AudioAttributes
import android.media.AudioDeviceCallback
import android.media.AudioDeviceInfo
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.MediaStore
import android.provider.OpenableColumns
import android.provider.Settings
import android.webkit.JavascriptInterface
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.ComponentActivity
import androidx.activity.addCallback
import androidx.activity.result.ActivityResultLauncher
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.content.ContextCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayInputStream
import java.io.File
import java.io.FileInputStream
import java.io.FilterInputStream
import java.io.IOException
import java.io.InputStream
import java.lang.ref.WeakReference

/**
 * میزبان WebView برای وب‌اپ تک‌فایلی «نُوا پلیر»
 * بارگذاری از یک مبدأ یکسان HTTPS (asset + آهنگ‌های MediaStore با پشتیبانی Range)،
 * پل کتابخانه آهنگ‌های گوشی، سرویس پخش پس‌زمینه، فوکوس صوتی و جدا شدن هدفون
 *
 * نکته مهم: پخش آهنگ‌های گوشی از مبدأ یکسان با صفحه انجام می‌شود (appassets.androidplatform.net)
 * تا WebAudio (MediaElementSourceNode) بر اساس قانون CORS بی‌صدا نشود؛
 * پخش مستقیم content:// از صفحه file:// ممکن است در تحلیل‌گر فرکانس سکوت تولید کند.
 */
class MainActivity : ComponentActivity() {

    companion object {
        private const val WEB_HOST = "appassets.androidplatform.net"
        private const val WEB_ORIGIN = "https://$WEB_HOST"
        private const val ALBUM_ART_URI = "content://media/external/audio/albumart"
        private const val ASSET_VERSION = "200" // با versionName همگام نگه داشته شود
    }


    private lateinit var webView: WebView
    private var filePathCallback: ValueCallback<Array<Uri>>? = null
    private lateinit var fileChooserLauncher: ActivityResultLauncher<android.content.Intent>
    private lateinit var permissionLauncher: ActivityResultLauncher<Array<String>>
    private lateinit var notifPermissionLauncher: ActivityResultLauncher<String>
    private var audioFocusRequest: AudioFocusRequest? = null
    private var audioDeviceCallback: AudioDeviceCallback? = null
    private var pendingIntent: Intent? = null
    private var pageReady = false
    private var permissionAskedThisSession = false
    private var notifPermissionAsked = false
    private var playbackServiceStarted = false
    private var lastPlaybackTitle = "نُوا پلیر"
    private var lastPlaybackArtist = ""
    private var lastPlaybackPlaying = false

    @Suppress("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        pendingIntent = intent

        // روشن ماندن صفحه فقط هنگام پخش و بر اساس تنظیم کاربر (پل setKeepScreenOn) فعال می‌شود

        fileChooserLauncher = registerForActivityResult(
            ActivityResultContracts.StartActivityForResult()
        ) { result ->
            val callback = filePathCallback
            filePathCallback = null
            if (callback != null) {
                val uris = WebChromeClient.FileChooserParams.parseResult(result.resultCode, result.data)
                callback.onReceiveValue(uris ?: arrayOf())
            }
        }

        permissionLauncher = registerForActivityResult(
            ActivityResultContracts.RequestMultiplePermissions()
        ) { grants ->
            val granted = grants.values.any { it }
            notifyPermissionResult(granted)
            if (granted) pushLibraryAsync() // چارچوب PUSH: بلافاصله پس از اجازه، کتابخانه به صفحه می‌رود
        }

        notifPermissionLauncher = registerForActivityResult(
            ActivityResultContracts.RequestPermission()
        ) { granted ->
            // اگر کاربر اجازه داد، اعلان سرویس در حال اجرا با اطلاعات آخر دوباره ساخته می‌شود
            if (granted && playbackServiceStarted) startPlaybackServiceInternal()
        }

        webView = WebView(this)
        webView.setBackgroundColor(Color.parseColor("#0b0d12"))
        webView.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            mediaPlaybackRequiresUserGesture = false
            allowFileAccess = true
            allowContentAccess = true
            useWideViewPort = true
            loadWithOverviewMode = true
            cacheMode = WebSettings.LOAD_DEFAULT
            mixedContentMode = WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                safeBrowsingEnabled = true
            }
        }

        webView.webViewClient = object : WebViewClient() {
            override fun onPageFinished(view: WebView?, url: String?) {
                super.onPageFinished(view, url)
                pendingIntent?.let { handleAudioIntent(it) }
                pendingIntent = null
                pageReady = true
                // اکنون پل آماده است — جریان کتابخانه گوشی را در JS آغاز کن
                // (حذف ریسک تأخیر در تزریق AndroidBridge)
                jsCall("window.__nativeReady && window.__nativeReady()")
                // چارچوب PUSH: اندروید خودش کتابخانه را به صفحه می‌رساند — بدون رفت‌وبرگشت از JS
                if (hasAudioPermission()) {
                    pushLibraryAsync()
                } else if (!permissionAskedThisSession) {
                    permissionAskedThisSession = true
                    val missing = requiredAudioPermissions().filter {
                        ContextCompat.checkSelfPermission(this@MainActivity, it) != PackageManager.PERMISSION_GRANTED
                    }
                    if (missing.isNotEmpty()) permissionLauncher.launch(missing.toTypedArray())
                }
            }

            /** سرو‌کردن همه‌چیز از مبدأ یکسان HTTPS — asset، آهنگ‌های MediaStore (با Range) و کاور آلبوم */
            override fun shouldInterceptRequest(
                view: WebView?,
                request: WebResourceRequest
            ): WebResourceResponse? {
                val url = request.url
                if (url.host != WEB_HOST) return null
                val path = url.path ?: return null
                return try {
                    when {
                        path.startsWith("/assets/") -> serveAsset(path.removePrefix("/assets/"))
                        path.startsWith("/media/") -> serveMedia(
                            path.removePrefix("/media/").toLongOrNull() ?: return null,
                            request.requestHeaders
                        )
                        path.startsWith("/art/") -> serveAlbumArt(
                            path.removePrefix("/art/").toLongOrNull() ?: return null
                        )
                        path.startsWith("/external/") -> serveExternal(
                            path.removePrefix("/external/"),
                            request.requestHeaders
                        )
                        else -> null
                    }
                } catch (e: Exception) {
                    null
                }
            }
        }
        webView.webChromeClient = object : WebChromeClient() {
            override fun onShowFileChooser(
                view: WebView?,
                callback: ValueCallback<Array<Uri>>,
                params: FileChooserParams
            ): Boolean {
                // آزادکردن callback معلق قبلی در صورت وجود
                filePathCallback?.onReceiveValue(arrayOf())
                filePathCallback = callback
                return try {
                    fileChooserLauncher.launch(params.createIntent())
                    true
                } catch (e: Exception) {
                    filePathCallback = null
                    false
                }
            }
        }

        webView.addJavascriptInterface(Bridge(), "AndroidBridge")
        PlaybackService.webViewRef = WeakReference(webView)

        // دکمه بازگشت: اول پنل‌های JS را ببند، در غیر این صورت از اپ خارج شو
        onBackPressedDispatcher.addCallback(this) {
            jsCall("window.__onBack && window.__onBack(true)")
        }

        setContentView(webView)
        hideSystemBars()
        registerNoisyCallback()
        // پارامتر نسخه: هر به‌روزرسانی اپ، URL صفحه عوض می‌شود تا هیچ کشی صفحهٔ قدیمی را ندهد
        webView.loadUrl("$WEB_ORIGIN/assets/index.html?appver=$ASSET_VERSION")
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        handleAudioIntent(intent)
    }

    /** باز کردن فایل صوتی از اپ دیگر (Intent ACTION_VIEW / ACTION_SEND) */
    private fun handleAudioIntent(intent: Intent?) {
        if (intent == null || !::webView.isInitialized) return
        val uri: Uri = (when (intent.action) {
            Intent.ACTION_VIEW -> intent.data
            Intent.ACTION_SEND ->
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    intent.getParcelableExtra(Intent.EXTRA_STREAM, Uri::class.java)
                } else {
                    @Suppress("DEPRECATION")
                    intent.getParcelableExtra<Uri>(Intent.EXTRA_STREAM)
                }
            else -> null
        }) ?: return
        val type = intent.type ?: contentResolver.getType(uri) ?: ""
        if (!type.startsWith("audio") && !type.startsWith("video")) return
        val name = queryDisplayName(uri) ?: "آهنگ خارجی"
        val jsUri = uri.toString().replace("'", "\\'")
        val jsName = name.replace("'", "\\'").replace("\n", " ")
        webView.post {
            webView.evaluateJavascript(
                "window.__openAudioUri && window.__openAudioUri('$jsUri', '$jsName')", null
            )
        }
    }

    private fun queryDisplayName(uri: Uri): String? {
        return try {
            contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)
                ?.use { c ->
                    if (c.moveToFirst()) c.getString(0) else null
                }?.replace(Regex("\\.[^.]+$"), "")
        } catch (e: Exception) {
            null
        }
    }

    private fun requiredAudioPermissions(): List<String> {
        return if (Build.VERSION.SDK_INT >= 33) {
            listOf(Manifest.permission.READ_MEDIA_AUDIO)
        } else {
            listOf(Manifest.permission.READ_EXTERNAL_STORAGE)
        }
    }

    private fun hasAudioPermission(): Boolean =
        requiredAudioPermissions().all {
            ContextCompat.checkSelfPermission(this, it) == PackageManager.PERMISSION_GRANTED
        }

    private fun notifyPermissionResult(granted: Boolean) {
        if (!::webView.isInitialized) return
        webView.post {
            webView.evaluateJavascript(
                "window.__devicePermResult && window.__devicePermResult($granted)", null
            )
        }
    }

    private fun hasNotificationPermission(): Boolean {
        if (Build.VERSION.SDK_INT < 33) return true
        return ContextCompat.checkSelfPermission(
            this, Manifest.permission.POST_NOTIFICATIONS
        ) == PackageManager.PERMISSION_GRANTED
    }

    /** در اندروید ۱۳+ بدون این مجوز، اعلان کنترل پخش نمایش داده نمی‌شود */
    private fun ensureNotificationPermission() {
        if (hasNotificationPermission() || notifPermissionAsked) return
        notifPermissionAsked = true
        try {
            notifPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
        } catch (_: Exception) {}
    }

    private fun startPlaybackServiceInternal() {
        val i = Intent(this, PlaybackService::class.java).apply {
            action = PlaybackService.ACTION_START
            putExtra("title", lastPlaybackTitle)
            putExtra("artist", lastPlaybackArtist)
            putExtra("playing", lastPlaybackPlaying)
        }
        playbackServiceStarted = true
        try {
            ContextCompat.startForegroundService(this, i)
        } catch (_: Exception) {
            try { startService(i) } catch (_: Exception) {}
        }
    }

    private fun abandonAudioFocus() {
        val am = getSystemService(Context.AUDIO_SERVICE) as AudioManager
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            audioFocusRequest?.let { am.abandonAudioFocusRequest(it) }
            audioFocusRequest = null
        } else {
            @Suppress("DEPRECATION")
            am.abandonAudioFocus(null)
        }
    }

    private fun jsCall(expr: String) {
        if (!::webView.isInitialized) return
        webView.post { webView.evaluateJavascript(expr, null) }
    }

    /* ---------- چارچوب PUSH کتابخانه — اندروید فعالانه به صفحه می‌دهد ---------- */

    /** کوئری MediaStore روی نخ پس‌زمینه و ارسال نتیجه به صفحه (بدون درخواست از JS) */
    private fun pushLibraryAsync() {
        if (!::webView.isInitialized || !pageReady) return
        Thread {
            try {
                val json = queryAudioLibraryJson()
                webView.post {
                    if (::webView.isInitialized && pageReady) {
                        webView.evaluateJavascript(
                            "window.__deviceLibrary && window.__deviceLibrary($json)", null
                        )
                    }
                }
            } catch (_: Exception) {}
        }.start()
    }

    override fun onResume() {
        super.onResume()
        // پس از بازگشت از تنظیمات/دیالوگ مجوز، اگر اجازه هست کتابخانه را دوباره بفرست
        if (pageReady && hasAudioPermission()) pushLibraryAsync()
    }

    /* ---------- سرو‌کردن محتوا از مبدأ یکسان ---------- */

    private fun assetMime(name: String): String = when {
        name.endsWith(".html") -> "text/html"
        name.endsWith(".js") -> "application/javascript"
        name.endsWith(".css") -> "text/css"
        name.endsWith(".json") || name.endsWith(".webmanifest") -> "application/json"
        name.endsWith(".svg") -> "image/svg+xml"
        name.endsWith(".png") -> "image/png"
        name.endsWith(".jpg") || name.endsWith(".jpeg") -> "image/jpeg"
        name.endsWith(".webp") -> "image/webp"
        name.endsWith(".ico") -> "image/x-icon"
        name.endsWith(".woff2") -> "font/woff2"
        name.endsWith(".woff") -> "font/woff"
        else -> "application/octet-stream"
    }

    private fun serveAsset(name: String): WebResourceResponse? {
        val clean = name.trimStart('/').replace("..", "").substringBefore('?')
        if (clean.isEmpty()) return null
        val stream = assets.open(clean)
        val mime = assetMime(clean)
        val charset = if (mime.startsWith("text/") || mime == "application/javascript" || mime == "application/json") "utf-8" else null
        // بدون کش: هر به‌روزرسانی اپ، صفحهٔ جدید بلافاصله اجرا می‌شود (نه نسخهٔ کش‌شدهٔ قبلی)
        val h = mapOf("Cache-Control" to "no-store")
        return WebResourceResponse(mime, charset, 200, "OK", h, stream)
    }

    /** پخش آهنگ MediaStore با پشتیبانی کامل Range (سیک روان) از مبدأ یکسان */
    private fun serveMedia(mediaId: Long, headers: Map<String, String>?): WebResourceResponse? {
        val uri = ContentUris.withAppendedId(MediaStore.Audio.Media.EXTERNAL_CONTENT_URI, mediaId)
        val mime = try { contentResolver.getType(uri) } catch (_: Exception) { null } ?: "audio/mpeg"
        return serveUri(uri, headers, mime)
    }

    /** فایل صوتی باز‌شده از اپ دیگر (content://) هم از مبدأ یکسان سرو می‌شود تا WebAudio ساکت نشود */
    private fun serveExternal(encoded: String, headers: Map<String, String>?): WebResourceResponse? {
        val raw = try { Uri.decode(encoded) } catch (_: Exception) { return notFound() }
        val uri = try { Uri.parse(raw) } catch (_: Exception) { return notFound() }
        if (uri.scheme != "content" && uri.scheme != "file") return notFound()
        val mime = try { contentResolver.getType(uri) } catch (_: Exception) { null } ?: "audio/mpeg"
        return serveUri(uri, headers, mime)
    }

    /** سرو هر Uri با پشتیبانی Range — مشترک بین کتابخانه و فایل خارجی */
    private fun serveUri(uri: Uri, headers: Map<String, String>?, mime: String): WebResourceResponse? {
        val pfd = try { contentResolver.openFileDescriptor(uri, "r") } catch (_: Exception) { null }
            ?: return notFound()
        try {
            val total = pfd.statSize
            var start = 0L
            var end = total - 1
            var partial = false
            val range = headers?.entries?.firstOrNull { it.key.equals("Range", true) }?.value
            if (range != null && range.startsWith("bytes=")) {
                val m = Regex("bytes=(\\d*)-(\\d*)").find(range)
                if (m != null) {
                    val s = m.groupValues[1]
                    val e = m.groupValues[2]
                    if (s.isNotEmpty()) {
                        start = s.toLongOrNull() ?: 0L
                        end = if (e.isNotEmpty()) (e.toLongOrNull() ?: (total - 1)) else total - 1
                    } else if (e.isNotEmpty()) {
                        // پسوند بازه: آخرین N بایت
                        start = (total - (e.toLongOrNull() ?: 0L)).coerceAtLeast(0)
                        end = total - 1
                    }
                    partial = start > 0 || end < total - 1
                }
            }
            if (total <= 0 || start >= total) {
                try { pfd.close() } catch (_: Exception) {}
                return WebResourceResponse(
                    "audio/mpeg", null, 416, "Range Not Satisfiable",
                    mapOf("Content-Range" to "bytes */$total"),
                    ByteArrayInputStream(ByteArray(0))
                )
            }
            if (end >= total) end = total - 1
            if (end < start) end = start
            val len = end - start + 1
            val stream = object : FileInputStream(pfd.fileDescriptor) {
                @Throws(IOException::class)
                override fun close() {
                    try { pfd.close() } catch (_: Exception) {}
                    super.close()
                }
            }
            if (start > 0) {
                var skipped = 0L
                while (skipped < start) {
                    val n = stream.skip(start - skipped)
                    if (n <= 0) break
                    skipped += n
                }
            }
            val h = HashMap<String, String>()
            h["Accept-Ranges"] = "bytes"
            h["Content-Length"] = len.toString()
            var status = 200
            var msg = "OK"
            if (partial) {
                h["Content-Range"] = "bytes $start-$end/$total"
                status = 206
                msg = "Partial Content"
            }
            return WebResourceResponse(mime, null, status, msg, h, BoundedInputStream(stream, len))
        } catch (e: Exception) {
            try { pfd.close() } catch (_: Exception) {}
            return notFound()
        }
    }

    private fun serveAlbumArt(albumId: Long): WebResourceResponse {
        val uri = Uri.parse(ALBUM_ART_URI).buildUpon().appendPath(albumId.toString()).build()
        return try {
            val pfd = contentResolver.openFileDescriptor(uri, "r")
            if (pfd == null) notFound()
            else {
                val stream = object : FileInputStream(pfd.fileDescriptor) {
                    @Throws(IOException::class)
                    override fun close() {
                        try { pfd.close() } catch (_: Exception) {}
                        super.close()
                    }
                }
                WebResourceResponse(
                    contentResolver.getType(uri) ?: "image/jpeg",
                    null, 200, "OK", null, stream
                )
            }
        } catch (e: Exception) {
            notFound()
        }
    }

    private fun notFound(): WebResourceResponse =
        WebResourceResponse("text/plain", "utf-8", 404, "Not Found", null, ByteArrayInputStream(ByteArray(0)))

    /** کوئری کتابخانه — جدا از پل تا چارچوب PUSH هم از آن استفاده کند */
    private fun queryAudioLibraryJson(): String {
        if (!hasAudioPermission()) return "[]"
        return try {
            val out = JSONArray()
            val projection = arrayOf(
                MediaStore.Audio.Media._ID,
                MediaStore.Audio.Media.TITLE,
                MediaStore.Audio.Media.ARTIST,
                MediaStore.Audio.Media.ALBUM,
                MediaStore.Audio.Media.ALBUM_ID,
                MediaStore.Audio.Media.DURATION,
                MediaStore.Audio.Media.DATA
            )
            // فقط قطعات ۳۰ ثانیه به بالا (صداهای سیستم و نوتیفیکیشن حذف شوند)
            val selection = "${MediaStore.Audio.Media.DURATION} >= ?"
            val selectionArgs = arrayOf("30000")
            contentResolver.query(
                MediaStore.Audio.Media.EXTERNAL_CONTENT_URI,
                projection, selection, selectionArgs,
                "${MediaStore.Audio.Media.TITLE} COLLATE LOCALIZED ASC"
            )?.use { c ->
                val idIdx = c.getColumnIndexOrThrow(MediaStore.Audio.Media._ID)
                val titleIdx = c.getColumnIndexOrThrow(MediaStore.Audio.Media.TITLE)
                val artistIdx = c.getColumnIndexOrThrow(MediaStore.Audio.Media.ARTIST)
                val albumIdx = c.getColumnIndexOrThrow(MediaStore.Audio.Media.ALBUM)
                val albumIdIdx = c.getColumnIndexOrThrow(MediaStore.Audio.Media.ALBUM_ID)
                val durIdx = c.getColumnIndexOrThrow(MediaStore.Audio.Media.DURATION)
                val pathIdx = c.getColumnIndexOrThrow(MediaStore.Audio.Media.DATA)
                var count = 0
                while (c.moveToNext() && count < 10000) {
                    count++
                    val mediaId = c.getLong(idIdx)
                    val uri = ContentUris.withAppendedId(
                        MediaStore.Audio.Media.EXTERNAL_CONTENT_URI, mediaId
                    )
                    out.put(JSONObject().apply {
                        put("id", mediaId)
                        put("title", c.getString(titleIdx) ?: "بدون نام")
                        put("artist", c.getString(artistIdx) ?: "")
                        put("album", c.getString(albumIdx) ?: "")
                        put("albumId", c.getLong(albumIdIdx))
                        put("duration", c.getLong(durIdx) / 1000.0)
                        put("path", c.getString(pathIdx) ?: "")
                        put("uri", uri.toString())
                    })
                }
            }
            out.toString()
        } catch (e: Exception) {
            "[]"
        }
    }

    /** محدودکردن جریان به طول بازه درخواستی */
    private class BoundedInputStream(val inner: InputStream, val limit: Long) : FilterInputStream(inner) {
        private var readSoFar: Long = 0
        @Throws(IOException::class)
        override fun read(): Int {
            if (readSoFar >= limit) return -1
            val b = super.read()
            if (b >= 0) readSoFar++
            return b
        }
        @Throws(IOException::class)
        override fun read(b: ByteArray, off: Int, len: Int): Int {
            val remain = (limit - readSoFar).coerceAtMost(len.toLong()).toInt()
            if (remain <= 0) return -1
            val n = super.read(b, off, remain)
            if (n > 0) readSoFar += n
            return n
        }
    }

    /* ---------- فوکوس صوتی ---------- */
    /** فقط هنگام شروع پخش از JS فراخوانی می‌شود تا فوکوس سایر اپ‌ها در ورود به برنامه دزدیده نشود */
    private fun requestAudioFocus() {
        val am = getSystemService(Context.AUDIO_SERVICE) as AudioManager
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val attrs = AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_MEDIA)
                .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                .build()
            audioFocusRequest = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN)
                .setAudioAttributes(attrs)
                .setOnAudioFocusChangeListener { change ->
                    when (change) {
                        AudioManager.AUDIOFOCUS_LOSS,
                        AudioManager.AUDIOFOCUS_LOSS_TRANSIENT ->
                            jsCall("window.__audioFocusLost && window.__audioFocusLost(false)")
                        AudioManager.AUDIOFOCUS_LOSS_TRANSIENT_CAN_DUCK ->
                            jsCall("window.__audioFocusLost && window.__audioFocusLost(true)")
                        AudioManager.AUDIOFOCUS_GAIN ->
                            jsCall("window.__audioFocusGain && window.__audioFocusGain()")
                    }
                }
                .build()
            am.requestAudioFocus(audioFocusRequest!!)
        } else {
            @Suppress("DEPRECATION")
            am.requestAudioFocus(
                { change ->
                    when (change) {
                        AudioManager.AUDIOFOCUS_LOSS,
                        AudioManager.AUDIOFOCUS_LOSS_TRANSIENT ->
                            jsCall("window.__audioFocusLost && window.__audioFocusLost(false)")
                        AudioManager.AUDIOFOCUS_LOSS_TRANSIENT_CAN_DUCK ->
                            jsCall("window.__audioFocusLost && window.__audioFocusLost(true)")
                        AudioManager.AUDIOFOCUS_GAIN ->
                            jsCall("window.__audioFocusGain && window.__audioFocusGain()")
                    }
                },
                AudioManager.STREAM_MUSIC,
                AudioManager.AUDIOFOCUS_GAIN
            )
        }
    }

    /* ---------- جدا شدن هدفون / بلوتوث → توقف ---------- */
    private fun registerNoisyCallback() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) return
        val am = getSystemService(Context.AUDIO_SERVICE) as AudioManager
        audioDeviceCallback = object : AudioDeviceCallback() {
            override fun onAudioDevicesRemoved(removedDevices: Array<out AudioDeviceInfo>) {
                val noisy = removedDevices.any {
                    it.type == AudioDeviceInfo.TYPE_WIRED_HEADSET ||
                        it.type == AudioDeviceInfo.TYPE_WIRED_HEADPHONES ||
                        it.type == AudioDeviceInfo.TYPE_LINE_ANALOG ||
                        it.type == AudioDeviceInfo.TYPE_LINE_DIGITAL ||
                        it.type == AudioDeviceInfo.TYPE_BLUETOOTH_A2DP ||
                        it.type == AudioDeviceInfo.TYPE_BLUETOOTH_SCO ||
                        it.type == AudioDeviceInfo.TYPE_HEARING_AID ||
                        it.type == AudioDeviceInfo.TYPE_BLE_HEADSET
                }
                if (noisy) jsCall("window.__audioFocusLost && window.__audioFocusLost(false)")
            }
        }
        am.registerAudioDeviceCallback(audioDeviceCallback!!, null)
    }

    /** پل جاوااسکریپت ↔ اندروید */
    inner class Bridge {
        @JavascriptInterface
        fun hasAudioPermission(): Boolean = this@MainActivity.hasAudioPermission()

        /** درخواست فوکوس صوتی هنگام شروع پخش (از JS) */
        @JavascriptInterface
        fun requestAudioFocus() {
            runOnUiThread { this@MainActivity.requestAudioFocus() }
        }

        /** باز کردن صفحه تنظیمات اپ در اندروید — وقتی مجوز «برای همیشه» رد شده باشد */
        @JavascriptInterface
        fun openAppSettings() {
            runOnUiThread {
                try {
                    startActivity(
                        Intent(
                            Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                            Uri.parse("package:$packageName")
                        ).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    )
                } catch (e: Exception) {
                    try {
                        startActivity(Intent(Settings.ACTION_SETTINGS))
                    } catch (_: Exception) {}
                }
            }
        }

        @JavascriptInterface
        fun requestAudioPermission() {
            runOnUiThread {
                val missing = requiredAudioPermissions().filter {
                    ContextCompat.checkSelfPermission(this@MainActivity, it) != PackageManager.PERMISSION_GRANTED
                }
                if (missing.isEmpty()) {
                    notifyPermissionResult(true)
                } else {
                    permissionLauncher.launch(missing.toTypedArray())
                }
            }
        }

        /** شروع/به‌روزرسانی سرویس پخش پس‌زمینه + اعلان */
        @JavascriptInterface
        fun startPlaybackService(title: String, artist: String, playing: Boolean) {
            runOnUiThread {
                lastPlaybackTitle = title
                lastPlaybackArtist = artist
                lastPlaybackPlaying = playing
                ensureNotificationPermission()
                startPlaybackServiceInternal()
            }
        }

        @JavascriptInterface
        fun stopPlaybackService() {
            runOnUiThread {
                playbackServiceStarted = false
                try { stopService(Intent(this@MainActivity, PlaybackService::class.java)) } catch (_: Exception) {}
            }
        }

        /** روشن/خاموش نگه‌داشتن صفحه — همگام با تنظیم کاربر در صفحه */
        @JavascriptInterface
        fun setKeepScreenOn(on: Boolean) {
            runOnUiThread {
                if (on) {
                    window.addFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
                } else {
                    window.clearFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
                }
            }
        }

        @JavascriptInterface
        fun abandonAudioFocus() {
            runOnUiThread { this@MainActivity.abandonAudioFocus() }
        }

        /** بستن اپ (وقتی دکمه بازگشت در JS چیزی برای بستن نداشت) */
        @JavascriptInterface
        fun finishApp() {
            runOnUiThread { finish() }
        }

        /** فهرست کامل آهنگ‌های گوشی به‌صورت JSON — فقط پس از اعطای مجوز */
        @JavascriptInterface
        fun getAudioLibrary(): String = queryAudioLibraryJson()

        /** خواندن فایل LRC هم‌نام آهنگ (متن ترانه آفلاین) */
        @JavascriptInterface
        fun getLrc(path: String): String {
            if (path.isBlank()) return "{}"
            return try {
                val base = path.substringBeforeLast('.')
                val f1 = File("$base.lrc")
                val f2 = File("$path.lrc")
                val target = when {
                    f1.exists() && f1.length() < 2_000_000 -> f1
                    f2.exists() && f2.length() < 2_000_000 -> f2
                    else -> return "{}"
                }
                JSONObject().put("text", target.readText(Charsets.UTF_8)).toString()
            } catch (e: Exception) {
                "{}"
            }
        }
    }

    private fun hideSystemBars() {
        WindowCompat.setDecorFitsSystemWindows(window, false)
        val controller = WindowInsetsControllerCompat(window, window.decorView)
        controller.hide(WindowInsetsCompat.Type.systemBars())
        controller.systemBarsBehavior =
            WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus) hideSystemBars()
    }

    override fun onPause() {
        // پخش موسیقی در پس‌زمینه ادامه می‌یابد — WebView را متوقف نکنید
        super.onPause()
    }

    override fun onDestroy() {
        val am = getSystemService(Context.AUDIO_SERVICE) as AudioManager
        audioDeviceCallback?.let { am.unregisterAudioDeviceCallback(it) }
        abandonAudioFocus()
        if (::webView.isInitialized && PlaybackService.webViewRef?.get() === webView) {
            PlaybackService.webViewRef = null
        }
        // با بسته‌شدن واقعی اپ، سرویس نامرئی/FGS باقی نماند (در حالت background یا config change اجرا می‌ماند)
        if (isFinishing) {
            try { stopService(Intent(this, PlaybackService::class.java)) } catch (_: Exception) {}
        }
        if (::webView.isInitialized) webView.destroy()
        super.onDestroy()
    }
}
