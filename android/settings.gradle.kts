pluginManagement {
    repositories {
        // میرورها اول — در شبکه‌هایی که dl.google.com در دسترس نیست کار می‌کنند
        // و روی CI هم بی‌خطرند (در صورت خطا، مخازن رسمی بعد از آن‌ها استفاده می‌شوند)
        maven("https://maven.aliyun.com/repository/gradle-plugin")
        maven("https://maven.aliyun.com/repository/google")
        maven("https://maven.aliyun.com/repository/public")
        google()
        mavenCentral()
        gradlePluginPortal()
    }
}

dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        maven("https://maven.aliyun.com/repository/google")
        maven("https://maven.aliyun.com/repository/public")
        google()
        mavenCentral()
    }
}

rootProject.name = "NovaPlayer"
include(":app")
