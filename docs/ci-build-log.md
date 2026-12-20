# گزارش آخرین ساخت CI

- زمان: 2026-12-20T20:58:07Z
- کامیت: `d78937fa4cd4fa5c5c532fdf2e7204870fe2d692`
- نتیجه: `success`

## خطاهای مهم
```
54:w: file:///home/runner/work/nova-player/nova-player/android/app/src/main/java/com/nova/equalizer/PlaybackService.kt:104:30 'static field FLAG_HANDLES_MEDIA_BUTTONS: Int' is deprecated. Deprecated in Java.
55:w: file:///home/runner/work/nova-player/nova-player/android/app/src/main/java/com/nova/equalizer/PlaybackService.kt:105:34 'static field FLAG_HANDLES_TRANSPORT_CONTROLS: Int' is deprecated. Deprecated in Java.
56:w: file:///home/runner/work/nova-player/nova-player/android/app/src/main/java/com/nova/equalizer/PlaybackService.kt:220:14 'fun setPriority(p0: Int): Notification.Builder!' is deprecated. Deprecated in Java.
57:w: file:///home/runner/work/nova-player/nova-player/android/app/src/main/java/com/nova/equalizer/PlaybackService.kt:220:39 'static field PRIORITY_LOW: Int' is deprecated. Deprecated in Java.
```

## انتهای لاگ
```
w: file:///home/runner/work/nova-player/nova-player/android/app/src/main/java/com/nova/equalizer/PlaybackService.kt:104:30 'static field FLAG_HANDLES_MEDIA_BUTTONS: Int' is deprecated. Deprecated in Java.
w: file:///home/runner/work/nova-player/nova-player/android/app/src/main/java/com/nova/equalizer/PlaybackService.kt:105:34 'static field FLAG_HANDLES_TRANSPORT_CONTROLS: Int' is deprecated. Deprecated in Java.
w: file:///home/runner/work/nova-player/nova-player/android/app/src/main/java/com/nova/equalizer/PlaybackService.kt:220:14 'fun setPriority(p0: Int): Notification.Builder!' is deprecated. Deprecated in Java.
w: file:///home/runner/work/nova-player/nova-player/android/app/src/main/java/com/nova/equalizer/PlaybackService.kt:220:39 'static field PRIORITY_LOW: Int' is deprecated. Deprecated in Java.

> Task :app:compileReleaseJavaWithJavac NO-SOURCE
> Task :app:generateReleaseLintVitalReportModel
> Task :app:mergeReleaseGeneratedProguardFiles
> Task :app:processReleaseJavaRes
> Task :app:expandReleaseArtProfileWildcards
> Task :app:mergeReleaseJavaResource
> Task :app:lintVitalAnalyzeRelease
> Task :app:lintVitalReportRelease
> Task :app:lintVitalRelease
> Task :app:minifyReleaseWithR8
> Task :app:compileReleaseArtProfile
> Task :app:shrinkReleaseRes
> Task :app:convertShrunkResourcesToBinaryRelease
> Task :app:optimizeReleaseResources
> Task :app:packageRelease
> Task :app:createReleaseApkListingFileRedirect
> Task :app:assembleRelease

BUILD SUCCESSFUL in 50s
46 actionable tasks: 46 executed
```
