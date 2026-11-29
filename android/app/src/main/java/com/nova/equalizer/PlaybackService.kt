package com.nova.equalizer

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.graphics.Color
import android.os.Build
import android.os.IBinder
import android.webkit.WebView
import androidx.core.app.NotificationCompat
import java.lang.ref.WeakReference

/**
 * سرویس پیش‌زمینه پخش موسیقی (Foreground Service با نوع mediaPlayback)
 * - پخش در پس‌زمینه و با صفحه خاموش ادامه می‌یابد
 * - اعلان با دکمه‌های قبلی / پخش-توقف / بعدی
 * - دستورها از طریق WebView به جاوااسکریپت منتقل می‌شوند
 */
class PlaybackService : Service() {

    companion object {
        const val ACTION_START = "com.nova.equalizer.START"
        const val ACTION_STOP = "com.nova.equalizer.STOP"
        const val ACTION_TOGGLE = "com.nova.equalizer.TOGGLE"
        const val ACTION_NEXT = "com.nova.equalizer.NEXT"
        const val ACTION_PREV = "com.nova.equalizer.PREV"

        private const val CHANNEL_ID = "playback"
        private const val NOTIF_ID = 1001

        /** ارجاع ضعیف به WebView فعال — برای ارسال دستور به JS */
        var webViewRef: WeakReference<WebView>? = null

        fun callJs(action: String) {
            val wv = webViewRef?.get() ?: return
            wv.post {
                wv.evaluateJavascript(
                    "window.__nativeAction && window.__nativeAction('$action')", null
                )
            }
        }
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                CHANNEL_ID,
                "پخش موسیقی",
                NotificationManager.IMPORTANCE_LOW
            ).apply {
                description = "کنترل پخش موسیقی در پس‌زمینه"
                setShowBadge(false)
            }
            val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            nm.createNotificationChannel(channel)
        }
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_STOP -> {
                stopForeground(STOP_FOREGROUND_REMOVE)
                stopSelf()
                return START_NOT_STICKY
            }
            // دستورهای اعلان فقط به JS منتقل می‌شوند؛ اعلان با dataی درست از سمت صفحه به‌روز می‌شود
            ACTION_TOGGLE -> { callJs("playpause"); return START_NOT_STICKY }
            ACTION_NEXT -> { callJs("next"); return START_NOT_STICKY }
            ACTION_PREV -> { callJs("prev"); return START_NOT_STICKY }
        }
        val title = intent?.getStringExtra("title") ?: "نُوا پلیر"
        val artist = intent?.getStringExtra("artist") ?: ""
        val playing = intent?.getBooleanExtra("playing", true) ?: true
        val notif = buildNotification(title, artist, playing)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(
                NOTIF_ID, notif,
                ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK
            )
        } else {
            startForeground(NOTIF_ID, notif)
        }
        return START_NOT_STICKY
    }

    private fun pending(action: String): PendingIntent {
        val i = Intent(this, PlaybackService::class.java).setAction(action)
        return PendingIntent.getService(
            this, action.hashCode(), i,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
    }

    private fun buildNotification(title: String, artist: String, playing: Boolean): Notification {
        val contentIntent = PendingIntent.getActivity(
            this, 0,
            Intent(this, MainActivity::class.java),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val playIcon = if (playing) android.R.drawable.ic_media_pause else android.R.drawable.ic_media_play
        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setContentTitle(title)
            .setContentText(if (artist.isNotEmpty()) artist else "نُوا پلیر")
            .setSmallIcon(android.R.drawable.ic_media_play)
            .setColor(Color.parseColor("#a855f7"))
            .setContentIntent(contentIntent)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setCategory(NotificationCompat.CATEGORY_TRANSPORT)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setShowWhen(false)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .addAction(android.R.drawable.ic_media_previous, "قبلی", pending(ACTION_PREV))
            .addAction(playIcon, if (playing) "توقف" else "پخش", pending(ACTION_TOGGLE))
            .addAction(android.R.drawable.ic_media_next, "بعدی", pending(ACTION_NEXT))
            .build()
    }

    override fun onDestroy() {
        webViewRef = null
        super.onDestroy()
    }

    /** اگر کاربر اپ را از لیست اخیر پاک کرد، سرویس/اعلان گیر نکند */
    override fun onTaskRemoved(rootIntent: Intent?) {
        try { stopForeground(STOP_FOREGROUND_REMOVE) } catch (_: Exception) {}
        stopSelf()
        super.onTaskRemoved(rootIntent)
    }
}
