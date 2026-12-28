pluginManagement {
    repositories {
        // B-33: مخازن رسمی اول؛ میرورهای ثالث فقط به‌عنوان fallback تا زنجیرهٔ تأمین
        // از یک آینهٔ واسط حل نشود. (برای شبکه‌های محدود، ترتیب را آگاهانه برعکس کنید.)
        google()
        mavenCentral()
        gradlePluginPortal()
        maven("https://maven.aliyun.com/repository/gradle-plugin")
        maven("https://maven.aliyun.com/repository/google")
        maven("https://maven.aliyun.com/repository/public")
    }
}

dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()
        mavenCentral()
        maven("https://maven.aliyun.com/repository/google")
        maven("https://maven.aliyun.com/repository/public")
    }
}

rootProject.name = "NovaPlayer"
include(":app")
