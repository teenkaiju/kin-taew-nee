pluginManagement {
    repositories {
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
        // ใช้กับตัวอ่านสลิปตัวเดียว: ของอื่นห้ามมาจากที่นี่ · ลายนิ้วมือไฟล์อยู่ใน gradle/verification-metadata.xml
        exclusiveContent {
            forRepository { maven("https://jitpack.io") }
            filter { includeModule("cz.adaptech.tesseract4android", "tesseract4android") }
        }
    }
}

rootProject.name = "KinTaewNee"
include(":app")
