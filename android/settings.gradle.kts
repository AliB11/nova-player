pluginManagement {
    repositories {
        // مخازن رسمی — روی CI (سرورهای گیت‌هاب) در دسترس‌اند
        google()
        mavenCentral()
        gradlePluginPortal()
    }
}

dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()
        mavenCentral()
    }
}

rootProject.name = "NovaPlayer"
include(":app")
