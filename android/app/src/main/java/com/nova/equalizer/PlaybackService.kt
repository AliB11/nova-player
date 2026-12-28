package com.nova.equalizer

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.ContentUris
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.graphics.Color
import android.graphics.drawable.Icon
import android.media.MediaMetadata
import android.media.session.MediaSession
import android.media.session.PlaybackState
import android.net.Uri
import android.os.Build
import android.os.IBinder
import android.webkit.WebView
import java.lang.ref.WeakReference

/**
 * سرویس پیش‌زمینه پخش موسیقی (Foreground Service با نوع mediaPlayback)
 * - پخش در پس‌زمینه و با صفحه خاموش ادامه می‌یابد
 * - اعلان با دکمه‌های قبلی / پخش-توقف / بعدی
 * - MediaSession فعال برای دکمه‌های بلوتوث/ضبط ماشین (AVRCP) و صفحه قفل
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
        private const val ALBUM_ART_URI = "content://media/external/audio/albumart"

        /** ارجاع ضعیف به WebView فعال — برای ارسال دستور به JS */
        var webViewRef: WeakReference<WebView>? = null

        fun callJs(action: String) {
            val wv = webViewRef?.get() ?: return
            wv.post {
                try {
                    wv.evaluateJavascript(
                        "window.__nativeAction && window.__nativeAction('$action')", null
                    )
                } catch (_: Exception) {}
            }
        }

        fun callJsSeek(positionMs: Long) {
            val wv = webViewRef?.get() ?: return
            wv.post {
                try {
                    wv.evaluateJavascript(
                        "window.__nativeAction && window.__nativeAction('seek', ${positionMs / 1000.0})", null
                    )
                } catch (_: Exception) {}
            }
        }
    }

    private var session: MediaSession? = null
    private var lastTitle = "نُوا پلیر"
    private var lastArtist = ""
    private var lastAlbum = ""
    private var lastAlbumId = 0L
    private var lastDuration = 0.0
    private var lastPosition = 0.0
    private var lastSpeed = 1.0
    private var lastPlaying = true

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
        session = MediaSession(this, "nova-player").apply {
            setSessionActivity(
                PendingIntent.getActivity(
                    this@PlaybackService, 0,
                    Intent(this@PlaybackService, MainActivity::class.java),
                    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                )
            )
            setFlags(
                MediaSession.FLAG_HANDLES_MEDIA_BUTTONS or
                    MediaSession.FLAG_HANDLES_TRANSPORT_CONTROLS
            )
            setCallback(object : MediaSession.Callback() {
                override fun onPlay() { callJs("play") }
                override fun onPause() { callJs("pause") }
                override fun onSkipToNext() { callJs("next") }
                override fun onSkipToPrevious() { callJs("prev") }
                override fun onStop() { callJs("stop") }
                override fun onSeekTo(pos: Long) { callJsSeek(pos) }
            })
        }
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_STOP -> {
                releaseSession()
                stopForeground(STOP_FOREGROUND_REMOVE)
                stopSelf()
                return START_NOT_STICKY
            }
            // دستورهای اعلان فقط به JS منتقل می‌شوند؛ اعلان با dataی درست از سمت صفحه به‌روز می‌شود
            ACTION_TOGGLE -> { callJs("playpause"); return START_NOT_STICKY }
            ACTION_NEXT -> { callJs("next"); return START_NOT_STICKY }
            ACTION_PREV -> { callJs("prev"); return START_NOT_STICKY }
        }
        lastTitle = intent?.getStringExtra("title") ?: lastTitle
        lastArtist = intent?.getStringExtra("artist") ?: lastArtist
        lastAlbum = intent?.getStringExtra("album") ?: lastAlbum
        lastAlbumId = intent?.getLongExtra("albumId", lastAlbumId) ?: lastAlbumId
        lastPlaying = intent?.getBooleanExtra("playing", lastPlaying) ?: lastPlaying
        lastDuration = intent?.getDoubleExtra("duration", lastDuration) ?: lastDuration
        lastPosition = intent?.getDoubleExtra("position", lastPosition) ?: lastPosition
        lastSpeed = intent?.getDoubleExtra("speed", lastSpeed) ?: lastSpeed
        if (lastSpeed <= 0.0) lastSpeed = 1.0

        updateSession()
        val notif = buildNotification(lastTitle, lastArtist, lastPlaying)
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

    /** Metadata و وضعیت را برای اعلان، صفحه قفل و ضبط ماشین همگام می‌کند */
    private fun updateSession() {
        val s = session ?: return
        val durationMs = (lastDuration * 1000).toLong().coerceAtLeast(0L)
        val positionMs = (lastPosition * 1000).toLong().coerceAtLeast(0L)
        val builder = MediaMetadata.Builder()
            .putString(MediaMetadata.METADATA_KEY_TITLE, lastTitle)
            .putString(MediaMetadata.METADATA_KEY_ARTIST, lastArtist)
            .putString(MediaMetadata.METADATA_KEY_ALBUM, lastAlbum)
            .putLong(MediaMetadata.METADATA_KEY_DURATION, durationMs)
        if (lastAlbumId > 0) {
            val art = ContentUris.withAppendedId(Uri.parse(ALBUM_ART_URI), lastAlbumId)
            builder.putString(MediaMetadata.METADATA_KEY_ALBUM_ART_URI, art.toString())
            builder.putString(MediaMetadata.METADATA_KEY_ART_URI, art.toString())
        }
        s.setMetadata(builder.build())
        val state = if (lastPlaying) PlaybackState.STATE_PLAYING else PlaybackState.STATE_PAUSED
        s.setPlaybackState(
            PlaybackState.Builder()
                .setActions(
                    PlaybackState.ACTION_PLAY or
                        PlaybackState.ACTION_PAUSE or
                        PlaybackState.ACTION_PLAY_PAUSE or
                        PlaybackState.ACTION_SKIP_TO_NEXT or
                        PlaybackState.ACTION_SKIP_TO_PREVIOUS or
                        PlaybackState.ACTION_SEEK_TO or
                        PlaybackState.ACTION_STOP
                )
                .setState(state, positionMs, lastSpeed.toFloat())
                .build()
        )
        s.isActive = true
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
        val builder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            Notification.Builder(this, CHANNEL_ID)
        } else {
            @Suppress("DEPRECATION")
            Notification.Builder(this)
        }
        builder
            .setContentTitle(title)
            .setContentText(if (artist.isNotEmpty()) artist else "نُوا پلیر")
            .setSmallIcon(android.R.drawable.ic_media_play)
            .setColor(Color.parseColor("#e8a33d"))
            .setContentIntent(contentIntent)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setCategory(Notification.CATEGORY_TRANSPORT)
            .setVisibility(Notification.VISIBILITY_PUBLIC)
            .setShowWhen(false)
            .setPriority(Notification.PRIORITY_LOW)
            .addAction(
                Notification.Action.Builder(
                    Icon.createWithResource(this, android.R.drawable.ic_media_previous),
                    "قبلی", pending(ACTION_PREV)
                ).build()
            )
            .addAction(
                Notification.Action.Builder(
                    Icon.createWithResource(this, playIcon),
                    if (playing) "توقف" else "پخش", pending(ACTION_TOGGLE)
                ).build()
            )
            .addAction(
                Notification.Action.Builder(
                    Icon.createWithResource(this, android.R.drawable.ic_media_next),
                    "بعدی", pending(ACTION_NEXT)
                ).build()
            )
        session?.sessionToken?.let { token ->
            builder.setStyle(
                Notification.MediaStyle()
                    .setMediaSession(token)
                    .setShowActionsInCompactView(0, 1, 2)
            )
        }
        return builder.build()
    }

    private fun releaseSession() {
        try {
            session?.isActive = false
            session?.release()
        } catch (_: Exception) {}
        session = null
    }

    override fun onDestroy() {
        webViewRef = null
        releaseSession()
        super.onDestroy()
    }

    /**
     * B-21: پاک‌کردن اپ از «اخیر» نباید پخش را قطع کند (رفتار استاندارد پلیرهای موسیقی).
     * فقط وقتی پخش متوقف است سرویس/اعلان بسته می‌شود تا اعلان سرگردان نماند.
     */
    override fun onTaskRemoved(rootIntent: Intent?) {
        if (!lastPlaying) {
            try { stopForeground(STOP_FOREGROUND_REMOVE) } catch (_: Exception) {}
            releaseSession()
            stopSelf()
        }
        super.onTaskRemoved(rootIntent)
    }
}
