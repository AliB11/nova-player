# حفظ پل جاوااسکریپت WebView (متدهای @JavascriptInterface نباید حذف/تغییرنام شوند)
-keepclassmembers class com.nova.equalizer.MainActivity$Bridge {
    @android.webkit.JavascriptInterface <methods>;
}
-keep class com.nova.equalizer.MainActivity$Bridge { *; }
-keep class com.nova.equalizer.PlaybackService { *; }
