package com.nova.equalizer

import android.Manifest
import android.annotation.SuppressLint
import android.content.ContentUris
import android.content.pm.PackageManager
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.MediaStore
import android.webkit.JavascriptInterface
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.ComponentActivity
import androidx.activity.result.ActivityResultLauncher
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.content.ContextCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import org.json.JSONArray
import org.json.JSONObject

/**
 * میزبان WebView برای وب‌اپ تک‌فایلی «نُوا پلیر»
 * بارگذاری از assets، انتخاب فایل، و پل کتابخانه آهنگ‌های گوشی (MediaStore)
 */
class MainActivity : ComponentActivity() {

    private lateinit var webView: WebView
    private var filePathCallback: ValueCallback<Array<Uri>>? = null
    private lateinit var fileChooserLauncher: ActivityResultLauncher<android.content.Intent>
    private lateinit var permissionLauncher: ActivityResultLauncher<Array<String>>

    @Suppress("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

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
        }

        webView.webViewClient = WebViewClient()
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

        setContentView(webView)
        hideSystemBars()
        webView.loadUrl("file:///android_asset/index.html")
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

    /** پل جاوااسکریپت ↔ اندروید برای کتابخانه آهنگ‌های گوشی */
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
                    val durIdx = c.getColumnIndexOrThrow(MediaStore.Audio.Media.DURATION)
                    while (c.moveToNext()) {
                        val uri = ContentUris.withAppendedId(
                            MediaStore.Audio.Media.EXTERNAL_CONTENT_URI, c.getLong(idIdx)
                        )
                        out.put(JSONObject().apply {
                            put("title", c.getString(titleIdx) ?: "بدون نام")
                            put("artist", c.getString(artistIdx) ?: "")
                            put("album", c.getString(albumIdx) ?: "")
                            put("duration", c.getLong(durIdx) / 1000.0)
                            put("uri", uri.toString())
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

    override fun onDestroy() {
        if (::webView.isInitialized) webView.destroy()
        super.onDestroy()
    }
}
