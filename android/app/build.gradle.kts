plugins {
    alias(libs.plugins.android.application)
    alias(libs.plugins.kotlin.android)
}

android {
    namespace = "com.nova.equalizer"
    compileSdk = 35
    buildToolsVersion = "35.0.1"

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }

    defaultConfig {
        applicationId = "com.nova.equalizer"
        minSdk = 24
        targetSdk = 35
        versionCode = 11
        versionName = "2.2.0"
    }

    // امضای release فقط اگر کلید محلی + متغیرهای محیطی موجود باشد؛
    // در غیر این صورت خروجی با کلید debug امضا می‌شود (قابل نصب).
    // رمزها هرگز در مخزن نیستند — در CI از Secrets می‌آیند.
    val releaseKeystore = rootProject.file("release.keystore")
    val hasReleaseKey = releaseKeystore.exists()
    val envStorePassword = System.getenv("RELEASE_STORE_PASSWORD")
    val envKeyPassword = System.getenv("RELEASE_KEY_PASSWORD")
    val envKeyAlias = System.getenv("RELEASE_KEY_ALIAS") ?: "nova"

    signingConfigs {
        if (hasReleaseKey) {
            create("release") {
                storeFile = releaseKeystore
                storePassword = envStorePassword ?: ""
                keyAlias = envKeyAlias
                keyPassword = envKeyPassword ?: ""
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
            if (hasReleaseKey) {
                if (envStorePassword.isNullOrBlank() || envKeyPassword.isNullOrBlank()) {
                    error(
                        "release.keystore پیدا شد اما RELEASE_STORE_PASSWORD / " +
                            "RELEASE_KEY_PASSWORD تنظیم نشده است."
                    )
                }
                signingConfig = signingConfigs.getByName("release")
            }
        }
    }
}

dependencies {
    implementation(libs.androidx.core.ktx)
    implementation(libs.androidx.activity.ktx)
}
