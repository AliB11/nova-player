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
import android.webkit.JavascriptInterface
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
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
import java.lang.ref.WeakReference

/**
 * میزبان WebView برای وب‌اپ تک‌فایلی «نُوا پلیر»
 * بارگذاری از assets، انتخاب فایل، پل کتابخانه آهنگ‌های گوشی (MediaStore)،
 * سرویس پخش پس‌زمینه، فوکوس صوتی، جدا شدن هدفون و باز کردن فایل از اپ‌های دیگر
 */
class MainActivity : ComponentActivity() {

    private lateinit var webView: WebView
    private var filePathCallback: ValueCallback<Array<Uri>>? = null
    private lateinit var fileChooserLauncher: ActivityResultLauncher<android.content.Intent>
    private lateinit var permissionLauncher: ActivityResultLauncher<Array<String>>
    private var audioFocusRequest: AudioFocusRequest? = null
    private var audioDeviceCallback: AudioDeviceCallback? = null
    private var pendingIntent: Intent? = null

    @Suppress("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        pendingIntent = intent

        // صفحه هنگام پخش موسیقی خاموش نشود
        window.addFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)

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
            notifyPermissionResult(grants.values.any { it })
        }

        webView = WebView(this)
        webView.setBackgroundColor(Color.parseColor("#05010f"))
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
        requestAudioFocus()
        registerNoisyCallback()
        webView.loadUrl("file:///android_asset/index.html")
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
        webView.post {
            webView.evaluateJavascript(
                "window.__devicePermResult && window.__devicePermResult($granted)", null
            )
        }
    }

    private fun jsCall(expr: String) {
        if (!::webView.isInitialized) return
        webView.post { webView.evaluateJavascript(expr, null) }
    }

    /* ---------- فوکوس صوتی ---------- */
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
            val i = Intent(this@MainActivity, PlaybackService::class.java).apply {
                action = PlaybackService.ACTION_START
                putExtra("title", title)
                putExtra("artist", artist)
                putExtra("playing", playing)
            }
            ContextCompat.startForegroundService(this@MainActivity, i)
        }

        @JavascriptInterface
        fun stopPlaybackService() {
            val i = Intent(this@MainActivity, PlaybackService::class.java).apply {
                action = PlaybackService.ACTION_STOP
            }
            startService(i)
        }

        /** بستن اپ (وقتی دکمه بازگشت در JS چیزی برای بستن نداشت) */
        @JavascriptInterface
        fun finishApp() {
            runOnUiThread { finish() }
        }

        /** فهرست آهنگ‌های گوشی به‌صورت JSON — فقط پس از اعطای مجوز */
        @JavascriptInterface
        fun getAudioLibrary(): String {
            if (!hasAudioPermission()) return "[]"
            return try {
                val out = JSONArray()
                val projection = arrayOf(
                    MediaStore.Audio.Media._ID,
                    MediaStore.Audio.Media.TITLE,
                    MediaStore.Audio.Media.ARTIST,
                    MediaStore.Audio.Media.ALBUM,
                    MediaStore.Audio.Media.ALBUM_ID,
                    MediaStore.Audio.Media.DURATION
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
                    var count = 0
                    while (c.moveToNext() && count < 10000) {
                        count++
                        val uri = ContentUris.withAppendedId(
                            MediaStore.Audio.Media.EXTERNAL_CONTENT_URI, c.getLong(idIdx)
                        )
                        val albumId = c.getLong(albumIdIdx)
                        val artUri = if (albumId > 0) {
                            ContentUris.withAppendedId(
                                MediaStore.Audio.Albums.EXTERNAL_CONTENT_URI, albumId
                            ).toString()
                        } else {
                            ""
                        }
                        out.put(JSONObject().apply {
                            put("title", c.getString(titleIdx) ?: "بدون نام")
                            put("artist", c.getString(artistIdx) ?: "")
                            put("album", c.getString(albumIdx) ?: "")
                            put("duration", c.getLong(durIdx) / 1000.0)
                            put("uri", uri.toString())
                            put("artUri", artUri)
                        })
                    }
                }
                out.toString()
            } catch (e: Exception) {
                "[]"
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
        if (::webView.isInitialized) webView.destroy()
        super.onDestroy()
    }
}
